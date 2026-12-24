# splicedock.dev

The website of [Splicedock](https://github.com/kamilrybacki/splicedock), a self-hosted MCP gateway. One static
page, built around a patchbay that shows what the gateway does with a call.

![The Splicedock panel holding a payment that needs approval](public/social.png)

## Run it

Needs Node.js 22.23.4 or later.

```bash
npm ci
```

```bash
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server on http://localhost:4321 |
| `npm run build` | Writes the site to `dist/` |
| `npm run preview` | Serves `dist/` the way GitHub Pages does |
| `npm run check` | Type checks |
| `npm test` | Compares the simulation with answers recorded from a real gateway |
| `npm run validate` | HTML, metadata, structured data and links in `dist/` |
| `npm run test:e2e` | Browser tests in Chromium: scenarios, eight widths, axe, keyboard, no JavaScript. CI adds Firefox and WebKit |
| `npm run lighthouse` | Lighthouse on `dist/`, fails below 95 |
| `npm run images` | Redraws the icons and the social image from the built page |
| `npm run check:live` | Looks at the published site from the outside |

The browser tests need Chromium once: `npx playwright install chromium`.

## Where things are

| Path | What it holds |
| --- | --- |
| `src/pages/index.astro` | The order of the sections |
| `src/components/` | One component per section |
| `src/sim/` | The simulation: who may do what (`model.ts`), what the gateway decides (`gateway.ts`), when the signal moves (`schedule.ts`), how it is drawn (`geometry.ts`), what it says (`wording.ts`) |
| `src/scripts/patchbay.ts` | Moves the simulation onto the page |
| `src/data/` | Version, questions, recordings, the config file on the page, structured data |
| `src/styles/tokens.css` | Colours, type sizes, spacing |
| `lab/` | A real Splicedock with stub tools, to record new answers |
| `docs/` | [Product facts](docs/PRODUCT-FACTS.md), [design](docs/DESIGN.md), [search](docs/SEO.md), [deployment](docs/DEPLOYMENT.md), [maintenance](docs/MAINTENANCE.md) |

The page uses Astro for HTML, plain CSS and about 9 KB of compressed JavaScript. It loads nothing from other
hosts, sets no cookies and has no analytics.

## Licence

MIT. The fonts Space Grotesk and Space Mono are under the SIL Open Font License, see `public/fonts/`.
