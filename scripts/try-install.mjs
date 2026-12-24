// Runs the install commands exactly as the built page shows them, in an empty folder, then calls the demo
// tool through the gateway with the token they made.
//
//   node scripts/try-install.mjs npm
//   node scripts/try-install.mjs container
//
// Needs dist/, the free ports 8788 and 8789, curl, openssl and jq, and Docker for the container.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { decode } from './html.mjs';

const way = process.argv[2];
if (way !== 'npm' && way !== 'container') throw new Error('Say which way to try: npm or container.');

const page = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
const command = (id) => decode(page.match(new RegExp(`id="code-${id}"[^>]*><code>(.*?)</code>`, 's'))[1].replace(/<[^>]+>/g, ''));

const before = {
  npm: 'export NPM_CONFIG_PREFIX="$PWD/npm" PATH="$PWD/npm/bin:$PATH"',
  // The container and its data may be someone's own.
  container: `if docker container inspect splicedock > /dev/null 2>&1 || docker volume inspect splicedock-data > /dev/null 2>&1; then echo "There is a splicedock container or volume already."; exit 1; fi`,
};
const after = {
  npm: 'kill $!',
  container: 'docker logs splicedock 2>&1 | tail -5; docker rm -f splicedock > /dev/null; docker volume rm splicedock-data > /dev/null',
};

const script = `
set -euo pipefail
folder="$(mktemp -d)" && cd "$folder"
if curl -s http://localhost:8789 > /dev/null; then echo "Port 8789 is taken."; exit 1; fi
${before[way]}
${command('config')}
trap '${after[way]}; rm -rf "$folder"' EXIT
${command(way === 'npm' ? 'npm' : 'docker')}
for i in $(seq 1 60); do curl -sf http://localhost:8789/api/v1/health > /dev/null && break; sleep 0.5; done
${command('token')}
ask() { curl -s -w '%{http_code}' http://localhost:8788/mcp -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' "$@" -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"demo__version","arguments":{}}}'; }
echo "With the token: $(ask -H "Authorization: Bearer $PROFILE_TOKEN" | tr '\\n' ' ')" | tee answer
echo "Without a token: $(ask -o /dev/null)" | tee refusal
grep -qE '"text":"v[0-9]+\\.[0-9]+\\.[0-9]+' answer && grep -q 401 refusal
`;
const { status } = spawnSync('bash', ['-c', script], { stdio: 'inherit' });
console.log(status === 0 ? `The ${way} commands on the page work.` : `The ${way} commands on the page do not work.`);
process.exitCode = status ?? 1;
