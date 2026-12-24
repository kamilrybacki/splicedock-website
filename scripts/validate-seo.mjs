// Checks the built site for the metadata it promises. Runs in CI after every build.
import { existsSync, readFileSync } from 'node:fs';
import { DIST, SITE, pages, tags, text } from './html.mjs';

const problems = [];
const check = (condition, message) => condition || problems.push(message);
const read = (file) => (existsSync(DIST + file) ? readFileSync(DIST + file, 'utf8') : (problems.push(`${file} is missing`), ''));
const version = /VERSION = '([^']+)'/.exec(readFileSync(new URL('../src/data/site.ts', import.meta.url), 'utf8'))[1];

/** Width and height from the header of a PNG file. */
function pngSize(file) {
  if (!existsSync(DIST + file)) return 'missing';
  const data = readFileSync(DIST + file);
  return `${data.readUInt32BE(16)}x${data.readUInt32BE(20)}`;
}

const metas = (html) => {
  const found = new Map();
  for (const { attributes } of tags(html, 'meta')) {
    const key = attributes.property ?? attributes.name;
    if (!key) continue;
    check(!found.has(key), `<meta ${key}> appears twice`);
    found.set(key, attributes.content);
  }
  return found;
};

// ---- the page ----
const html = read('index.html');
const meta = metas(html);
const titles = tags(html.slice(0, html.indexOf('</head>')), 'title');
const title = titles[0]?.inner ?? '';
const description = meta.get('description') ?? '';
const links = tags(html, 'link').map(({ attributes }) => attributes);
const canonical = links.filter((link) => link.rel === 'canonical');

check(tags(html, 'html')[0]?.attributes.lang === 'en', 'html lang is not "en"');
check(titles.length === 1, `${titles.length} title elements`);
check(title.length >= 30 && title.length <= 65, `title has ${title.length} characters, expected 30 to 65`);
check(/Splicedock/.test(title) && /MCP gateway/.test(title), 'title does not name Splicedock and what it is');
check(description.length >= 110 && description.length <= 170, `description has ${description.length} characters, expected 110 to 170`);
check(canonical.length === 1 && canonical[0].href === `${SITE}/`, 'canonical is not the production address');
check(!/noindex/.test(meta.get('robots') ?? ''), 'the page is marked noindex');

const expected = {
  'og:type': 'website',
  'og:site_name': 'Splicedock',
  'og:url': `${SITE}/`,
  'og:title': title,
  'og:description': description,
  'og:image': `${SITE}/social.png`,
  'og:image:type': 'image/png',
  'og:image:width': '1200',
  'og:image:height': '630',
  'twitter:card': 'summary_large_image',
  'twitter:title': title,
  'twitter:description': description,
  'twitter:image': `${SITE}/social.png`,
};
for (const [key, value] of Object.entries(expected)) check(meta.get(key) === value, `${key} is "${meta.get(key)}", expected "${value}"`);
for (const key of ['og:image:alt', 'twitter:image:alt']) check((meta.get(key) ?? '').length > 20, `${key} is missing`);
check(pngSize('social.png') === '1200x630', `social.png is ${pngSize('social.png')}, expected 1200x630`);

// ---- content that has to be there without JavaScript ----
const headings = [...html.matchAll(/<h([1-6])\b/g)].map((match) => Number(match[1]));
check(headings.filter((level) => level === 1).length === 1, 'expected exactly one h1');
headings.forEach((level, i) => check(i === 0 || level <= headings[i - 1] + 1, `heading ${i + 1} jumps from h${headings[i - 1]} to h${level}`));
const words = text(html.slice(html.indexOf('<main')));
for (const fact of ['open-source MCP gateway', 'self-hosted MCP gateway', 'Claude Code', 'Codex', 'Vault', 'audit log', 'MCP Guard', 'Code Mode', 'Skills over MCP', 'security key', 'What is an MCP gateway?']) {
  check(text(html).includes(fact), `the static page never says "${fact}"`);
}
check(words.split(' ').length > 700, 'the static page has very little text');
for (const { attributes } of tags(html, 'img')) check(attributes.alt && attributes.width && attributes.height, `${attributes.src} needs alt, width and height`);
for (const { attributes, inner } of tags(html, 'a')) check(attributes['aria-label'] || text(inner), `the link to ${attributes.href} has no text`);

// ---- nothing is loaded from anywhere else ----
const foreign = (address) => /^(https?:)?\/\//.test(address);
for (const { file, html: page } of pages()) {
  for (const name of ['script', 'img', 'source', 'video', 'iframe']) {
    for (const { attributes } of tags(page, name)) {
      for (const address of [attributes.src, attributes.poster, ...(attributes.srcset ?? '').split(',').map((part) => part.trim().split(' ')[0])]) {
        check(!address || !foreign(address), `${file} loads ${address} from another host`);
      }
    }
  }
  for (const { attributes } of tags(page, 'link')) check(attributes.rel === 'canonical' || !foreign(attributes.href ?? ''), `${file} loads ${attributes.href} from another host`);
}

// ---- structured data ----
const blocks = tags(html, 'script').filter(({ attributes }) => attributes.type === 'application/ld+json');
check(blocks.length === 1, `${blocks.length} JSON-LD blocks, expected 1`);
try {
  const graph = JSON.parse(blocks[0].inner)['@graph'];
  const types = Object.fromEntries(graph.map((node) => [node['@type'], node]));
  const ids = new Set(graph.map((node) => node['@id']));
  for (const type of ['WebSite', 'SoftwareApplication', 'SoftwareSourceCode', 'Person']) check(types[type], `JSON-LD has no ${type}`);
  const app = types.SoftwareApplication;
  check(app.softwareVersion === version, `JSON-LD version is ${app.softwareVersion}, expected ${version}`);
  check(app.offers?.price === 0 && app.offers?.priceCurrency === 'USD', 'JSON-LD needs an offer with price 0');
  check(/schema\.org\/|Application$/.test(app.applicationCategory), 'JSON-LD needs an application category');
  check(types.SoftwareSourceCode.codeRepository === 'https://github.com/kamilrybacki/splicedock', 'JSON-LD points to another repository');
  JSON.stringify(graph, (key, value) => {
    check(!['aggregateRating', 'review'].includes(key), `JSON-LD contains ${key}, which this site has no source for`);
    if (value && typeof value === 'object' && Object.keys(value).join() === '@id') check(ids.has(value['@id']), `JSON-LD refers to ${value['@id']}, which is not defined`);
    if (['url', 'image', 'screenshot', 'license', 'downloadUrl', 'releaseNotes', 'codeRepository'].includes(key)) check(/^https:\/\//.test(value), `JSON-LD ${key} is not an absolute address`);
    return value;
  });
  for (const file of [app.image, app.screenshot]) check(existsSync(DIST + file.replace(`${SITE}/`, '')), `JSON-LD image ${file} does not exist`);
} catch (error) {
  problems.push(`JSON-LD cannot be read: ${error.message}`);
}

// ---- files for machines ----
const lost = read('404.html');
check(/noindex/.test(metas(lost).get('robots') ?? ''), '404.html must be noindex');
check(!/rel="canonical"|ld\+json/.test(lost), '404.html must not have a canonical address or structured data');

const robots = read('robots.txt');
check(robots.includes(`Sitemap: ${SITE}/sitemap.xml`), 'robots.txt does not name the sitemap');
check(!/^Disallow:\s*\S/m.test(robots), 'robots.txt blocks something');

const sitemap = read('sitemap.xml');
const places = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]);
check(places.join() === `${SITE}/`, `sitemap.xml lists ${places.join() || 'nothing'}`);
const changed = /<lastmod>(.*?)<\/lastmod>/.exec(sitemap)?.[1];
check(changed && new Date(changed) <= new Date(), `sitemap.xml has the date "${changed}"`);

const llms = read('llms.txt').split('\n');
check(llms[0] === '# Splicedock' && llms[2]?.startsWith('> '), 'llms.txt must start with a title and a summary');
check(llms.some((line) => line.includes(version)), 'llms.txt does not name the current version');
for (const line of llms.filter((l) => l.startsWith('- '))) check(/^- \[[^\]]+\]\(https:\/\/[^)]+\)(: .+)?$/.test(line), `llms.txt has a malformed link: ${line}`);

try {
  for (const icon of JSON.parse(read('site.webmanifest')).icons) check(pngSize(icon.src.slice(1)) === icon.sizes, `${icon.src} is ${pngSize(icon.src.slice(1))}, expected ${icon.sizes}`);
} catch (error) {
  problems.push(`site.webmanifest cannot be read: ${error.message}`);
}
check(pngSize('apple-touch-icon.png') === '180x180', 'apple-touch-icon.png must be 180x180');
for (const file of ['favicon.ico', 'favicon.svg']) read(file);

if (problems.length) {
  console.error(`SEO: ${problems.length} problem(s)\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(`SEO: ok. Title ${title.length} characters, description ${description.length}, ${headings.length} headings, ${words.split(' ').length} words without JavaScript.`);
