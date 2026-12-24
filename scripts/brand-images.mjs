// Draws the icons and the social image from the site itself. Run it after changing the mark, the hero
// or the panel, look at the result, and commit it:
//
//   npm run build && npm run images

import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { serve } from './serve.mjs';

const PUBLIC = new URL('../public/', import.meta.url);
const mark = readFileSync(new URL('brand/splicedock-mark.svg', PUBLIC), 'utf8');

const server = await serve();
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});

/** The mark on its own dark tile. `inset` is the empty margin a maskable icon needs. */
async function icon(size, { inset = 0, square = false } = {}) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  const side = Math.round(size * (1 - 2 * inset));
  await page.setContent(`<body style="margin:0;display:grid;place-items:center;width:${size}px;height:${size}px;background:${square ? '#111' : 'transparent'}"><style>svg{display:block;width:${side}px;height:${side}px}</style>${mark}`);
  const png = await page.screenshot({ omitBackground: true });
  await page.close();
  return png;
}

/** An .ico file is a small header followed by ordinary PNG files. */
function ico(images) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ size, png }, i) => {
    const at = 6 + 16 * i;
    head.writeUInt8(size, at);
    head.writeUInt8(size, at + 1);
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(png.length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += png.length;
  });
  return Buffer.concat([head, ...images.map(({ png }) => png)]);
}

async function social() {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' });
  await page.goto(`${server.url}/`);
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({
    content: `
      .site-header nav, .hero-side, .patchbay-intro, .dock, .readouts, .crosspoints { display: none !important; }
      .site-header { padding-block: 26px 0 !important; }
      .logo { font-size: 27px !important; }
      .logo svg { width: 48px; height: 48px; }
      .hero { display: block !important; padding-top: 16px !important; }
      .hero h1 { font-size: 68px !important; line-height: 0.98; }
      .hero h1 span { display: inline !important; }
      .hero h1 span:last-child { display: block !important; }
      main > .patchbay { margin-top: 30px !important; }
    `,
  });
  await page.waitForFunction(() => document.querySelector('[data-rig]').dataset.outcome === 'held');
  await page.waitForTimeout(300);
  await page.evaluate(() => scrollTo(0, 0));
  const png = await page.screenshot({ animations: 'disabled' });
  await page.close();
  return png;
}

try {
  writeFileSync(new URL('favicon.svg', PUBLIC), mark);
  writeFileSync(new URL('favicon.ico', PUBLIC), ico(await Promise.all([16, 32, 48].map(async (size) => ({ size, png: await icon(size) })))));
  writeFileSync(new URL('icon-192.png', PUBLIC), await icon(192));
  writeFileSync(new URL('icon-512.png', PUBLIC), await icon(512));
  writeFileSync(new URL('icon-maskable-512.png', PUBLIC), await icon(512, { inset: 0.14, square: true }));
  writeFileSync(new URL('apple-touch-icon.png', PUBLIC), await icon(180, { inset: 0.08, square: true }));
  writeFileSync(new URL('social.png', PUBLIC), await social());
} finally {
  await browser.close();
  server.close();
}
