// Measures dist/ with Lighthouse, as a phone and as a desktop, and fails below the limit.
//
//   npm run lighthouse             three runs each, the median counts
//   RUNS=1 npm run lighthouse      a quick look
//
// Lighthouse comes from npx and not from package.json: nothing else needs its fifty packages.
// The reports are saved in lighthouse/, open the .html files in a browser.
import { execFile } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { chromium } from '@playwright/test';
import { serve } from './serve.mjs';

const VERSION = '13.9.1';
const LIMIT = 95;
const RUNS = Number(process.env.RUNS ?? 3);
const CATEGORIES = ['performance', 'accessibility', 'best-practices', 'seo'];
const FORMS = { phone: [], desktop: ['--preset=desktop'] };

const run = promisify(execFile);
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const env = { ...process.env, CHROME_PATH: process.env.CHROME_PATH ?? chromium.executablePath() };

mkdirSync('lighthouse', { recursive: true });
const server = await serve();
let failed = false;

for (const [form, flags] of Object.entries(FORMS)) {
  const reports = [];
  for (let i = 1; i <= RUNS; i++) {
    const path = `lighthouse/${form}-${i}`;
    await run('npx', ['--yes', `lighthouse@${VERSION}`, `${server.url}/`, ...flags, '--quiet', '--chrome-flags=--headless=new --no-sandbox', `--only-categories=${CATEGORIES}`, '--output=json', '--output=html', `--output-path=${path}`], { env });
    reports.push(JSON.parse(readFileSync(`${path}.report.json`, 'utf8')));
  }
  const scores = CATEGORIES.map((id) => [id, Math.round(median(reports.map((r) => r.categories[id].score)) * 100)]);
  const time = (id) => reports[0].audits[id].displayValue;
  console.log(`${form}: ${scores.map(([id, score]) => `${id} ${score}`).join(', ')}`);
  console.log(`  LCP ${time('largest-contentful-paint')}, TBT ${time('total-blocking-time')}, CLS ${time('cumulative-layout-shift')}, page ${time('total-byte-weight')}`);
  const audits = new Map(reports.flatMap((r) => Object.values(r.audits)).filter((a) => a.score !== null && a.score < 0.9 && a.scoreDisplayMode !== 'informative').map((a) => [a.id, a]));
  for (const { id, title, displayValue } of audits.values()) console.log(`  - ${id}: ${title}${displayValue ? ` (${displayValue})` : ''}`);
  failed ||= scores.some(([, score]) => score < LIMIT);
}
server.close();
if (failed) {
  console.error(`At least one score is below ${LIMIT}.`);
  process.exit(1);
}
