# Handoff

Read this first when you pick the work up. `PLAN.md` has the decisions and the checklist, `docs/` the details.

## Where things stand

The site is built, tested and ready to publish. It is not published: Pages is off and the DNS of
`splicedock.dev` has not been touched. Both wait for the owner, step by step in `docs/DEPLOYMENT.md`.

CI is green when these pass: types, unit tests, HTML, search metadata, links, browser tests in Chromium,
Firefox and WebKit, axe, and Lighthouse with at least 95 in every category.

## What waits for the owner

1. Approve the launch, then follow `docs/DEPLOYMENT.md` from step 1.
2. Check the wording against the search report that was meant to come with the brief. It was not attached, so
   `docs/SEO.md` rests on current public sources instead.
3. After the launch, change the addresses in the `splicedock` repository that still name `github.io`
   (last step in `docs/DEPLOYMENT.md`).

## Rules that are easy to break

- Every statement about the product comes from `docs/PRODUCT-FACTS.md`. Check the product before adding one.
- `src/sim/gateway.ts` must give the recorded answers (`npm test`). Do not edit the recordings by hand.
- `src/data/splicedock.yaml` is shown on the page and is accepted by the real config loader. Keep it that way.
- The install commands are run as shown, from an empty folder, by `.github/workflows/outside.yml`. Change the
  page and that workflow tells you whether they still work.
- Colour means a decision. Nothing else on the page gets cyan, amber or coral.
- Nothing is deployed until the owner says so: `.github/workflows/deploy.yml` only runs by hand.

## When Splicedock has a new release

`docs/MAINTENANCE.md` lists what to change and how to record the answers again.
