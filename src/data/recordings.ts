export interface Recording {
  readonly id: string;
  readonly title: string;
  readonly text: string;
  readonly alt: string;
  readonly seconds: number;
  readonly width: number;
  readonly height: number;
  readonly link: string;
  readonly page: string;
  readonly hash?: string;
}

// Terminal recordings published with the documentation. The older recordings of the admin UI are left
// out on purpose: they show a design that 7.7 replaced.
export const RECORDINGS: readonly Recording[] = [
  {
    id: 'code-mode',
    title: 'Code Mode: 246 tools, four lines back',
    text: 'Claude Code sends one short script. It runs in a sandbox inside the gateway, reads the whole tool list there and sends back a summary of four lines instead of the list.',
    alt: 'Claude Code answers with a four-line summary: 246 tools in total, 83 of them from Grafana.',
    seconds: 30,
    width: 1344,
    height: 756,
    link: 'How Code Mode works',
    page: 'code-mode',
  },
  {
    id: 'slash-skills',
    title: 'Skills over MCP, as slash commands',
    text: 'A skill lives in one folder on the gateway. Claude Code asks for the list over MCP and offers each skill as a command, with nothing to copy into the project.',
    alt: 'Claude Code lists six Splicedock skills as slash commands, each with its description.',
    seconds: 17,
    width: 1148,
    height: 784,
    link: 'Skills in Claude Code',
    page: 'skills',
    hash: 'client',
  },
  {
    id: 'skill-hints',
    title: 'Codex finds the right runbook by itself',
    text: 'With skill hints switched on, a tool can point to a skill. Asked whether the disk is full, Codex follows the hint, reads the runbook first and answers in the format it asks for.',
    alt: 'Codex reports a full disk in a table and notes that it was checked with the disk-report runbook.',
    seconds: 62,
    width: 1280,
    height: 720,
    link: 'Skill hints',
    page: 'skills',
    hash: 'hints',
  },
  {
    id: 'policy-guard',
    title: 'One command allowed, one refused',
    text: 'gh repo view runs with a short-lived token that the gateway mints. gh secret list is refused before gh starts, and the agent reads why.',
    alt: 'Claude Code reports that repo view was allowed and secret list was denied by policy.',
    seconds: 31,
    width: 1344,
    height: 756,
    link: 'Command-line policies',
    page: 'policies',
  },
  {
    id: 'agent-install',
    title: 'Codex installs Splicedock from one prompt',
    text: 'The machine has Codex, Node.js, npm and Git. Codex asks how you want to run Splicedock, installs the package, checks it with a real call and connects itself.',
    alt: 'Codex asks whether to install Splicedock from npm, as a container or from source.',
    seconds: 143,
    width: 1280,
    height: 720,
    link: 'The quickstart',
    page: 'start',
  },
];
