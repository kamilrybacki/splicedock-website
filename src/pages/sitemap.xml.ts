import { execFileSync } from 'node:child_process';
import { SITE } from '../data/site';

/** The day the page last changed, from git, so that the same commit always gives the same file. */
function changed(): string | undefined {
  try {
    return execFileSync('git', ['log', '-1', '--format=%cs', '--', 'src', 'public'], { encoding: 'utf8' }).trim() || undefined;
  } catch {
    return undefined;
  }
}

export const GET = () => {
  const day = changed();
  const url = `<url><loc>${SITE}/</loc>${day ? `<lastmod>${day}</lastmod>` : ''}</url>`;
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${url}</urlset>\n`, {
    headers: { 'Content-Type': 'application/xml' },
  });
};
