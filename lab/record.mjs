// Starts a real Splicedock with stub tools, sends every call the patchbay offers as every agent, and
// writes down the answers, the audit entries and what each stub received.
//
//   npm ci && npm run record        writes ../tests/fixtures/recorded-<version>.json
//
// Nothing here talks to the internet: the payment API, billing API, MCP servers, Vault and gh are stubs, and
// the security key is a program.

import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { makeSecurityKey } from './security-key.mjs';

const LAB = import.meta.dirname;
const VERSION = JSON.parse(readFileSync(join(LAB, 'node_modules/splicedock/package.json'), 'utf8')).version;
const ADMIN = 'http://127.0.0.1:18789';
const MCP = new URL('http://127.0.0.1:18788/mcp');
const ADMIN_TOKEN = 'lab-only-admin-token-lab-only-admin-token';
// server.consent in splicedock.yaml.
const CONSENT = { rpId: 'example.com', origin: 'https://splicedock.example.com' };
// Assembled here so that no file holds something that looks like a real token.
const SECRET = `ghp_${'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8'}`;

const data = mkdtempSync(join(tmpdir(), 'splicedock-lab-'));
const log = join(data, 'backends.log');
writeFileSync(log, '');
const securityKey = await makeSecurityKey(CONSENT);
const config = readFileSync(join(LAB, 'splicedock.yaml'), 'utf8').replaceAll('@LAB@', LAB).replace('@ROOT@', JSON.stringify(securityKey.rootPem));
writeFileSync(join(data, 'splicedock.yaml'), config);

const env = {
  ...process.env,
  LAB_LOG: log,
  SPLICEDOCK_ADMIN_TOKEN: ADMIN_TOKEN,
  SPLICEDOCK_CONFIG: join(data, 'splicedock.yaml'),
  SPLICEDOCK_DB_PATH: join(data, 'lab.db'),
  SPLICEDOCK_BIN: data,
  SPLICEDOCK_TOOL_HOME: data,
  VAULT_ADDR: 'http://127.0.0.1:19003',
  VAULT_TOKEN: 'lab-vault-token',
};
const children = [
  spawn(process.execPath, [join(LAB, 'backends.mjs')], { env, stdio: 'ignore' }),
  spawn(process.execPath, [join(LAB, 'node_modules/splicedock/bin/splicedock.js')], { env, stdio: ['ignore', 'ignore', 'inherit'] }),
];
const stop = () => {
  for (const child of children) child.kill();
  rmSync(data, { recursive: true, force: true });
};
process.on('exit', stop);

async function admin(method, path, body) {
  const response = await fetch(ADMIN + path, {
    method,
    headers: { Authorization: `Bearer ${ADMIN_TOKEN}`, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  if (response.status === 429) {
    await sleep(1000 * (Number(response.headers.get('retry-after')) || 60));
    return admin(method, path, body);
  }
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${await response.text()}`);
  return response.json();
}
async function until(what, check) {
  for (let i = 0; i < 100; i++) {
    if (await check().catch(() => false)) return;
    await sleep(200);
  }
  throw new Error(`Timed out waiting for ${what}`);
}

await until('the gateway', async () => (await fetch(`${ADMIN}/api/v1/health`)).ok);
// MCP Guard holds both stub servers until someone reviews them. That someone is us.
let reviewed = 0;
await until('both MCP servers to be reviewed', async () => {
  for (const { id, tool, status } of (await admin('GET', '/api/v1/approvals')).data) {
    if (tool !== 'mcp_review' || status !== 'pending') continue;
    await admin('POST', `/api/v1/approvals/${id}/approve`, {});
    reviewed++;
  }
  return reviewed >= 2;
});
await sleep(3000);
const registration = await admin('POST', '/api/v1/webauthn/register/options', {});
await admin('POST', '/api/v1/webauthn/register/verify', { id: registration.id, label: 'lab', response: securityKey.register(registration) });

/** Approves like a person would: one click, or the security key on the page behind the one-time link. */
async function approve(id, level) {
  if (level === 'weak') return admin('POST', `/api/v1/approvals/${id}/approve`, {});
  const { data: link } = await admin('POST', `/api/v1/approvals/${id}/consent-link`, {});
  const step = async (name, body) => {
    const response = await fetch(`${ADMIN}${new URL(link.url).pathname}/${name}`, {
      method: 'POST',
      headers: { Origin: CONSENT.origin, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error(`Security key, ${name}: ${response.status} ${await response.text()}`);
    return response.json();
  };
  const challenge = await step('options', {});
  return step('verify', { id: challenge.id, response: securityKey.touch(challenge) });
}

const SCRIPT = `const skus = ["P-100", "P-101", "P-102"];
const results = await Promise.all(
  skus.map((sku) => tools.call("catalog__lookup_product", { sku })),
);
return results.map((r) => r.content[0].text);`;
const CALLS = {
  'send-payment': ['pay__send', { amount: 250 }],
  'send-payment-small': ['pay__send', { amount: 40 }],
  'send-payment-limit': ['pay__send', { amount: 100 }],
  'read-repo': ['gh__run', { args: ['repo', 'view', 'kamilrybacki/splicedock'] }],
  'list-secrets': ['gh__run', { args: ['secret', 'list', '-R', 'kamilrybacki/splicedock'] }],
  'fetch-bill': ['billing__summary', {}],
  'leak-token': ['notes__create', { text: `Deploy with token ${SECRET}` }],
  'find-skill': ['skills__list', {}],
  'delete-repo': ['gh__run', { args: ['repo', 'delete', 'acme/old-site', '--yes'] }],
  'run-script': ['code_mode__execute', { code: SCRIPT }],
};

/** Replaces everything that differs between two runs of the same version. */
const scrub = (text) =>
  text
    .replaceAll(SECRET, '[test token]')
    .replace(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, '<uuid>')
    .replace(/"op_hash":"[0-9a-f]+"/g, '"op_hash":"<hash>"')
    .replace(/"expires_at":\d+/g, '"expires_at":0')
    .replace(/"cwd":"\/[^"]+"/g, '"cwd":"<cwd>"')
    .replaceAll(LAB, '<lab>')
    .replace(/"duration_ms":\d+/g, '"duration_ms":0')
    .replace(/within \d+s/g, 'within 600s');

const audit = async () => (await admin('GET', '/api/v1/audit?limit=200')).data;
const upstream = () => readFileSync(log, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line));
const textOf = (result) => result.content.map((part) => part.text ?? '').join('\n');
const approvalId = (text) => /"approval_id":"([^"]+)"/.exec(text)?.[1];

let auditSeen = 0;

/** Runs one call and returns its answer together with the new audit entries and what the stubs saw. */
async function observe(run) {
  const upstreamBefore = upstream().length;
  let result;
  try {
    result = await run();
  } catch (error) {
    result = { isError: true, content: [{ type: 'text', text: error.message }] };
  }
  await sleep(60);
  const after = await audit();
  const fresh = after.slice(0, after.length - auditSeen).reverse();
  auditSeen = after.length;
  return {
    raw: textOf(result),
    isError: Boolean(result.isError),
    text: scrub(textOf(result)),
    audit: fresh.map(({ ts, request_id, ...entry }) => entry),
    upstream: upstream().slice(upstreamBefore).map((seen) => JSON.parse(scrub(JSON.stringify(seen)))),
  };
}

const PROFILES = Object.fromEntries(['claude-code', 'codex', 'cursor', 'pi', 'support-bot'].map((name) => [name, Object.keys(CALLS)]));
PROFILES['pins-pulled'] = ['find-skill', 'run-script'];
const runs = [];
for (const [profile, calls] of Object.entries(PROFILES)) {
  const token = await admin('POST', '/api/v1/profile-tokens', { profile, agent: profile, expires_in_seconds: 3600 });
  const client = new Client({ name: profile, version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(MCP, { requestInit: { headers: { Authorization: `Bearer ${token.data.token}` } } }));
  const wait = async (id) => textOf(await client.callTool({ name: 'approvals__wait', arguments: { id, timeout_s: 5 } }));

  for (const call of calls) {
    const [tool, args] = CALLS[call];
    const send = () => client.callTool({ name: tool, arguments: args });
    const { raw, ...answer } = await observe(send);
    const run = { profile, call, tool, args: JSON.parse(scrub(JSON.stringify(args))), ...answer };
    const id = approvalId(raw);
    if (id) {
      run.approval = { level: /"level":"(\w+)"/.exec(raw)?.[1] };
      await approve(id, run.approval.level);
      const approved = await wait(id);
      const { raw: _, isError, text, ...seen } = await observe(send);
      const third = await observe(send);
      const again = approvalId(third.raw);
      await admin('POST', `/api/v1/approvals/${again}/reject`, {});
      run.approved = { wait: approved, retry: { isError, text }, ...seen, third: third.text.slice(0, 60) };
      const { raw: status, audit: afterwards } = await observe(() => client.callTool({ name: 'approvals__wait', arguments: { id: again, timeout_s: 5 } }));
      run.rejected = { wait: status, audit: afterwards };
    }
    runs.push(run);
    console.log(profile.padEnd(12), call.padEnd(19), run.isError ? 'refused' : 'ok     ', run.text.replace(/\s+/g, ' ').slice(0, 90));
  }
  await client.close();
}

const target = join(LAB, `../tests/fixtures/recorded-${VERSION}.json`);
writeFileSync(target, `${JSON.stringify({ gateway: `splicedock ${VERSION}`, note: 'A real gateway with stub tools. Ids, hashes and times are normalised.', runs }, null, 1)}\n`);
console.log(`\n${runs.length} runs written to ${target}`);
process.exit(0);
