export const SITE = 'https://splicedock.dev';
export const DOCS = 'https://docs.splicedock.dev';
export const REPO = 'https://github.com/kamilrybacki/splicedock';
export const NPM = 'https://www.npmjs.com/package/splicedock';
/** Bump together with lab recordings: see docs/MAINTENANCE.md. */
export const VERSION = '7.7.2';
export const RELEASED = '2026-12-22';
export const IMAGE = `ghcr.io/kamilrybacki/splicedock:v${VERSION}`;
export const RELEASE_NOTES = `${REPO}/releases/tag/v${VERSION}`;

export const TITLE = 'Splicedock: self-hosted MCP gateway with policies and approvals';
export const DESCRIPTION =
  'Open-source, self-hosted MCP gateway. One endpoint for MCP servers, HTTP APIs, CLI tools and skills, with argument policies, human approvals and an audit trail.';

export const docs = (page = '', hash = '') => `${DOCS}/${page ? `${page}.html` : ''}${hash ? `#${hash}` : ''}`;
