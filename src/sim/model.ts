// The patchbay's configuration. It mirrors lab/splicedock.yaml, the file a real gateway ran with
// when tests/fixtures/recorded-<version>.json was recorded. Change one and you must change both.

export type AgentId = 'claude-code' | 'codex' | 'cursor' | 'pi' | 'support-bot';
export type CallId =
  | 'send-payment'
  | 'read-repo'
  | 'list-secrets'
  | 'fetch-bill'
  | 'leak-token'
  | 'find-skill'
  | 'delete-repo'
  | 'run-script';
export type StageId = 'profile' | 'policy' | 'approval' | 'guard' | 'credentials';
export type LaneId = 'mcp' | 'http' | 'cli' | 'skills';
/** One switch in the profile module. Tool groups are tool name prefixes. */
export type PinId = 'gh' | 'pay' | 'billing' | 'notes' | 'catalog' | 'skills' | 'code mode';

export interface Agent {
  readonly id: AgentId;
  readonly label: string;
  readonly pins: readonly PinId[];
  readonly skills: readonly SkillName[];
}

export type SkillName = 'refund-runbook' | 'release-notes';

export const SKILLS: Readonly<Record<SkillName, string>> = {
  'refund-runbook': 'Steps for refunding a customer, including who signs off.',
  'release-notes': 'Write release notes in the house format from merged pull requests.',
};

export const PINS: readonly PinId[] = ['gh', 'pay', 'billing', 'notes', 'catalog', 'skills', 'code mode'];

export const AGENTS: readonly Agent[] = [
  {
    id: 'claude-code',
    label: 'Claude Code',
    pins: ['gh', 'pay', 'billing', 'notes', 'catalog', 'skills', 'code mode'],
    skills: ['refund-runbook', 'release-notes'],
  },
  { id: 'codex', label: 'Codex', pins: ['gh', 'billing', 'notes', 'catalog', 'skills'], skills: ['release-notes'] },
  { id: 'cursor', label: 'Cursor', pins: ['gh', 'notes', 'catalog', 'skills', 'code mode'], skills: ['release-notes'] },
  { id: 'pi', label: 'Pi', pins: ['billing', 'catalog', 'skills', 'code mode'], skills: ['release-notes'] },
  { id: 'support-bot', label: 'Your own agent', pins: ['pay', 'billing', 'catalog', 'skills'], skills: ['refund-runbook'] },
];

export const STAGES: readonly StageId[] = ['profile', 'policy', 'approval', 'guard', 'credentials'];

export interface Lane {
  readonly id: LaneId;
  readonly label: string;
  readonly detail: string;
}

export const LANES: readonly Lane[] = [
  { id: 'mcp', label: 'MCP servers', detail: 'notes, catalog' },
  { id: 'http', label: 'HTTP APIs', detail: 'pay, billing' },
  { id: 'cli', label: 'CLI tools', detail: 'gh' },
  { id: 'skills', label: 'Skills', detail: 'two folders' },
];

export interface Call {
  readonly id: CallId;
  /** Key legend: what the agent is trying to do. */
  readonly label: string;
  /** What decides the outcome, for the table under the panel. */
  readonly why: string;
  readonly tool: string;
  readonly pin: PinId;
  readonly lane: LaneId;
  readonly args: Readonly<Record<string, unknown>>;
}

export const DEFAULT_AMOUNT = 250;
/** Stands in for a pasted GitHub token. Deliberately too short to be one. */
export const FAKE_TOKEN = 'ghp_A1b2C3d4E5f6…';

export const SCRIPT = `const skus = ["P-100", "P-101", "P-102"];
const results = await Promise.all(
  skus.map((sku) => tools.call("catalog__lookup_product", { sku })),
);
return results.map((r) => r.content[0].text);`;

export const CALLS: readonly Call[] = [
  { id: 'send-payment', label: 'Send a payment', why: 'Payments over 100 wait for a person.', tool: 'pay__send', pin: 'pay', lane: 'http', args: { amount: DEFAULT_AMOUNT } },
  { id: 'read-repo', label: 'Read a repo', why: 'gh repo view is allowed. The gateway adds a short-lived token.', tool: 'gh__run', pin: 'gh', lane: 'cli', args: { args: ['repo', 'view', 'kamilrybacki/splicedock'] } },
  { id: 'list-secrets', label: 'List repo secrets', why: 'gh secret is on the deny list.', tool: 'gh__run', pin: 'gh', lane: 'cli', args: { args: ['secret', 'list', '-R', 'kamilrybacki/splicedock'] } },
  { id: 'fetch-bill', label: 'Fetch a bill', why: 'The gateway adds the API key on the way out.', tool: 'billing__summary', pin: 'billing', lane: 'http', args: {} },
  { id: 'leak-token', label: 'Leak a token', why: 'Guard finds a GitHub token in the note.', tool: 'notes__create', pin: 'notes', lane: 'mcp', args: { text: `Deploy with token ${FAKE_TOKEN}` } },
  { id: 'find-skill', label: 'Find a skill', why: 'Each agent gets the skills on its own list.', tool: 'skills__list', pin: 'skills', lane: 'skills', args: {} },
  { id: 'delete-repo', label: 'Delete a repo', why: 'Deleting a repo needs a hardware security key.', tool: 'gh__run', pin: 'gh', lane: 'cli', args: { args: ['repo', 'delete', 'acme/old-site', '--yes'] } },
  { id: 'run-script', label: 'Run a script', why: 'Code Mode is switched on per profile.', tool: 'code_mode__execute', pin: 'code mode', lane: 'mcp', args: { code: SCRIPT } },
];

/** policy_defaults.send.args.rules */
export const PAYMENT_RULE = { name: 'big-payment', path: 'amount', gt: 100, action: 'approval' } as const;

/** policy_defaults.gh.cli */
export const GH_POLICY = {
  allowPaths: [['repo', 'view'], ['pr', 'list'], ['repo', 'delete'], ['secret', 'list']],
  approvalPaths: [['repo', 'delete']],
  /** Built in: `gh repo delete` always asks for a hardware security key. */
  strongPaths: [['repo', 'delete']],
  denySubcommands: ['secret'],
} as const;

export const agentById = (id: string): Agent => AGENTS.find((a) => a.id === id) ?? AGENTS[0]!;
export const callById = (id: string): Call => CALLS.find((c) => c.id === id) ?? CALLS[0]!;
export const laneById = (id: LaneId): Lane => LANES.find((l) => l.id === id)!;
