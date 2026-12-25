# Maintenance

## When Splicedock releases a new version

The workflow **New Splicedock release** looks for one every hour. It installs it in the lab, records the answers
again, sets `VERSION` and `RELEASED`, compares the simulation with the new answers, and opens a pull request.
Merging that publishes the site. To do the same here, run `npm ci && node scripts/new-release.mjs && npm test`.

What is left for a person:

1. If the pull request is a draft that says "needs work", the product answers differently now, or the lab did not
   finish. Change `src/sim/gateway.ts`, never the recording. The lab also checks that the new version accepts the
   config file on the page and that the admin UI still has the colours in `src/styles/tokens.css`.
2. Read the changelog against [`PRODUCT-FACTS.md`](PRODUCT-FACTS.md) and correct the page where needed.
3. If the approval queue or the Guard page changed, take new screenshots, see below, and set `PICTURED` in
   `src/data/site.ts`.
4. If `public/social.png` should change, run `npm run build && npm run images`.

A pull request that you close does not come back. GitHub stops scheduled workflows in a repository without changes
for 60 days and writes an email first; **Actions > New Splicedock release > Enable workflow** starts it again.

## Changing the page

- **Text**: in the components, `src/data/questions.ts` and `src/sim/wording.ts`. Short sentences, active voice,
  no claim that is not in `PRODUCT-FACTS.md`.
- **A new call on the panel**: add it to `CALLS` in `src/sim/model.ts` and to `lab/record.mjs`, record it, then
  teach `gateway.ts` and `wording.ts`. The table under the panel fills itself.
- **A link to the documentation**: use `docs('page', 'anchor')`. The weekly **Links and install commands**
  workflow checks that both exist.
- **An install command**: change it in `src/components/Install.astro`, build, and run
  `node scripts/try-install.mjs npm`, or `container`. It runs the commands as the page shows them and calls the
  demo tool. The same workflow does this once a week and after every change to them.

## Screenshots and recordings

Screenshots are taken from a real gateway in the lab configuration, never drawn or edited.

| File in `public/product/` | View |
| --- | --- |
| `approvals-phone-390.webp`, `-780.webp` | `/admin/approvals`, 390 by 844, two calls waiting |
| `guard-review-788.webp`, `-1576.webp` | the "Awaiting approval" card on the Guard page, desktop |
| `guard-review-phone-720.webp` | the same card on a phone |

The recordings come from the documentation in the `splicedock` repository (`docs/web`). Only 06, 07, 10, 12
and 13 or later are usable: the others show the light admin UI from before 7.7. To add one, put an MP4 without
sound and a WebP poster into `public/demos/`, describe it in `src/data/recordings.ts` and run `npm test`, which
checks size, length and that it can start before it is loaded:

```bash
ffmpeg -i in.mp4 -an -c:v libx264 -crf 24 -preset slow -pix_fmt yuv420p -movflags +faststart public/demos/NAME.mp4
```

## Dependencies

Dependabot opens grouped updates once a month. `npm audit` lists `css-what` and `domutils`, which come with
Astro through `svgo`. They only run during the build, on files from this repository, and the site does not use
`svgo`. An Astro update will remove the warning.
