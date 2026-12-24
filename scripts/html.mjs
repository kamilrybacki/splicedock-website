// The few things the validators need from a page. Astro always writes attributes in double quotes.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
export const SITE = 'https://splicedock.dev';

export const decode = (text) =>
  text.replace(/&(amp|lt|gt|quot|#39|#x27|nbsp);/g, (_, name) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#x27': "'", nbsp: ' ' })[name]);

/** Every opening tag with this name, as { attributes, inner? }. */
export function tags(html, name) {
  return [...html.matchAll(new RegExp(`<${name}\\b((?:"[^"]*"|[^">])*)>`, 'gi'))].map((match) => {
    const attributes = Object.fromEntries([...match[1].matchAll(/([^\s=/]+)(?:="([^"]*)")?/g)].map(([, key, value]) => [key.toLowerCase(), decode(value ?? '')]));
    const end = html.indexOf(`</${name}>`, match.index);
    return { attributes, inner: end < 0 ? '' : html.slice(match.index + match[0].length, end) };
  });
}

/** What a reader without JavaScript or styles gets. */
export const text = (html) =>
  decode(html.replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

export const pages = () => readdirSync(DIST).filter((file) => file.endsWith('.html')).map((file) => ({ file, html: readFileSync(DIST + file, 'utf8') }));
