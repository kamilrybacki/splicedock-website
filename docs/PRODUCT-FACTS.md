# Product facts

What the website may say about Splicedock, and where the proof is. Checked against release 7.7.2
(22 December 2026). Paths are in the [`splicedock`](https://github.com/kamilrybacki/splicedock) repository.
**Lab** means a real gateway gave that answer, see `lab/` and `tests/fixtures/`.

## What it is

| Fact | Proof |
| --- | --- |
| Self-hosted gateway between AI agents and MCP servers, HTTP APIs, command-line programs and skills | `README.md`, `src/config/schema.ts` |
| MIT licence, one maintainer, no hosted version | `LICENSE`, `README.md` |
| MCP over Streamable HTTP on port 8788, admin UI and metrics on 8789 | `src/config/schema.ts:655`, `Dockerfile:82` |
| npm package `splicedock`, image `ghcr.io/kamilrybacki/splicedock` for amd64 and arm64 with SBOM and provenance | `.github/workflows/ci.yml:129` |
| Node.js 22 or later. SQLite for one instance, PostgreSQL for several | `package.json:28`, `docs/web/self-hosting-page.mjs:176` |
| Any MCP client with Streamable HTTP and an Authorization header | `docs/web/pages.mjs:160` |
| Profile tokens are made with the admin API, for at most 30 days. The admin UI cannot make them | `src/services/admin/adapters/fastify/routes/profiles/tokens.ts:18`, checked in the running UI |

## What happens to a call

Order: token and profile, tool list, policy, approval, MCP Guard, credential, the tool, checks on the result,
audit log. **Lab**

| Fact | Proof |
| --- | --- |
| Each agent has a token. The token decides the profile, the profile decides the tools and skills | **Lab** |
| A tool outside the profile is not in the tool list, and calling it answers "not found". This is not in the audit log | `src/services/mcp/adapters/express/server.ts:266`, **Lab** |
| Rules look at arguments: equals, in, not in, regular expression, greater, less, exists. A rule that cannot be evaluated denies | `src/services/policy/args/`, **Lab** |
| Command-line rules match subcommands and flags. Programs start without a shell, from a list of allowed paths | `src/services/tools/adapters/cli/passthrough.ts:561`, `src/config/schema.ts:253` |
| A profile's own policy for a tool replaces the default policy for that tool. They are not merged | `src/config/schema.ts:235` |
| No matching rule means the call is allowed | **Lab** |

## Approvals

| Fact | Proof |
| --- | --- |
| The agent gets "approval required" at once. The call is not left hanging | **Lab** |
| The agent waits with `approvals__wait` and repeats the call itself | `src/services/mcp/adapters/express/tools/builtin.ts:66`, **Lab** |
| An approval is for one caller, tool and exact arguments, works once and ends after ten minutes at most | `src/services/approvals/base.ts:131`, `src/config/schema.ts:700`, **Lab** |
| A rejection adds no second entry to the audit log | **Lab** |
| `require_strong` is set per tool. `gh repo delete` always needs it | `src/config/schema.ts:242`, `src/services/policy/cli/profiles/gh.ts:203`, **Lab** |
| Strong approval needs a hardware security key with a known maker. Synced passkeys are refused | `src/services/approvals/adapters/fastify/webauthn.ts:44`, `:85`, `:91` |

## Credentials and log

| Fact | Proof |
| --- | --- |
| Keys come from the environment, Vault or a helper that issues short-lived tokens per profile | `docs/web/pages.mjs:281`, **Lab** |
| Values from the environment and Vault are read on every call. Issued tokens are kept until they expire | `src/services/secrets/broker.ts:119` |
| Injected secrets are removed from the output of command-line tools | `src/services/tools/adapters/cli/passthrough.ts:397` |
| The audit log has time, tool, decision, rule, number of arguments and request id. Never the arguments | `src/services/audit/base.ts:9` |
| Prometheus metrics and OTLP traces | `src/services/metrics/adapters/prometheus/index.ts:74` |

## MCP Guard and Dockwatch

| Fact | Proof |
| --- | --- |
| **Off by default**, and only for MCP servers, not for HTTP or command-line tools | `src/config/schema.ts:607`, `src/services/mcp/adapters/express/server.ts:74` |
| A new server's tools stay hidden until someone reviews them. A changed tool list goes back to review | **Lab** |
| Descriptions are checked for hidden characters and known phrases | `src/services/mcp-guard/policy/catalog.ts` |
| Arguments and results are checked for secrets, results also for type and size | `src/services/mcp-guard/call-guard.ts:193`, **Lab** |
| Threat feeds are opt-in: CERT Polska, threat.cafe, URLhaus (needs a key), own sources in TypeScript | `src/config/schema.ts:617`, `src/services/dockwatch-sources/starter-pack.ts:8` |

## Skills and Code Mode

| Fact | Proof |
| --- | --- |
| Skills are off by default, listed per profile, scanned before they are shown. The gateway never runs their scripts | `src/services/skills/adapters/fs/source.ts:6`, **Lab** |
| Code Mode is switched on per profile: JavaScript in a sandbox, at most 50 calls, 4 at a time, 30 seconds, 64 KiB result | `src/services/code-mode/adapters/quickjs/executor.ts:26`, **Lab** |

## Do not say

- "Swipe to approve" or "push notifications". `/admin/swipe` now redirects to the approvals page
  (`src/services/admin/adapters/fastify/web.ts:73`).
- "Passkey approval". Synced passkeys are refused.
- "Threat feeds check every call". They are optional and only part of MCP Guard.
- "The call pauses and then continues". The agent repeats it.
- "Stops prompt injection", "secure by default", "the only" or "the first". Other gateways have most of these
  features. What is uncommon is the combination.
- Any number of users, stars, downloads or milliseconds.

## Not recorded in the lab

- `repo delete` after approval: it needs a real security key, so the last line of that scenario is stub text.
- `run-script` with the `catalog` pin pulled: derived from the rules, not recorded.
