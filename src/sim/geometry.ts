// Drawings of cords and printed lines, in pixels, as SVG markup.
//
// wide  signal runs left to right. Every size is fixed, so the build's drawing is final.
// tall  signal runs top to bottom. Plates share the width, so the browser redraws at the real width.
//
// Every path runs in the direction of the request, so a wave can follow it by length.

import { AGENTS, LANES } from './model';

export type Layout = 'wide' | 'tall';
export type Side = 'in' | 'out';

export const WIDE = { height: 430, line: 300, col: 152, gap: 44, merge: 66, jack: 27, plug: 20 } as const;
export const TALL = { width: 343, plate: 74, gap: 34, head: 64, tail: 52, line: 30, plug: 17 } as const;

/** Vertical centres in the wide layout. Plates are spaced wider than jacks, so cords converge on the gateway. */
export const PLATE_Y = { in: [31, 123, 215, 307, 399], out: [31, 154, 276, 399] } as const;
const JACK_Y = { in: [118, 172, 226, 280, 334], out: [118, 190, 262, 334] } as const;
/** Horizontal centres of the gateway's jacks in the tall layout. */
const JACK_X = { in: [30, 72, 114, 156, 198], out: [30, 96, 162, 228] } as const;

const ids = { in: AGENTS.map((a) => a.id), out: LANES.map((l) => l.id) } as const;
const n = (value: number) => Math.round(value * 10) / 10;

interface Point {
  readonly x: number;
  readonly y: number;
}

/** Both ends of each cord, source of the request first. */
function ends(layout: Layout, side: Side, width: number): [Point, Point][] {
  return ids[side].map((_, i) => {
    if (layout === 'wide') {
      const { col, gap, merge, jack, plug } = WIDE;
      const plateY = PLATE_Y[side][i]!;
      const jackY = JACK_Y[side][i]!;
      return side === 'in'
        ? [{ x: col - plug, y: plateY }, { x: col + gap + jack, y: jackY }]
        : [{ x: merge - jack, y: jackY }, { x: merge + gap + plug, y: plateY }];
    }
    const { plate, gap, tail, plug } = TALL;
    const plateX = n(((i + 0.5) * width) / ids[side].length);
    const jackX = JACK_X[side][i]!;
    return side === 'in'
      ? [{ x: plateX, y: plate - plug }, { x: jackX, y: plate + gap + 22 }]
      : [{ x: jackX, y: 34 }, { x: plateX, y: tail + gap + plug }];
  });
}

/** Plugs face the viewer, so a cord leaves them downwards and hangs. */
function cord(layout: Layout, a: Point, b: Point, i: number): string {
  if (layout === 'tall') return `M${a.x} ${a.y}C${n(a.x + 3)} ${a.y + 48} ${n(b.x + 7)} ${b.y - 44} ${b.x} ${b.y}`;
  const dx = b.x - a.x;
  const low = Math.max(a.y, b.y);
  const sag = (26 + Math.abs(dx) * 0.17) * (1 + ((i * 7) % 5) * 0.06);
  const c1 = `${n(a.x + dx * 0.12)} ${n(a.y + (low - a.y) * 0.5 + sag * 1.5)}`;
  const c2 = `${n(b.x - dx * 0.2)} ${n(b.y + (low - b.y) * 0.4 + sag * 1.45)}`;
  return `M${a.x} ${a.y}C${c1} ${c2} ${b.x} ${b.y}`;
}

/** Printed line between a jack and the signal line. Corners are cut at 45°, as in the logo. */
function printed(layout: Layout, side: Side, i: number): string {
  if (layout === 'tall') {
    const { head, line } = TALL;
    const x = JACK_X[side][i]!;
    if (x === line) return side === 'in' ? `M${line} 22V${head}` : `M${line} 0V34`;
    return side === 'in' ? `M${x} 22V38L${x - 9} 47H${line + 9}L${line} 56V${head}` : `M${line} 0V6L${line + 9} 15H${x - 9}L${x} 24V34`;
  }
  const { line, merge, jack } = WIDE;
  const y = JACK_Y[side][i]!;
  const drop = line - y;
  const dir = Math.sign(drop);
  const size = Math.abs(drop);
  if (side === 'in') {
    const bus = merge - 12;
    return size <= 24 ? `M${jack} ${y}H${merge - size - 2}L${merge - 2} ${line}H${merge}` : `M${jack} ${y}H${bus - 9}L${bus} ${y + dir * 9}V${line - dir * 12}L${merge} ${line}`;
  }
  const end = merge - jack;
  return size <= 24 ? `M0 ${line}H2L${2 + size} ${y}H${end}` : `M0 ${line}L12 ${line - dir * 12}V${y + dir * 9}L21 ${y}H${end}`;
}

export function size(layout: Layout, part: 'cord' | 'merge', side: Side, width = 0): { width: number; height: number } {
  if (layout === 'wide') return { width: part === 'merge' ? WIDE.merge : WIDE.col + WIDE.gap + WIDE.merge, height: WIDE.height };
  const edge = side === 'in' ? TALL.head : TALL.tail;
  return { width, height: part === 'merge' ? edge : TALL.plate + TALL.gap + edge };
}

/** The line that lights up and the pulse at its front, once per direction. */
const waves = (part: string, id: string, d: string) =>
  (['out', 'back'] as const)
    .flatMap((w) => ['wave', 'pulse'].map((kind) => `<path class="${kind} ${w}" data-part="${part}" data-wave="${w}" data-for="${id}" pathLength="1" d="${d}"/>`))
    .join('');

// Neutral rubber, slightly different per cord so they stay apart where they cross.
const TONES = ['#767676', '#606060', '#828282', '#565656', '#6b6b6b'];

const plug = ({ x, y }: Point) =>
  `<circle class="skirt" cx="${x}" cy="${y}" r="10.5"/><circle class="cap" cx="${x}" cy="${y}" r="7"/><path class="glint" d="M${n(x - 3.8)} ${y - 1.5}a4.5 4.5 0 0 1 4-3"/>`;

export function cordMarkup(layout: Layout, side: Side, width: number): string {
  return ends(layout, side, width)
    .map(([a, b], i) => {
      const d = cord(layout, a, b, i);
      const id = ids[side][i]!;
      const lines = `<path class="shade" d="${d}" transform="translate(${layout === 'wide' ? '4 9' : '5 6'})"/><path class="skin" d="${d}"/><path class="shine" d="${d}" transform="translate(-1.5 -1.7)"/>`;
      return `<g class="cord" data-line="${side}" data-for="${id}" style="--tone:${TONES[i]}">${lines}${waves(`cord-${side}`, id, d)}${plug(a)}${plug(b)}</g>`;
    })
    .join('');
}

export function mergeMarkup(layout: Layout, side: Side): string {
  const all = ids[side].map((id, i) => ({ id, d: printed(layout, side, i) }));
  const jacks = ids[side].map((_, i) => {
    const [cx, cy] =
      layout === 'wide' ? [side === 'in' ? WIDE.jack : WIDE.merge - WIDE.jack, JACK_Y[side][i]!] : [JACK_X[side][i]!, side === 'in' ? 22 : 34];
    return `<circle class="nut" cx="${cx}" cy="${cy}" r="12"/>`;
  });
  return all.map(({ d }) => `<path class="ink" d="${d}"/>`).join('') + all.map(({ id, d }) => waves(`merge-${side}`, id, d)).join('') + jacks.join('');
}
