// Checks every link in dist/.
//
//   node scripts/check-links.mjs                      links and anchors inside the site
//   node scripts/check-links.mjs --external           also asks every other host
//   node scripts/check-links.mjs --docs ../app/_site  checks docs.splicedock.dev links against a local build of the docs
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DIST, SITE, pages, tags } from './html.mjs';

const DOCS = 'https://docs.splicedock.dev';
const external = process.argv.includes('--external');
const localDocs = process.argv.includes('--docs') ? process.argv[process.argv.indexOf('--docs') + 1] : undefined;
const broken = [];
const unsure = [];
const outside = new Map();
let inside = 0;

const idsOf = (html) => new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]));
const hasAnchor = (html, anchor) => !anchor || anchor === 'top' || idsOf(html).has(decodeURIComponent(anchor));

function local(from, address) {
  inside++;
  const { pathname, hash } = new URL(address, `${SITE}/${from.replace(/^index\.html$/, '')}`);
  const file = [pathname, `${pathname}.html`, `${pathname}index.html`].map((path) => join(DIST, path)).find((path) => existsSync(path) && statSync(path).isFile());
  if (!file) broken.push(`${from}: ${address} does not exist`);
  // Links such as #call=read-repo&agent=codex are read by the patchbay.
  else if (hash && !hash.startsWith('#call=') && !hasAnchor(readFileSync(file, 'utf8'), hash.slice(1))) broken.push(`${from}: ${address} has no such anchor`);
}

for (const { file, html } of pages()) {
  const addresses = ['a', 'link', 'script', 'img', 'source', 'video'].flatMap((name) =>
    tags(html, name).flatMap(({ attributes: a }) => [a.href, a.src, a.poster, ...(a.srcset ?? '').split(',').map((part) => part.trim().split(' ')[0])]),
  );
  for (const address of addresses.filter(Boolean)) {
    if (address.startsWith(SITE) || !/^[a-z]+:/i.test(address)) local(file, address.startsWith(SITE) ? address.slice(SITE.length) : address);
    else if (address.startsWith('http')) outside.set(address, file);
  }
}
for (const [, address] of readFileSync(join(DIST, 'llms.txt'), 'utf8').matchAll(/\]\((https:[^)]+)\)/g)) outside.set(address, 'llms.txt');

async function ask([address, from]) {
  const { origin, pathname, hash } = new URL(address);
  if (localDocs && origin === DOCS) {
    const file = join(localDocs, pathname === '/' ? 'index.html' : pathname);
    if (!existsSync(file)) broken.push(`${from}: ${address} does not exist in the docs`);
    else if (!hasAnchor(readFileSync(file, 'utf8'), hash.slice(1))) broken.push(`${from}: ${address} has no such anchor in the docs`);
    return true;
  }
  if (!external) return false;
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(address, { headers: { 'User-Agent': 'link-check' }, signal: AbortSignal.timeout(15_000) });
      if (response.ok) {
        // GitHub writes its anchors with JavaScript, so only the docs can be checked for them.
        if (origin === DOCS && !hasAnchor(await response.text(), hash.slice(1))) broken.push(`${from}: ${address} has no such anchor`);
      } else if ([401, 403, 429].includes(response.status)) unsure.push(`${address} answers ${response.status} to scripts`);
      else if (response.status >= 500 && attempt < 3) throw new Error(`status ${response.status}`);
      else broken.push(`${from}: ${address} answers ${response.status}`);
      return true;
    } catch (error) {
      if (attempt === 3) {
        broken.push(`${from}: ${address}: ${error.cause?.code ?? error.message}`);
        return true;
      }
      await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
    }
  }
}

const queue = [...outside];
let asked = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  while (queue.length) if (await ask(queue.shift())) asked++;
}));

for (const line of unsure) console.warn(`could not check: ${line}`);
if (broken.length) {
  console.error(`Links: ${broken.length} broken\n- ${broken.join('\n- ')}`);
  process.exit(1);
}
console.log(`Links: ok. ${inside} inside the site, ${asked} of ${outside.size} outside.`);
