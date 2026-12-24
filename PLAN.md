# Plan

The official website for Splicedock, https://splicedock.dev. One page, static, built around one object: a
patchbay you can use.

## Decisions

| Question | Answer |
| --- | --- |
| Stack | Astro (static output), plain CSS with tokens, small TypeScript modules. No UI framework, no runtime server. |
| Idea | The gateway is a cream faceplate on graphite, the only bright object on the page. Everything else stays quiet. |
| Colour | Colour only means a decision: cyan went through, amber is held, coral was stopped. |
| Headline | "An MCP gateway that can say no, or ask you first." It replaces "One gateway. Full control.", which several gateways use in some form and which does not say what the product is. |
| Simulation | Pure functions in `src/sim`, tested against answers recorded from a real gateway in `lab/`. Labelled as a simulation on the page. |
| Order | Hero, patchbay, before and after, config file, approvals, MCP Guard, recordings, install, questions. |
| Tracking | None. |

## Progress

- [x] Product research, written down in `docs/PRODUCT-FACTS.md`
- [x] Competitors, search and hosting research
- [x] Patchbay engine and recorded answers
- [x] Pass 1: composition, identity, order of the page
- [x] Pass 2: patchbay motion, recordings, phone layout
- [x] Pass 3: whole page, remove what is not needed
- [x] Head metadata, social image, icons, robots, sitemap, llms.txt, 404
- [x] Validators and CI, deployment workflow, DNS instructions
- [x] Browser tests at eight widths, axe, Lighthouse
- [x] Every sentence on the page checked against the product's source, install commands run as shown
- [ ] First deployment, waits for the owner: `docs/DEPLOYMENT.md`
