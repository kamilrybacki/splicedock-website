// Looks at the published site from the outside: DNS, HTTPS, redirects and files. It changes nothing.
//
//   npm run check:live                            splicedock.dev, www and docs
//   npm run check:live -- http://localhost:4321   only the files, against "npm run preview"
import { promises as dns } from 'node:dns';
import { SITE } from './html.mjs';

const HOST = new URL(SITE).host;
const PAGES = 'kamilrybacki.github.io';
// https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site
const IPV4 = ['185.199.108.153', '185.199.109.153', '185.199.110.153', '185.199.111.153'];
const IPV6 = ['2606:50c0:8000::153', '2606:50c0:8001::153', '2606:50c0:8002::153', '2606:50c0:8003::153'];

const base = process.argv[2] ?? SITE;
let failed = 0;
function report(ok, what, found) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}${ok ? '' : `\n      found: ${found}`}`);
}
const lookup = (name, type) => dns.resolve(name, type).catch((error) => (error.code === 'ENODATA' ? [] : [error.code === 'ENOTFOUND' ? 'no such name' : error.code]));
const written = (record) => (typeof record === 'string' ? record : Array.isArray(record) ? record.join('') : JSON.stringify(record));
const same = (a, b) => [...a].sort().join() === [...b].sort().join();
async function get(address) {
  try {
    const response = await fetch(address, { redirect: 'manual', signal: AbortSignal.timeout(15_000) });
    return { status: response.status, to: response.headers.get('location') ?? '', type: response.headers.get('content-type') ?? '', body: await response.text() };
  } catch (error) {
    return { status: 0, to: '', type: '', body: '', error: error.cause?.code ?? error.message };
  }
}
const seen = (r) => (r.status ? `${r.status} ${r.to || r.type}` : r.error);

if (base === SITE) {
  const names = [[HOST, 'NS'], [HOST, 'A'], [HOST, 'AAAA'], [HOST, 'CAA'], [HOST, 'TXT'], [`www.${HOST}`, 'CNAME'], [`docs.${HOST}`, 'CNAME'], [`any-other-name.${HOST}`, 'CNAME'], [`any-other-name.${HOST}`, 'A']];
  const answers = await Promise.all(names.map(([name, type]) => lookup(name, type)));
  console.log('Public DNS records now. An answer for any-other-name means there is a * record.');
  names.forEach(([name, type], i) => console.log(`      ${name} ${type}: ${answers[i].map(written).join(', ') || 'none'}`));
  console.log('');

  const [, a, aaaa, caa, , www] = answers;
  report(same(a, IPV4), `${HOST} has the four A records of GitHub Pages`, a.join(', '));
  report(same(aaaa, IPV6), `${HOST} has the four AAAA records of GitHub Pages`, aaaa.join(', '));
  report(same(www, [PAGES]), `www.${HOST} is a CNAME for ${PAGES}`, www.join(', '));
  report(caa.length === 0 || caa.some((r) => r.issue === 'letsencrypt.org'), 'CAA records let GitHub get a certificate', JSON.stringify(caa));

  // An invalid certificate makes these requests fail, so an answer also proves the certificate.
  const redirects = { [`http://${HOST}/`]: `${SITE}/`, [`https://www.${HOST}/`]: `${SITE}/` };
  for (const [from, to] of Object.entries(redirects)) {
    const answer = await get(from);
    report(answer.status === 301 && answer.to === to, `${from} redirects to ${to}`, seen(answer));
  }
  const docs = await get(`https://docs.${HOST}/`);
  report(docs.status === 200, `https://docs.${HOST}/ still answers`, seen(docs));
}

const front = await get(`${base}/`);
report(front.status === 200, `${base}/ answers`, seen(front));
report(front.body.includes(`<link rel="canonical" href="${SITE}/">`), 'the page names its canonical address', front.body.slice(0, 120));
const lost = await get(`${base}/no-such-page`);
report(lost.status === 404 && lost.body.includes('Nothing is plugged in here'), 'unknown addresses get the 404 page', seen(lost));
for (const [file, type] of Object.entries({ 'robots.txt': 'text/plain', 'llms.txt': 'text/plain', 'sitemap.xml': 'xml', 'site.webmanifest': 'manifest', 'social.png': 'image/png', 'favicon.ico': 'image' })) {
  const answer = await get(`${base}/${file}`);
  report(answer.status === 200 && answer.type.includes(type), `/${file} is there`, seen(answer));
}

console.log(failed ? `\n${failed} of the checks failed.` : '\nEverything is in place.');
process.exitCode = failed ? 1 : 0;
