# Product facts

What the website may say about Splicedock, and where the proof is. Checked against release 8.0.0
(25 December 2026). Line numbers are from 7.7.2 and may have moved. Paths are in the [`splicedock`](https://github.com/kamilrybacki/splicedock) repository.
**Lab** means a real gateway gave that answer, see `lab/` and `tests/fixtures/`.

## What it is

| Fact | Proof |
| --- | --- |
| Self-hosted gateway between AI agents and MCP servers, HTTP APIs, command-line programs and skills | `README.md`, `src/config/schema.ts` |
| MIT licence, one maintainer, no hosted version | `LICENSE`, `README.md` |
| MCP over Streamable HTTP on port 8788, admin UI and metrics on 8789 | `src/config/schema.ts:655`, `Dockerfile:82` |
| npm package `splicedock`, image `ghcr.io/kamilrybacki/splicedock` for amd64 and arm64 with SBOM and provenance | `.github/workflows/ci.yml:129` |
| Node.js 22 or later. SQLite for one instance, PostgreSQL for several | `package.json:28`, `docs/web/self-hosting-page.mjs:176` |
| Any MCP client with Streamable HTTP and an Authorization header | `docs/web/pages.mjs:160`. Pi 1.11.0 connected to the lab gateway with `pi mcp add … --bearer-token-env-var`. Cursor documents `url` and `headers` in [`mcp.json`](https://cursor.com/docs/mcp) |
| Profiles are copied into the database on the first start. Later the file only adds tools and skills to them | `src/services/profiles/runtime/loader.ts:37` |
| A policy set in the admin UI belongs to the profile, so it replaces the default one in the file. The admin UI cannot add `cli_passthrough` tools | `src/config/schema.ts:235`, `src/services/admin/adapters/fastify/routes/tools.ts:84` |
| With npm, command-line tools need `SPLICEDOCK_BIN`, a folder that the gateway can write to. The image includes `gh` | `src/services/tools/adapters/cli/installer.ts:38`, `Dockerfile:39` |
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
| The queue shows a command as it is. Of other arguments it shows all, with values that look like secrets hidden | `src/services/policy/args/preview.ts:31`, `src/services/approvals/adapters/fastify/page.ts` |
| An approval is for one caller, tool and exact arguments, works once and ends after ten minutes at most | `src/services/approvals/base.ts:131`, `src/config/schema.ts:700`, **Lab** |
| A rejection adds no second entry to the audit log. An approved command adds one entry when it runs, an approved call with argument rules two | **Lab** |
| `require_strong` is set per tool. `gh repo delete` always needs it | `src/config/schema.ts:242`, `src/services/policy/cli/profiles/gh.ts:203`, **Lab** |
| Strong approval needs a registered hardware security key whose maker is in `hardware_roots`. Without that list no key can be registered. Synced passkeys are refused | `src/services/approvals/adapters/fastify/webauthn.ts:44`, `:85`, `:91`, `server.ts:48`, **Lab** |

## Credentials and log

| Fact | Proof |
| --- | --- |
| Keys come from the environment, Vault or a helper that issues short-lived tokens per profile | `docs/web/pages.mjs:281`, **Lab** |
| Values from the environment and Vault are read on every call. Issued tokens are kept until they expire | `src/services/secrets/broker.ts:119` |
| An injected secret of eight characters or more is removed from the output of `cli_passthrough` tools if it appears there as it is. Answers of HTTP and `cli` tools are passed on unchanged | `src/services/tools/adapters/cli/passthrough.ts:397`, `redact.ts` |
| The decision is `allow`, `deny`, or `approval` for a held call (since 8.0.0) | **Lab** |
| The audit log has time, tool, decision, rule, number of arguments and request id. Never the arguments, the agent or the approver | `src/services/audit/base.ts:9` |
| It keeps about the latest 2,000 entries. Allowed commands are in it only with `audit: true` | `src/services/audit/base.ts:33`, **Lab** |
| Not in it: tools outside the profile, skill calls, the approve or reject decision itself | **Lab** |
| Prometheus metrics and OTLP traces | `src/services/metrics/adapters/prometheus/index.ts:74` |

## MCP Guard and Dockwatch

| Fact | Proof |
| --- | --- |
| **Off by default**, and only for MCP servers, not for HTTP or command-line tools | `src/config/schema.ts:607`, `src/services/mcp/adapters/express/server.ts:74` |
| A new server's tools stay hidden until someone reviews them. A changed tool list goes back to review | **Lab** |
| Descriptions are checked for hidden characters and known phrases | `src/services/mcp-guard/policy/catalog.ts` |
| Arguments and results are checked for six secret formats: private keys, AWS, `sk-`, GitHub, Bearer, JWT. Results also for type and size | `src/services/mcp-guard/call-guard.ts:193`, **Lab** |
| Threat feeds are opt-in: CERT Polska, URLhaus (needs a free key), own sources in TypeScript. Built-in feeds block at once, own ones report until promoted | `src/config/schema.ts:617`, `src/services/dockwatch-sources/starter-pack.ts:8` |
| Feeds are compared with the server's own configured address and its parent domains, nothing else | `packages: []` in `src/services/upstreams/adapters/mcp/driver.ts:423` |

## Skills and Code Mode

| Fact | Proof |
| --- | --- |
| Skills are off by default, listed per profile, scanned before they are shown. The gateway never runs their scripts | `src/services/skills/adapters/fs/source.ts:6`, **Lab** |
| Hints that point from a tool to a skill are off by default | `src/config/schema.ts:592` |
| Code Mode is switched on per profile: JavaScript in a sandbox, at most 50 calls, 4 at a time, 30 seconds, 64 KiB result | `src/services/code-mode/adapters/quickjs/executor.ts:26`, **Lab** |
| Only the result and a short list of the calls go back. The tool list is not shorter with Code Mode | **Lab** |

## Do not say

- "Swipe to approve". `/admin/swipe` redirects to the approvals page
  (`src/services/admin/adapters/fastify/web.ts:73`).
- "Push notifications" without saying that they need VAPID keys in the configuration.
- "Passkey approval". Synced passkeys are refused.
- "Threat feeds check every call", or hosts and packages in a tool list. They are optional, only part of MCP Guard,
  and compared with the server's own address. Leave threat.cafe out: it lists packages, which 8.0.0 does not compare.
- "The agent can never see the credential". It is not given to the agent, but an HTTP API that repeats it in an
  answer would show it.
- "Checks the arguments of every call". Arguments are checked only against the rules someone wrote.
- "You see the exact arguments" about the approval queue. That is true for commands only.
- "Code Mode keeps tool definitions out of the context". Clients still get the whole list.
- "The call pauses and then continues". The agent repeats it.
- "Stops prompt injection", "secure by default", "the only" or "the first". Other gateways have most of these
  features. What is uncommon is the combination.
- Any number of users, stars, downloads or milliseconds.
