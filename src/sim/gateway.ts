// Decides what the gateway does with one call. Pure functions, no DOM: tests/unit/gateway.test.ts
// compares every agent and call pair with the answers a real Splicedock 8.0.0 gave.

import { GH_POLICY, PAYMENT_RULE, SKILLS, type Agent, type Call, type PinId, type StageId } from './model';

export type StageState =
  | 'pass' // the stage looked at the call and let it through
  | 'skip' // the stage has nothing to do for this call
  | 'hold' // the call waits for a person
  | 'stop'; // the call ends here

export interface StageResult {
  readonly stage: StageId;
  readonly state: StageState;
  readonly note: string;
}

export interface AuditEntry {
  readonly tool: string;
  readonly decision: 'allow' | 'deny' | 'approval';
  readonly rule?: string;
  readonly argv_len: number;
}

export interface Answer {
  readonly isError: boolean;
  readonly text: string;
}

export type Decision = 'approved' | 'rejected';
export type Outcome = 'done' | 'held' | 'stopped' | 'rejected';

export interface Trace {
  readonly outcome: Outcome;
  /** Stages in order, up to and including the one where the call ended. */
  readonly stages: readonly StageResult[];
  readonly answer: Answer;
  readonly audit: readonly AuditEntry[];
  /** What reached the tool, line by line. Empty when nothing did. */
  readonly received: readonly string[];
  /** Set when the call waits: strong means a hardware security key. */
  readonly level?: 'weak' | 'strong';
}

export interface Options {
  /** Pins the visitor pulled or added; defaults to the agent's own profile. */
  readonly pins?: readonly PinId[];
  readonly args?: Readonly<Record<string, unknown>>;
  readonly decision?: Decision;
}

const MASK = '••••••••';
const startsWith = (argv: readonly string[], path: readonly string[]) => path.every((word, i) => argv[i] === word);

const approvalText = (canonical: readonly string[], level: 'weak' | 'strong', noun: 'arguments' | 'argv'): string =>
  `Approval required: {"approval_id":"<uuid>","op_hash":"<hash>","canonical_argv":${JSON.stringify(canonical)},` +
  `"cwd":"${noun === 'arguments' ? 'args:v1' : '<cwd>'}","level":"${level}","expires_at":0,"retry_hint":"${
    noun === 'arguments'
      ? 'Retry the SAME arguments with the same profile token after operator approval; any change to the arguments needs a new approval'
      : 'Retry the SAME argv and cwd with the same profile token after operator approval; an approved request stays executable until its own expires_at'
  }"}. Retry the SAME ${noun} within 600s after approval (approval id: <uuid>).`;

interface Verdict {
  readonly action: 'allow' | 'deny' | 'approval';
  readonly note: string;
  readonly auditRule?: string;
  readonly level?: 'weak' | 'strong';
  readonly canonical?: readonly string[];
  readonly noun?: 'arguments' | 'argv';
}

function argumentPolicy(args: Readonly<Record<string, unknown>>): Verdict {
  const amount = Number(args[PAYMENT_RULE.path]);
  if (amount > PAYMENT_RULE.gt) {
    return {
      action: 'approval',
      note: `${amount} is over the limit of ${PAYMENT_RULE.gt}`,
      auditRule: `args_policy.${PAYMENT_RULE.name}`,
      level: 'weak',
      canonical: [JSON.stringify(args)],
      noun: 'arguments',
    };
  }
  return { action: 'allow', note: `${amount} is within the limit of ${PAYMENT_RULE.gt}` };
}

function commandPolicy(argv: readonly string[]): Verdict {
  const verb = argv.slice(0, 2).join(' ');
  // Deny wins over approval, approval wins over allow.
  if (GH_POLICY.denySubcommands.some((sub) => sub === argv[0])) {
    return { action: 'deny', note: `gh ${argv[0]} is on the deny list`, auditRule: 'deny_subcommands' };
  }
  if (GH_POLICY.approvalPaths.some((path) => startsWith(argv, path))) {
    const strong = GH_POLICY.strongPaths.some((path) => startsWith(argv, path));
    return {
      action: 'approval',
      note: `gh ${verb} needs a person`,
      auditRule: 'approval_subcommand_paths',
      level: strong ? 'strong' : 'weak',
      canonical: argv,
      noun: 'argv',
    };
  }
  return { action: 'allow', note: `gh ${verb} is allowed` };
}

/** The subset of the outbound secret scan the patchbay needs: GitHub personal access tokens. */
const leaksGithubToken = (args: Readonly<Record<string, unknown>>) =>
  Object.values(args).some((value) => typeof value === 'string' && /\bghp_[A-Za-z0-9]+/.test(value));

const GROUP_NAMES: Partial<Record<PinId, string>> = { 'code mode': 'Code Mode', skills: 'Skills' };

export function route(agent: Agent, call: Call, options: Options = {}): Trace {
  const pins = options.pins ?? agent.pins;
  const args = options.args ?? call.args;
  const stages: StageResult[] = [];
  const add = (stage: StageId, state: StageState, note: string) => stages.push({ stage, state, note });

  // 1. The bearer token names a profile. A tool outside the profile does not exist for this agent.
  if (!pins.includes(call.pin)) {
    add('profile', 'stop', `${GROUP_NAMES[call.pin] ?? call.pin} is off for this agent`);
    const text =
      call.pin === 'code mode' ? 'Code Mode is disabled for this profile' : `Tool '${call.tool}' not found for profile '${agent.id}'`;
    return { outcome: 'stopped', stages, answer: { isError: true, text }, audit: [], received: [] };
  }

  // Skills are answered by the gateway itself.
  if (call.id === 'find-skill') {
    const count = agent.skills.length;
    add('profile', 'pass', count === 1 ? 'One skill on the list' : `${count} skills on the list`);
    add('policy', 'skip', 'Built in, no rules apply');
    add('approval', 'skip', 'Not needed');
    add('guard', 'skip', 'Scanned before it was offered');
    add('credentials', 'skip', 'None needed');
    const skills = agent.skills.map((name) => ({ name, description: SKILLS[name], uri: `skill://${name}/SKILL.md` }));
    return {
      outcome: 'done',
      stages,
      answer: { isError: false, text: JSON.stringify({ skills }) },
      audit: [],
      received: skills.map((s) => s.uri),
    };
  }

  if (call.id === 'run-script') {
    const skus = ['P-100', 'P-101', 'P-102'];
    const names = ['Desk lamp', 'Monitor arm', 'Cable tray'];
    const answer = (result: readonly string[], status: 'ok' | 'error'): Answer => ({
      isError: false,
      text: JSON.stringify({ result, calls: skus.map(() => ({ name: 'catalog__lookup_product', status, duration_ms: 0 })) }),
    });
    if (!pins.includes('catalog')) {
      // The script itself runs. Each call inside it is refused, and it returns those refusals.
      add('profile', 'stop', 'catalog is off for this agent');
      return {
        outcome: 'stopped',
        stages,
        answer: answer(skus.map(() => `Tool 'catalog__lookup_product' not found for profile '${agent.id}'`), 'error'),
        audit: [],
        received: [],
      };
    }
    add('profile', 'pass', 'Code Mode is on');
    add('policy', 'pass', 'Three calls, each checked');
    add('approval', 'skip', 'Not needed');
    add('guard', 'pass', 'Three calls scanned, clean');
    add('credentials', 'skip', 'None needed');
    return {
      outcome: 'done',
      stages,
      answer: answer(skus.map((sku, i) => `${sku}: ${names[i]}`), 'ok'),
      audit: skus.map(() => ({ tool: 'catalog', decision: 'allow', rule: 'lookup_product', argv_len: 1 })),
      received: skus.map((sku) => `lookup_product ${JSON.stringify({ sku })}`),
    };
  }

  add('profile', 'pass', `${call.pin} is on the list`);

  // 2. Rules look at the arguments, not only at the tool name.
  const argv = Array.isArray(args.args) ? (args.args as string[]) : [];
  const verdict: Verdict =
    call.lane === 'cli' ? commandPolicy(argv) : call.id === 'send-payment' ? argumentPolicy(args) : { action: 'allow', note: 'No rule for this tool' };
  const auditTool = { 'send-payment': 'send', 'fetch-bill': 'summary', 'leak-token': 'notes' }[call.id as string] ?? 'gh';
  const argvLen = call.lane === 'cli' ? argv.length : Object.keys(args).length;

  if (verdict.action === 'deny') {
    add('policy', 'stop', verdict.note);
    return {
      outcome: 'stopped',
      stages,
      answer: { isError: true, text: `Denied by policy.${verdict.auditRule}` },
      audit: [{ tool: auditTool, decision: 'deny', rule: verdict.auditRule!, argv_len: argvLen }],
      received: [],
    };
  }

  // 3. A held call has not run. The agent gets an id, and repeats the same call once a person approved it.
  if (verdict.action === 'approval') {
    add('policy', 'pass', verdict.note);
    const held: AuditEntry = { tool: auditTool, decision: 'approval', rule: verdict.auditRule!, argv_len: argvLen };
    if (options.decision !== 'approved') {
      const rejected = options.decision === 'rejected';
      add('approval', rejected ? 'stop' : 'hold', rejected ? 'You rejected it' : verdict.level === 'strong' ? 'Waiting for a security key' : 'Waiting for you');
      return {
        outcome: rejected ? 'rejected' : 'held',
        stages,
        answer: rejected
          ? { isError: false, text: '{"status":"rejected"}' }
          : { isError: true, text: approvalText(verdict.canonical!, verdict.level!, verdict.noun!) },
        audit: rejected ? [] : [held],
        received: [],
        level: verdict.level!,
      };
    }
    add('approval', 'pass', 'Approved, for this call only');
  } else {
    add('policy', call.id === 'send-payment' || call.lane === 'cli' ? 'pass' : 'skip', verdict.note);
    add('approval', 'skip', 'Not needed');
  }

  // 4. MCP Guard inspects traffic to MCP servers only.
  if (call.lane === 'mcp') {
    if (leaksGithubToken(args)) {
      add('guard', 'stop', 'Found a GitHub token');
      return {
        outcome: 'stopped',
        stages,
        answer: { isError: true, text: 'Call blocked by MCP Guard: outbound-secret (github-token)' },
        audit: [{ tool: auditTool, decision: 'deny', rule: 'mcp_guard.github-token', argv_len: argvLen }],
        received: [],
      };
    }
    add('guard', 'pass', 'No secrets found');
  } else {
    add('guard', 'skip', 'Only checks MCP servers');
  }

  // 5. The credential joins the call on its way out. The agent is never given it.
  if (call.lane === 'cli') {
    add('credentials', 'pass', 'GH_TOKEN, minted for this profile');
    const text =
      argv[1] === 'delete'
        ? 'Deleted repository acme/old-site\n'
        : 'name:\tkamilrybacki/splicedock\ndescription:\tMCP gateway: aggregates MCP servers, HTTP APIs and CLI tools behind one endpoint with per-profile credentials and approvals\n';
    return {
      outcome: 'done',
      stages,
      answer: { isError: false, text },
      audit: [{ tool: auditTool, decision: 'allow', argv_len: argvLen }],
      received: [`gh ${argv.join(' ')}`, `GH_TOKEN=${MASK}`],
    };
  }
  if (call.id === 'send-payment') {
    // Argument rules log the approval as well as the call. Rules for commands log only the call.
    const approvedAudit: AuditEntry[] = verdict.action === 'approval' ? [{ tool: auditTool, decision: 'allow', rule: verdict.auditRule!, argv_len: argvLen }] : [];
    add('credentials', 'pass', 'Bearer key, read from Vault');
    return {
      outcome: 'done',
      stages,
      answer: { isError: false, text: '{"status":"sent"}' },
      audit: [...approvedAudit, { tool: auditTool, decision: 'allow', argv_len: argvLen }],
      received: ['POST /send', `Authorization: Bearer ${MASK}`, JSON.stringify(args)],
    };
  }
  add('credentials', 'pass', 'X-Api-Key, read from Vault');
  return {
    outcome: 'done',
    stages,
    answer: { isError: false, text: '{"month":"2026-12","total":412.5,"currency":"USD"}' },
    audit: [{ tool: auditTool, decision: 'allow', argv_len: argvLen }],
    received: ['GET /v1/billing/summary', `X-Api-Key: ${MASK}`],
  };
}
