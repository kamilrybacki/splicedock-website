// For coding agents that look for https://llmstxt.org files. It links to the documentation instead of
// repeating it, and it is not a search optimisation: see docs/SEO.md.
import { DEFINITION, IMAGE, REPO, VERSION, docs } from '../data/site';

const page = (name: string, slug: string, note: string) => `- [${name}](${docs(slug)}): ${note}`;

const text = `# Splicedock

> ${DEFINITION}

Version ${VERSION}. MIT licence. Runs on Node.js 22 or later, or as the container ${IMAGE}. MCP endpoint: port 8788, path /mcp, Streamable HTTP, bearer token per profile. Admin UI and metrics: port 8789.

MCP Guard, skills and Code Mode are off until they are switched on in the configuration.

## Install and connect

${page('Quickstart', 'start', 'start the gateway locally and verify the first tool result')}
- [Install skill](${REPO}/blob/main/skills/install-splicedock/SKILL.md): instructions for an agent that installs Splicedock and connects itself
${page('MCP clients and tokens', 'connect', 'create a profile token and connect an MCP client')}
${page('Self-hosting', 'self-hosting', 'HTTPS, Kubernetes, backups, PostgreSQL')}
${page('Troubleshooting', 'troubleshooting', 'connection, catalog, policy and YAML errors')}

## Configure

- [Annotated configuration](${REPO}/blob/main/splicedock.example.yaml): a longer example with comments
${page('Backends and tools', 'tools', 'MCP servers, HTTP APIs and command-line tools')}
${page('Profiles', 'profiles', 'which agent sees which tools')}
${page('Backend credentials', 'credentials', 'environment, Vault and minted tokens')}
${page('Argument policy', 'args-policy', 'deny a call or ask for approval based on its arguments')}
${page('Every policy mechanism', 'policy-mechanisms', 'one YAML example for each')}
${page('Policies and approvals', 'policies', 'command-line rules and human approval')}

## Features

${page('Guard and threat sources', 'guard', 'review of MCP servers, secret detection, threat feeds')}
${page('Skills', 'skills', 'serve skills over MCP')}
${page('Code Mode', 'code-mode', 'several tool calls in one sandboxed script')}
${page('Metrics, logs and traces', 'observability', 'Prometheus, JSON logs, OpenTelemetry')}

## Optional

- [Source code](${REPO})
- [Changelog](${REPO}/blob/main/CHANGELOG.md)
- [Security policy](${REPO}/blob/main/SECURITY.md)
`;

export const GET = () => new Response(text, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
