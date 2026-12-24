# Lab

The patchbay on the website is a simulation. The lab is where its answers come from: a real Splicedock from
npm, configured like the panel, with stub tools behind it.

```bash
cd lab
npm ci
npm run record
```

It first starts the gateway with `src/data/splicedock.yaml`, the file that the website shows, because the page
says that Splicedock accepts it, and compares the colours of the admin UI with `src/styles/tokens.css`. Then it
starts the panel's configuration with the stubs on localhost, sends every call as every agent, approves and
rejects the calls that wait, and writes `tests/fixtures/recorded-<version>.json`. `npm test` in the repository
root then checks that `src/sim/gateway.ts` gives the same answers, the same audit entries and the same calls to
the tools.

| File | What it is |
| --- | --- |
| `splicedock.yaml` | The panel's rules. `@LAB@` becomes this folder, `@ROOT@` the certificate of the security key's maker. |
| `backends.mjs` | Stub payment and billing APIs, two MCP servers and a Vault with made-up keys. |
| `bin/gh`, `mint-gh.mjs` | A stub `gh` and a helper that mints a made-up token for it. |
| `skills/` | Two small skills. |
| `security-key.mjs` | A security key made of software, to approve `gh repo delete`. New certificates on every run. |
| `check-page.mjs` | Starts the gateway with the file on the page, and compares the colours. |
| `record.mjs` | The recorder. |

## When Splicedock releases a new version

1. Set the new version in `lab/package.json`, run `npm install` and `npm run record`.
2. Set `VERSION` and `RELEASED` in `src/data/site.ts`, and the file name in `tests/unit/gateway.test.ts`.
3. Run `npm test`. A failing test means the product changed how it answers. Change `src/sim/gateway.ts`, not
   the recording.
