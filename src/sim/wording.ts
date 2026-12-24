// Everything the panel says in words. The gateway's own strings come from gateway.ts; these are ours.

import { SKILLS, type Agent, type Call } from './model';
import type { Trace } from './gateway';

/** One sentence for the display on the gateway, also announced to screen readers. */
export function summary(agent: Agent, call: Call, trace: Trace, args: Readonly<Record<string, unknown>>): string {
  const last = trace.stages.at(-1)!;
  if (trace.outcome === 'stopped') {
    if (last.stage === 'profile') {
      if (!trace.answer.isError) return 'Stopped. The script ran, but catalog is off for this agent.';
      return `Stopped. For ${agent.id === 'support-bot' ? 'this agent' : agent.label}, ${call.pin === 'code mode' ? 'Code Mode is off' : 'that tool does not exist'}.`;
    }
    if (last.stage === 'policy') return 'Stopped. A deny rule matched, so gh never started.';
    return 'Stopped. The note contains a GitHub token.';
  }
  if (trace.outcome === 'held') {
    return trace.level === 'strong' ? 'Held. Deleting a repo needs someone at a security key.' : `Held. A payment of ${String(args.amount)} needs your approval.`;
  }
  if (trace.outcome === 'rejected') return 'Rejected. The call never ran.';
  switch (call.id) {
    case 'send-payment':
      return trace.audit.length > 1 ? 'Approved. The agent repeated the call and it ran once.' : `Done. ${String(args.amount)} is within the limit, so nobody was asked.`;
    case 'delete-repo':
      return 'Approved with a security key. The call ran once.';
    case 'read-repo':
      return 'Done. gh ran with a short-lived token the agent never saw.';
    case 'fetch-bill':
      return 'Done. The gateway added the API key on the way out.';
    case 'find-skill':
      return agent.skills.length === 1 ? 'Done. This agent may use one skill.' : `Done. This agent may use ${agent.skills.length} skills.`;
    case 'run-script':
      return 'Done. Three calls inside, one short answer back.';
    default:
      return 'Done.';
  }
}

export interface Line {
  readonly from: 'agent' | 'gateway';
  readonly text: string;
}

const ID = '7c1f9e02-…';

/** What the agent says: the tool call as it leaves the client. */
export function request(call: Call, args: Readonly<Record<string, unknown>>): string {
  if (call.id === 'run-script') return `${call.tool}\n${String(args.code)}`;
  const body = JSON.stringify(args).replaceAll('","', '", "').replaceAll('":', '": ');
  return `${call.tool} ${body}`;
}

/** What the agent hears back. Long answers are shortened, never reworded. */
export function response(call: Call, agent: Agent, trace: Trace): string {
  const { text } = trace.answer;
  if (trace.outcome === 'held') {
    return `Approval required: {"approval_id":"${ID}", …}. Retry the SAME ${call.lane === 'cli' ? 'argv' : 'arguments'} within 600s after approval`;
  }
  if (call.id === 'find-skill' && !trace.answer.isError) {
    return agent.skills.map((name) => `${name}\n  ${SKILLS[name]}`).join('\n');
  }
  if (call.id === 'run-script' && !trace.answer.isError) return JSON.stringify(JSON.parse(text).result).replaceAll('","', '",\n "');
  if (call.id === 'read-repo' && !trace.answer.isError) return text.trim().replaceAll('\t', ' ');
  return text.trim();
}

export function transcript(agent: Agent, call: Call, args: Readonly<Record<string, unknown>>, trace: Trace, held?: Trace): Line[] {
  const ask: Line = { from: 'agent', text: request(call, args) };
  const wait: Line = { from: 'agent', text: `approvals__wait {"id": "${ID}", "timeout_s": 120}` };
  if (trace.outcome === 'held') return [ask, { from: 'gateway', text: response(call, agent, trace) }, wait];
  if (held) {
    const first: Line[] = [ask, { from: 'gateway', text: response(call, agent, held) }, wait];
    if (trace.outcome === 'rejected') return [...first, { from: 'gateway', text: trace.answer.text }];
    return [...first, { from: 'gateway', text: '{"status":"approved"}' }, ask, { from: 'gateway', text: response(call, agent, trace) }];
  }
  return [ask, { from: 'gateway', text: response(call, agent, trace) }];
}

/** What the tool on the far side sees. */
export function received(call: Call, trace: Trace): string {
  if (trace.received.length === 0) return trace.outcome === 'held' ? 'Nothing yet. The call has not run.' : 'Nothing. The call never left the gateway.';
  if (call.id === 'find-skill') return trace.received.join('\n');
  return trace.received.join('\n');
}
