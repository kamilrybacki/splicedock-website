// Serves dist/ the way GitHub Pages does: gzip, /page for page.html, 404.html with status 404.
//
//   npm run preview             http://localhost:4321
//   node scripts/serve.mjs 8080

import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const ROOT = fileURLToPath(new URL('../dist/', import.meta.url));
const TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/vnd.microsoft.icon',
  '.js': 'application/javascript; charset=utf-8',
  '.mp4': 'video/mp4',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml',
};
const COMPRESSED = /text|javascript|json|xml|svg/;

function find(path) {
  const base = join(ROOT, normalize(path));
  return [base, `${base}.html`, join(base, 'index.html')].find((file) => file.startsWith(ROOT) && existsSync(file) && statSync(file).isFile());
}

export function serve(port = 0) {
  const server = createServer((request, response) => {
    const found = find(decodeURIComponent(new URL(request.url, 'http://localhost').pathname));
    const file = found ?? join(ROOT, '404.html');
    const type = TYPES[extname(file)] ?? 'application/octet-stream';
    const head = { 'Content-Type': type, 'Cache-Control': 'max-age=600', 'Accept-Ranges': 'bytes' };
    const { size } = statSync(file);
    const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range ?? '');
    if (range && found) {
      const start = range[1] ? Number(range[1]) : size - Number(range[2]);
      const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      response.writeHead(206, { ...head, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 });
      createReadStream(file, { start, end }).pipe(response);
      return;
    }
    if (COMPRESSED.test(type) && /gzip/.test(request.headers['accept-encoding'] ?? '')) {
      const body = gzipSync(readFileSync(file));
      response.writeHead(found ? 200 : 404, { ...head, 'Content-Encoding': 'gzip', 'Content-Length': body.length, Vary: 'Accept-Encoding' });
      response.end(body);
      return;
    }
    response.writeHead(found ? 200 : 404, { ...head, 'Content-Length': size });
    createReadStream(file).pipe(response);
  });
  return new Promise((resolve) => server.listen(port, () => resolve({ url: `http://localhost:${server.address().port}`, close: () => server.close() })));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!existsSync(join(ROOT, 'index.html'))) {
    console.error('dist/ is empty. Run "npm run build" first.');
    process.exit(1);
  }
  const { url } = await serve(Number(process.argv[2] ?? process.env.PORT ?? 4321));
  console.log(`Serving dist/ at ${url}`);
}
