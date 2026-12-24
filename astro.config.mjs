import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://splicedock.dev',
  output: 'static',
  trailingSlash: 'ignore',
  build: { format: 'file', inlineStylesheets: 'always' },
  devToolbar: { enabled: false },
});
