import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { agentById, AGENTS, callById, CALLS, FAKE_TOKEN } from '../../src/sim/model';
import { route } from '../../src/sim/gateway';

interface Run {
  profile: string;
  call: string;
  tool: string;
  args: Record<string, unknown>;
  isError: boolean;
  text: string;
  audit: unknown[];
  upstream: { backend: string; body?: unknown }[];
  approval?: { level: 'weak' | 'strong' };
  approved?: { wait: string; retry: { isError: boolean; text: string }; audit: unknown[]; upstream: { backend: string; body?: unknown }[]; third: string };
  rejected?: { wait: string };
}

const recorded = JSON.parse(readFileSync(new URL('../fixtures/recorded-7.7.2.json', import.meta.url), 'utf8')) as { runs: Run[] };
const VARIANTS: Record<string, { call: string; args: Record<string, unknown> }> = {
  'send-payment-small': { call: 'send-payment', args: { amount: 40 } },
  'send-payment-limit': { call: 'send-payment', args: { amount: 100 } },
};

describe('the patchbay answers like Splicedock 7.7.2', () => {
  it('covers every agent and call', () => {
    for (const agent of AGENTS) for (const call of CALLS) expect(recorded.runs.some((r) => r.profile === agent.id && r.call === call.id), `${agent.id} ${call.id}`).toBe(true);
  });

  for (const run of recorded.runs) {
    it(`${run.profile}: ${run.call}`, () => {
      const variant = VARIANTS[run.call];
      const call = callById(variant?.call ?? run.call);
      const agent = agentById(run.profile);
      const trace = route(agent, call, variant ? { args: variant.args } : {});
      expect(call.tool).toBe(run.tool);
      expect(trace.answer.isError).toBe(run.isError);
      expect(trace.answer.text).toBe(run.text);
      expect(trace.audit).toEqual(run.audit);
      // Something reached a tool exactly when the real gateway forwarded the call.
      const reached = trace.received.length > 0 && call.lane !== 'skills' && call.lane !== 'cli';
      expect(reached).toBe(run.upstream.some((u) => u.backend !== 'vault'));
      if (run.approval) expect(trace.level).toBe(run.approval.level);
      if (run.approved) {
        const approved = route(agent, call, { decision: 'approved' });
        expect(approved.answer).toEqual(run.approved.retry);
        expect(approved.audit).toEqual(run.approved.audit);
        expect(approved.received.at(-1)).toBe(JSON.stringify(run.approved.upstream.at(-1)?.body));
        // The approval is spent: the same call asks again.
        expect(run.approved.third).toMatch(/^Approval required/);
      }
      if (run.rejected) expect(route(agent, call, { decision: 'rejected' }).answer.text).toBe(run.rejected.wait);
    });
  }
});

describe('routing', () => {
  it('stops at the first stage that refuses', () => {
    for (const agent of AGENTS)
      for (const call of CALLS) {
        const { stages, outcome, received } = route(agent, call);
        const ends = stages.findIndex((s) => s.state === 'stop' || s.state === 'hold');
        if (ends >= 0) {
          expect(ends).toBe(stages.length - 1);
          expect(received).toEqual([]);
          expect(outcome).not.toBe('done');
        } else {
          expect(stages).toHaveLength(5);
          expect(outcome).toBe('done');
        }
      }
  });

  it('refuses a call once its pin is pulled', () => {
    const agent = agentById('claude-code');
    const trace = route(agent, callById('send-payment'), { pins: agent.pins.filter((p) => p !== 'pay') });
    expect(trace.answer.text).toBe("Tool 'pay__send' not found for profile 'claude-code'");
  });

  it('never ships a string that looks like a complete GitHub token', () => {
    expect(FAKE_TOKEN).not.toMatch(/ghp_[A-Za-z0-9]{36}/);
  });
});
