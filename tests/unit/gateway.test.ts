import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { VERSION } from '../../src/data/site';
import { agentById, AGENTS, callById, CALLS, FAKE_TOKEN, type Agent } from '../../src/sim/model';
import { route } from '../../src/sim/gateway';
import { summary } from '../../src/sim/wording';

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
  rejected?: { wait: string; audit: unknown[] };
}

const recorded = JSON.parse(readFileSync(new URL(`../fixtures/recorded-${VERSION}.json`, import.meta.url), 'utf8')) as { runs: Run[] };
const VARIANTS: Record<string, { call: string; args: Record<string, unknown> }> = {
  'send-payment-small': { call: 'send-payment', args: { amount: 40 } },
  'send-payment-limit': { call: 'send-payment', args: { amount: 100 } },
};

// The lab also has a profile that is Claude Code's with two pins pulled.
const PULLED: Agent = { ...agentById('claude-code'), id: 'pins-pulled' as Agent['id'], pins: ['gh', 'pay', 'billing', 'notes', 'code mode'] };

describe(`the patchbay answers like Splicedock ${VERSION}`, () => {
  it('covers every agent and call, and every decision', () => {
    for (const agent of AGENTS)
      for (const call of CALLS) {
        const run = recorded.runs.find((r) => r.profile === agent.id && r.call === call.id);
        expect(run, `${agent.id} ${call.id}`).toBeDefined();
        const held = route(agent, call).outcome === 'held';
        expect([Boolean(run!.approved), Boolean(run!.rejected)], `${agent.id} ${call.id}`).toEqual([held, held]);
      }
  });

  for (const run of recorded.runs) {
    it(`${run.profile}: ${run.call}`, () => {
      const variant = VARIANTS[run.call];
      const call = callById(variant?.call ?? run.call);
      const agent = run.profile === PULLED.id ? PULLED : agentById(run.profile);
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
        if (run.approved.upstream.length > 0) expect(approved.received.at(-1)).toBe(JSON.stringify(run.approved.upstream.at(-1)?.body));
        // The approval is spent: the same call asks again.
        expect(run.approved.third).toMatch(/^Approval required/);
      }
      if (run.rejected) {
        const rejected = route(agent, call, { decision: 'rejected' });
        expect(rejected.answer.text).toBe(run.rejected.wait);
        expect(rejected.audit).toEqual(run.rejected.audit);
      }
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

  it('says why a script without its tool came back empty-handed', () => {
    const [agent, call] = [agentById('claude-code'), callById('run-script')];
    const say = (pins: Agent['pins']) => summary(agent, call, route(agent, call, { pins }), call.args);
    expect(say(agent.pins.filter((p) => p !== 'catalog'))).toBe('Stopped. The script ran, but catalog is off for this agent.');
    expect(say(agent.pins.filter((p) => p !== 'code mode'))).toBe('Stopped. For Claude Code, Code Mode is off.');
  });

  it('never ships a string that looks like a complete GitHub token', () => {
    expect(FAKE_TOKEN).not.toMatch(/ghp_[A-Za-z0-9]{36}/);
  });
});
