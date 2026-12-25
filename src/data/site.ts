export const SITE = 'https://splicedock.dev';
export const DOCS = 'https://docs.splicedock.dev';
export const REPO = 'https://github.com/kamilrybacki/splicedock';
export const NPM = 'https://www.npmjs.com/package/splicedock';
/** VERSION and RELEASED are set by scripts/new-release.mjs, together with the recorded answers. */
export const VERSION = '8.0.0';
/** The version the pictures in public/product/ were taken from. */
export const PICTURED = '8.0.0';
export const RELEASED = '2026-12-25';
export const IMAGE = `ghcr.io/kamilrybacki/splicedock:v${VERSION}`;
export const RELEASE_NOTES = `${REPO}/releases/tag/v${VERSION}`;

export const TITLE = 'Splicedock: self-hosted MCP gateway with policies and approvals';
export const DESCRIPTION =
  'Open-source, self-hosted MCP gateway. One endpoint for MCP servers, HTTP APIs, CLI tools and skills, with argument policies, human approvals and an audit trail.';

/** One self-contained definition, used in structured data and llms.txt. */
export const DEFINITION =
  'Splicedock is an open-source, self-hosted MCP gateway. AI agents such as Claude Code and Codex connect to one endpoint, and Splicedock decides which MCP servers, HTTP APIs, command-line tools and skills each agent can use, checks arguments against your rules, holds selected calls for human approval, adds credentials without giving them to the agent and keeps an audit log.';

export const docs = (page = '', hash = '') => `${DOCS}/${page ? `${page}.html` : ''}${hash ? `#${hash}` : ''}`;
