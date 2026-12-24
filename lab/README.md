# Lab

The patchbay on the website is a simulation. The lab is where its answers come from: a real Splicedock from
npm, configured like the panel, with stub tools behind it.

```bash
cd lab
npm ci
npm run record
```

The recorder starts the gateway and the stubs on localhost, sends every call as every agent, approves and
rejects the payments, and writes `tests/fixtures/recorded-<version>.json`. `npm test` in the repository root
then checks that `src/sim/gateway.ts` gives the same answers, the same audit entries and the same calls to
the tools.

| File | What it is |
| --- | --- |
| `splicedock.yaml` | The panel's rules. `@LAB@` becomes this folder. |
| `backends.mjs` | Stub payment and billing APIs, two MCP servers and a Vault with made-up keys. |
| `bin/gh`, `mint-gh.mjs` | A stub `gh` and a helper that mints a made-up token for it. |
| `skills/` | Two small skills. |
| `record.mjs` | The recorder. |

## When Splicedock releases a new version

1. Set the new version in `lab/package.json`, run `npm install` and `npm run record`.
2. Set `VERSION` and `RELEASED` in `src/data/site.ts`, and the file name in `tests/unit/gateway.test.ts`.
3. Run `npm test`. A failing test means the product changed how it answers. Change `src/sim/gateway.ts`, not
   the recording.

What the lab cannot record: approving `repo delete` needs a hardware security key, so the answer after that
approval is the stub's own text.
