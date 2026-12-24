// Turns a trace into a timetable. One clock drives everything: the player only asks "where is the
// signal at time t", so cords, contacts, lamps and texts cannot drift apart.

import { STAGES, type StageId } from './model';
import type { StageResult, Trace } from './gateway';

/** Pieces of the signal path, in the order a request travels them. */
export type PartId = 'cord-in' | 'merge-in' | `lead-${StageId}` | `tail-${StageId}` | 'merge-out' | 'cord-out';
/** out: the request on its way to the tool. back: the answer on its way to the agent. */
export type Wave = 'out' | 'back';

export interface Move {
  readonly part: PartId;
  readonly wave: Wave;
  readonly t0: number;
  readonly t1: number;
}

export type Cue =
  | { readonly t: number; readonly type: 'send' }
  | { readonly t: number; readonly type: 'enter'; readonly stage: StageId }
  | { readonly t: number; readonly type: 'leave'; readonly result: StageResult }
  | { readonly t: number; readonly type: 'arrive' }
  | { readonly t: number; readonly type: 'turn' }
  | { readonly t: number; readonly type: 'answer' };

export interface Schedule {
  readonly moves: readonly Move[];
  readonly cues: readonly Cue[];
  readonly duration: number;
}

const FULL = { cord: 380, merge: 130, lead: 120, tail: 90, pass: 260, skip: 70, end: 200, tool: 480, back: 820 } as const;
/** The second attempt after an approval repeats a path the visitor has already seen. */
const REPEAT = 0.55;

export function schedule(trace: Trace, options: { repeat?: boolean } = {}): Schedule {
  const k = options.repeat ? REPEAT : 1;
  const moves: Move[] = [];
  const cues: Cue[] = [];
  let t = 0;
  const travel = (part: PartId, ms: number) => {
    moves.push({ part, wave: 'out', t0: t, t1: t + ms });
    t += ms;
  };

  cues.push({ t, type: 'send' });
  travel('cord-in', FULL.cord * k);
  travel('merge-in', FULL.merge * k);

  let ended = false;
  for (const result of trace.stages) {
    travel(`lead-${result.stage}`, FULL.lead * k);
    cues.push({ t, type: 'enter', stage: result.stage });
    const passes = result.state === 'pass' || result.state === 'skip';
    t += (passes ? FULL[result.state as 'pass' | 'skip'] : FULL.end) * k;
    cues.push({ t, type: 'leave', result });
    if (!passes) {
      ended = true;
      break;
    }
    travel(`tail-${result.stage}`, FULL.tail * k);
  }

  if (!ended) {
    travel('merge-out', FULL.merge * k);
    travel('cord-out', FULL.cord * k);
    cues.push({ t, type: 'arrive' });
    t += FULL.tool * k;
  }
  cues.push({ t, type: 'turn' });

  // The answer runs back over exactly the parts the request covered, at one speed.
  const covered = moves.map((m) => ({ part: m.part, length: m.t1 - m.t0 })).reverse();
  const total = covered.reduce((sum, c) => sum + c.length, 0);
  const speed = (FULL.back * Math.min(1, total / 1500)) / total;
  for (const { part, length } of covered) {
    moves.push({ part, wave: 'back', t0: t, t1: t + length * speed });
    t += length * speed;
  }
  cues.push({ t, type: 'answer' });
  return { moves, cues, duration: t };
}

/** Every part of the path, for resetting the panel. */
export const PARTS: readonly PartId[] = [
  'cord-in',
  'merge-in',
  ...STAGES.flatMap((s) => [`lead-${s}`, `tail-${s}`] as PartId[]),
  'merge-out',
  'cord-out',
];

export const progress = (move: Move, t: number): number => Math.min(1, Math.max(0, (t - move.t0) / (move.t1 - move.t0)));
