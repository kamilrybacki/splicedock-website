# Handoff

Read this first when you pick the work up. `PLAN.md` has the decisions and the checklist.

## Where things stand

The page is complete in its first version. Pass 1 is done, passes 2 and 3 are next.

## Rules that are easy to break

- Every statement about the product comes from `docs/PRODUCT-FACTS.md`. Check the product before adding one.
- `src/sim/gateway.ts` must give the recorded answers (`npm test`). Do not edit the recordings by hand.
- `src/data/splicedock.yaml` is shown on the page and is accepted by the real config loader. Keep it that way.
- Nothing is deployed until the owner says so: `.github/workflows/deploy.yml` only runs by hand.
