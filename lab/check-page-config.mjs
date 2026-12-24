// Starts a real Splicedock with the config file that the website shows, because the page says it is accepted.
// Only the ports are changed, so that a gateway of your own can keep running.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const page = readFileSync(join(import.meta.dirname, '../src/data/splicedock.yaml'), 'utf8');
const folder = mkdtempSync(join(tmpdir(), 'splicedock-page-config-'));
writeFileSync(join(folder, 'splicedock.yaml'), page.replace(/^server:\n/m, 'server:\n  port: 18788\n  admin_port: 18789\n'));

const token = 'lab-only-admin-token-lab-only-admin-token';
const gateway = spawn(process.execPath, [join(import.meta.dirname, 'node_modules/splicedock/bin/splicedock.js')], {
  env: {
    ...process.env,
    PATH: `${join(import.meta.dirname, 'bin')}:${process.env.PATH}`,
    SPLICEDOCK_ADMIN_TOKEN: token,
    SPLICEDOCK_CONFIG: join(folder, 'splicedock.yaml'),
    SPLICEDOCK_DB_PATH: join(folder, 'page.db'),
    SPLICEDOCK_BIN: folder,
  },
  stdio: ['ignore', 'ignore', 'inherit'],
});
const ask = async (path) => (await (await fetch(`http://127.0.0.1:18789/api/v1/${path}`, { headers: { Authorization: `Bearer ${token}` } })).json()).data;

let found;
for (let i = 0; i < 50 && !found && gateway.exitCode === null; i++) {
  await sleep(200);
  found = await Promise.all([ask('profiles'), ask('tools')]).catch(() => undefined);
}
if (gateway.exitCode === null) {
  gateway.kill();
  await once(gateway, 'exit');
}
rmSync(folder, { recursive: true, force: true });
if (!found) throw new Error('Splicedock does not start with src/data/splicedock.yaml.');
const [profiles, tools] = found.map((list) => list.length);
if (profiles !== 2 || tools !== 3) throw new Error(`The page says two agents and three tools. Splicedock found ${profiles} and ${tools}.`);
console.log('Splicedock starts with the config file on the page: 2 profiles, 3 tools.');
