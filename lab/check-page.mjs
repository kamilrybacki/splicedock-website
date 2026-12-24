// Starts a real Splicedock with the config file that the website shows, and compares what the page takes from it:
// Splicedock accepts the file, and the colours are those of the admin UI.
// Only the ports are changed, so that a gateway of your own can keep running.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const site = (file) => readFileSync(join(import.meta.dirname, '../src', file), 'utf8');
const folder = mkdtempSync(join(tmpdir(), 'splicedock-page-'));
writeFileSync(join(folder, 'splicedock.yaml'), site('data/splicedock.yaml').replace(/^server:\n/m, 'server:\n  port: 18788\n  admin_port: 18789\n'));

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
const get = (path) => fetch(`http://127.0.0.1:18789/${path}`, { headers: { Authorization: `Bearer ${token}` } });
const list = async (path) => (await (await get(`api/v1/${path}`)).json()).data;

let found;
for (let i = 0; i < 50 && !found && gateway.exitCode === null; i++) {
  await sleep(200);
  found = await Promise.all([list('profiles'), list('tools'), get('admin/login').then((page) => page.text())]).catch(() => undefined);
}
if (gateway.exitCode === null) {
  gateway.kill();
  await once(gateway, 'exit');
}
rmSync(folder, { recursive: true, force: true });
if (!found) throw new Error('Splicedock does not start with src/data/splicedock.yaml.');
const [profiles, tools, login] = found;
if (profiles.length !== 2 || tools.length !== 3) throw new Error(`The page says two agents and three tools. Splicedock found ${profiles.length} and ${tools.length}.`);
console.log('Splicedock starts with the config file on the page: 2 profiles, 3 tools.');

/** oklch(94% .075 100) and oklch(0.94 0.075 100) are the same colour. */
const numbers = (colour = '') => (colour.match(/oklch\((.+?)\)/)?.[1] ?? colour).split(' ').map((n) => parseFloat(n) / (n.endsWith('%') ? 100 : 1)).join(' ');
/** The admin UI's variables: the block that sets the background, for one of its two themes. */
const theme = (selector) => Object.fromEntries([...(login.match(new RegExp(`${selector}\\s*\\{([^}]*--background:[^}]*)`))?.[1] ?? '').matchAll(/--([\w-]+):\s*([^;}]+)/g)].map(([, name, colour]) => [name, colour]));

const [dark, light] = site('styles/tokens.css').split('/* The light theme');
let compared = 0;
for (const [tokens, ui] of [[dark, theme('\\.dark')], [light, theme(':root')]]) {
  for (const [, token, colour, name] of tokens.matchAll(/(--[\w-]+): (oklch\(.+?\)); \/\* ([\w-]+) \*\//g)) {
    if (numbers(colour) !== numbers(ui[name])) throw new Error(`${token} in src/styles/tokens.css is ${colour}. In the admin UI --${name} is ${ui[name]}.`);
    compared++;
  }
}
if (compared < 15) throw new Error(`Only ${compared} colours of src/styles/tokens.css name the variable of the admin UI that they copy.`);
console.log(`The page has the colours of the admin UI: ${compared} are the same.`);
