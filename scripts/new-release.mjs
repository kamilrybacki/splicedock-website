// Brings the website to the latest Splicedock release, for .github/workflows/release.yml:
//
//   node scripts/new-release.mjs --check          prints its version and date, or nothing if the site is up to date
//   node scripts/new-release.mjs [VERSION DATE]   installs it in the lab, records the answers again, sets both in site.ts
//
// When the recorder fails, the version is set all the same and there is no recording. `npm test` fails then, which is
// how the pull request learns that someone has to look.
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const file = join(root, 'src/data/site.ts');
const site = readFileSync(file, 'utf8');
const current = /VERSION = '([^']+)'/.exec(site)[1];

async function latest() {
  const { GH_TOKEN } = process.env;
  const response = await fetch('https://api.github.com/repos/kamilrybacki/splicedock/releases/latest', {
    headers: { Accept: 'application/vnd.github+json', ...(GH_TOKEN && { Authorization: `Bearer ${GH_TOKEN}` }) },
  });
  if (!response.ok) throw new Error(`GitHub releases: ${response.status}`);
  const release = await response.json();
  return [release.tag_name.replace(/^v/, ''), release.published_at.slice(0, 10)];
}

const check = process.argv[2] === '--check';
const [version, date] = check || process.argv.length < 4 ? await latest() : process.argv.slice(2);
if (!/^\d+\.\d+\.\d+$/.test(version) || !/^\d{4}-\d\d-\d\d$/.test(date)) throw new Error(`Not a version and a date: ${version} ${date}`);

const parts = (text) => text.split('.').map(Number);
const [a, b] = [parts(version), parts(current)];
const first = a.findIndex((part, i) => part !== b[i]);
const newer = first >= 0 && a[first] > b[first];

if (check) {
  if (newer) console.log(version, date);
} else if (!newer) {
  console.log(`The site already describes ${current}.`);
} else {
  const lab = (...args) => execFileSync('npm', args, { cwd: join(root, 'lab'), stdio: 'inherit' });
  lab('install', `splicedock@${version}`, '--save-exact', '--no-audit', '--no-fund');
  rmSync(join(root, `tests/fixtures/recorded-${current}.json`), { force: true });
  writeFileSync(file, site.replace(`VERSION = '${current}'`, `VERSION = '${version}'`).replace(/RELEASED = '[^']+'/, `RELEASED = '${date}'`));
  try {
    lab('run', 'record');
  } catch {
    console.error(`Splicedock ${version} did not finish the recording. Read the lines above.`);
  }
}
