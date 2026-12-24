import { describe, expect, it } from 'vitest';
import { AGENTS, CALLS } from '../../src/sim/model';
import { route } from '../../src/sim/gateway';
import { PARTS, progress, schedule } from '../../src/sim/schedule';

const all = AGENTS.flatMap((agent) => CALLS.map((call) => ({ name: `${agent.id} ${call.id}`, trace: route(agent, call) })));

describe('signal timetable', () => {
  for (const { name, trace } of all) {
    it(`${name}: one signal, one place at a time`, () => {
      const { moves, cues, duration } = schedule(trace);
      for (let i = 1; i < moves.length; i++) expect(moves[i]!.t0).toBeGreaterThanOrEqual(moves[i - 1]!.t1 - 1e-6);
      for (let i = 1; i < cues.length; i++) expect(cues[i]!.t).toBeGreaterThanOrEqual(cues[i - 1]!.t);
      expect(cues.at(-1)!.type).toBe('answer');
      expect(duration).toBeLessThan(5000);

      const out = moves.filter((m) => m.wave === 'out').map((m) => m.part);
      const back = moves.filter((m) => m.wave === 'back').map((m) => m.part);
      expect(back).toEqual([...out].reverse());
      expect(out).toEqual(PARTS.slice(0, out.length));

      if (trace.outcome === 'done') {
        expect(out.at(-1)).toBe('cord-out');
        expect(cues.some((c) => c.type === 'arrive')).toBe(true);
      } else {
        // The signal ends on the lead of the stage that ended the call: nothing beyond its contact lights up.
        expect(out.at(-1)).toBe(`lead-${trace.stages.at(-1)!.stage}`);
        expect(cues.some((c) => c.type === 'arrive')).toBe(false);
      }
    });
  }

  it('clamps progress', () => {
    const move = { part: 'cord-in', wave: 'out', t0: 100, t1: 200 } as const;
    expect([0, 100, 150, 200, 900].map((t) => progress(move, t))).toEqual([0, 0, 0.5, 1, 1]);
  });

  it('repeats an approved call faster', () => {
    const trace = route(AGENTS[0]!, CALLS[0]!, { decision: 'approved' });
    expect(schedule(trace, { repeat: true }).duration).toBeLessThan(schedule(trace).duration);
  });
});
