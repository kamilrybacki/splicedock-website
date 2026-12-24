// Drives the patchbay. Decisions come from sim/gateway.ts, timing from sim/schedule.ts; this file only
// moves what they say onto the page.

import { agentById, AGENTS, callById, CALLS, type AgentId, type CallId, type PinId, type StageId } from '../sim/model';
import { route, type AuditEntry, type Decision, type Trace } from '../sim/gateway';
import { PARTS, progress, schedule, type Cue, type Schedule } from '../sim/schedule';
import { cordMarkup, size, type Side } from '../sim/geometry';
import { received, summary, transcript, type Line } from '../sim/wording';

const MAX_ROWS = 5;

function mount(rig: HTMLElement): void {
  const one = <T extends Element = HTMLElement>(selector: string) => rig.querySelector<T & HTMLElement>(selector)!;
  const all = <T extends Element = HTMLElement>(selector: string) => [...rig.querySelectorAll<T & HTMLElement>(selector)];

  const bay = one('.bay');
  const status = one('[data-status]');
  const transcriptList = one('[data-transcript]');
  const receivedBox = one('[data-received]');
  const auditBody = one<HTMLTableSectionElement>('[data-audit]');
  const amountRow = one('[data-amount]');
  const amountInput = one<HTMLInputElement>('[data-amount] input');
  const amountValue = one('[data-amount-value]');
  const decideBar = one('[data-decide-bar]');
  const announcer = rig.closest('section')!.querySelector<HTMLElement>('[data-announce]')!;
  const modules = new Map(all('.module').map((m) => [m.dataset.stage as StageId, m]));
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  let agentId: AgentId = 'claude-code';
  let callId: CallId = 'send-payment';
  let amount = Number(amountInput.value);
  const pins = new Map<AgentId, Set<PinId>>(AGENTS.map((a) => [a.id, new Set(a.pins)]));
  let held: Trace | undefined;
  let stop = () => {};

  const agent = () => agentById(agentId);
  const call = () => callById(callId);
  const args = () => (callId === 'send-payment' ? { amount } : call().args);

  // ---- signal ----
  // A value from 0 to 1 per part and direction. Cords and printed lines exist once per jack, so the
  // elements behind a part depend on the selected agent and tool.
  const values = new Map<string, number>();
  const elements = new Map<string, HTMLElement[]>();
  const elementsOf = (part: string, wave: string) => {
    const key = `${part}:${wave}`;
    let found = elements.get(key);
    if (!found) {
      const id = part.endsWith('-in') ? agentId : part.endsWith('-out') ? call().lane : undefined;
      found = all(`[data-part='${part}'][data-wave='${wave}']${id ? `[data-for='${id}']` : ''}`);
      elements.set(key, found);
    }
    return found;
  };
  const setWave = (part: string, wave: string, value: number) => {
    const key = `${part}:${wave}`;
    if (values.get(key) === value) return;
    values.set(key, value);
    for (const el of elementsOf(part, wave)) el.style.setProperty('--p', String(value));
  };
  const clearWaves = (only?: 'out' | 'back') => {
    for (const part of PARTS) for (const wave of only ? [only] : ['out', 'back']) setWave(part, wave, 0);
  };
  const patchCords = () => {
    for (const cord of all('.cord')) {
      const on = cord.dataset.for === (cord.dataset.line === 'in' ? agentId : call().lane);
      cord.toggleAttribute('data-active', on);
      if (on) cord.parentElement!.append(cord);
    }
  };
  const live = (on: boolean) => {
    for (const el of all('.cord[data-line=out], .tool')) el.toggleAttribute('data-live', on && (el.dataset.for ?? el.dataset.lane) === call().lane);
  };

  // The strip's plates share its width, so its cords are drawn again when that changes.
  let drawnWidth = 0;
  const redraw = () => {
    const width = Math.round(bay.clientWidth);
    if (width === drawnWidth || getComputedStyle(one('.cords.tall')).display === 'none') return;
    drawnWidth = width;
    for (const svg of all<SVGSVGElement>('svg.tall')) {
      const part = svg.dataset.draw as 'cord' | 'merge';
      const side = svg.dataset.side as Side;
      svg.setAttribute('viewBox', `0 0 ${width} ${size('tall', part, side, width).height}`);
      if (part === 'cord') svg.innerHTML = cordMarkup('tall', side, width);
    }
    elements.clear();
    patchCords();
    for (const [key, value] of values) {
      const [part, wave] = key.split(':') as [string, string];
      for (const el of elementsOf(part, wave)) el.style.setProperty('--p', String(value));
    }
  };

  // ---- texts ----
  const say = (text: string, announce = false) => {
    status.textContent = text;
    if (announce) announcer.textContent = text;
  };
  const showLines = (lines: readonly Line[]) => {
    transcriptList.replaceChildren(
      ...lines.map((line, i) => {
        const li = document.createElement('li');
        li.dataset.from = line.from;
        li.textContent = line.text;
        if (lines.findLastIndex((l) => l.from === 'gateway') === i) li.dataset.last = '';
        return li;
      }),
    );
    transcriptList.scrollTop = transcriptList.scrollHeight;
  };
  const print = (entries: readonly AuditEntry[]) => {
    const time = new Date().toTimeString().slice(0, 8);
    if (entries.length === 0) {
      const row = auditBody.insertRow(0);
      row.className = 'none fresh';
      row.insertCell().textContent = 'This call leaves no entry.';
      row.cells[0]!.colSpan = 5;
    }
    for (const entry of entries) {
      const row = document.createElement('tr');
      row.className = 'fresh';
      for (const text of [time, entry.tool, entry.decision, entry.rule ?? '', String(entry.argv_len)]) row.insertCell().textContent = text;
      row.cells[2]!.dataset.decision = entry.decision;
      // Rule names are long: let them break after a dot or an underscore.
      row.cells[3]!.replaceChildren(...((entry.rule ?? '').match(/[^._]+[._]?/g) ?? []).flatMap((part) => [part, document.createElement('wbr')]));
      auditBody.prepend(row);
    }
    while (auditBody.children.length > MAX_ROWS) auditBody.lastElementChild!.remove();
  };

  /** On phones the keys are a row that scrolls sideways. This moves only the row, never the page. */
  const showKey = (behavior: ScrollBehavior = 'instant') => {
    const key = one(`input[name='call'][value='${callId}']`).closest<HTMLElement>('.key')!;
    const row = key.parentElement!;
    const [at, box] = [key.getBoundingClientRect(), row.getBoundingClientRect()];
    row.scrollBy({ left: at.left + at.width / 2 - box.left - box.width / 2, behavior });
  };

  const canDecide = (on: boolean, level?: 'weak' | 'strong') => {
    for (const button of all<HTMLButtonElement>('.module [data-decide]')) button.disabled = !on;
    for (const button of all<HTMLButtonElement>("[data-decide='approved']")) button.textContent = level === 'strong' ? 'Touch key' : 'Approve';
    const keysReturn = !on && !decideBar.hidden;
    decideBar.hidden = !on;
    // The row was not displayed, which resets how far it was scrolled.
    if (keysReturn) showKey();
    if (on) one('[data-decide-text]').textContent = callId === 'send-payment' ? `Send a payment of ${amount}?` : 'Delete the repo acme/old-site?';
  };

  const showPins = () => {
    const mine = pins.get(agentId)!;
    for (const pin of all('.pin')) {
      const id = pin.dataset.pin as PinId;
      pin.setAttribute('aria-pressed', String(mine.has(id)));
      pin.toggleAttribute('data-used', id === call().pin);
    }
  };

  const clearStages = () => {
    for (const module of modules.values()) {
      module.dataset.state = 'idle';
      module.querySelector('[data-note]')!.textContent = '';
    }
    for (const rule of all('[data-rule]')) rule.removeAttribute('data-on');
    live(false);
  };

  // ---- clock ----
  const play = (plan: Schedule, onCue: (cue: Cue) => void, done: () => void) => {
    stop();
    let next = 0;
    const render = (t: number) => {
      for (const move of plan.moves) if (move.t0 <= t) setWave(move.part, move.wave, progress(move, t));
      while (next < plan.cues.length && plan.cues[next]!.t <= t) onCue(plan.cues[next++]!);
    };
    if (calm.matches || document.hidden) {
      render(Infinity);
      done();
      return;
    }
    const start = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const t = Math.max(0, now - start);
      render(t);
      if (t >= plan.duration) done();
      else frame = requestAnimationFrame(tick);
    });
    stop = () => cancelAnimationFrame(frame);
  };

  const cues = (trace: Trace, before: Trace | undefined) => (cue: Cue) => {
    if (cue.type === 'enter') {
      modules.get(cue.stage)!.dataset.state = 'think';
    } else if (cue.type === 'leave') {
      const { stage, state, note } = cue.result;
      const module = modules.get(stage)!;
      if (state === 'hold' || state === 'stop') rig.dataset.outcome = trace.outcome;
      module.dataset.state = state;
      module.querySelector('[data-note]')!.textContent = note;
      if (stage === 'policy' && state !== 'skip') {
        const held = trace.stages.some((s) => s.stage === 'approval' && s.state !== 'skip');
        one(`[data-rule='${state === 'stop' ? 'deny' : held ? 'approval' : 'allow'}']`).setAttribute('data-on', '');
      }
    } else if (cue.type === 'arrive') {
      rig.dataset.outcome = trace.outcome;
      live(true);
      receivedBox.textContent = received(call(), trace);
    } else if (cue.type === 'turn') {
      rig.dataset.outcome = trace.outcome;
      // A rejection adds nothing: the entry from when the call was held stays the only one.
      if (trace.outcome !== 'rejected') print(trace.audit);
      if (trace.outcome !== 'done') receivedBox.textContent = received(call(), trace);
    } else if (cue.type === 'answer') {
      showLines(transcript(agent(), call(), args(), trace, before));
      say(summary(agent(), call(), trace, args()), true);
      one(`[data-key-lamp='${callId}']`).dataset.lit = trace.outcome;
      if (trace.outcome === 'held') canDecide(true, trace.level);
    }
  };

  const begin = (text: string) => {
    clearStages();
    clearWaves();
    rig.dataset.outcome = 'sending';
    canDecide(false);
    receivedBox.textContent = '';
    auditBody.querySelector('.none')?.remove();
    say(text);
  };

  const send = () => {
    held = undefined;
    const trace = route(agent(), call(), { pins: [...pins.get(agentId)!], args: args() });
    if (trace.level) rig.dataset.level = trace.level;
    rig.dataset.lane = call().lane;
    begin(`${agent().label === 'Your own agent' ? 'Your agent' : agent().label} calls ${call().tool}`);
    showLines(transcript(agent(), call(), args(), trace).slice(0, 1));
    play(schedule(trace), cues(trace, undefined), () => {
      if (trace.outcome === 'held') held = trace;
    });
  };

  const decide = (decision: Decision) => {
    if (!held) return;
    const before = held;
    held = undefined;
    canDecide(false);
    const trace = route(agent(), call(), { pins: [...pins.get(agentId)!], args: args(), decision });
    if (decision === 'rejected') {
      // The request already ended here; only the news travels back.
      const plan = schedule(trace);
      const turn = plan.cues.find((c) => c.type === 'turn')!.t;
      const back = { moves: plan.moves.filter((m) => m.wave === 'back').map((m) => ({ ...m, t0: m.t0 - turn, t1: m.t1 - turn })), cues: plan.cues.filter((c) => c.t >= turn).map((c) => ({ ...c, t: c.t - turn })), duration: plan.duration - turn };
      const module = modules.get('approval')!;
      module.dataset.state = 'stop';
      module.querySelector('[data-note]')!.textContent = trace.stages.at(-1)!.note;
      rig.dataset.outcome = 'rejected';
      clearWaves('back');
      play(back, cues(trace, before), () => {});
      return;
    }
    begin('Approved. The agent sends the same call again.');
    showLines(transcript(agent(), call(), args(), trace, before).slice(0, -1));
    play(schedule(trace, { repeat: true }), cues(trace, before), () => {});
  };

  // ---- controls ----
  const share = () => `#call=${callId}&agent=${agentId}`;
  const select = (nextCall: CallId, nextAgent: AgentId) => {
    clearWaves();
    elements.clear();
    callId = nextCall;
    agentId = nextAgent;
    amountRow.hidden = callId !== 'send-payment';
    showPins();
    patchCords();
  };
  rig.addEventListener('change', (event) => {
    const input = event.target as HTMLInputElement;
    if (input.name === 'call') select(input.value as CallId, agentId);
    if (input.name === 'agent') {
      for (const lamp of all('[data-key-lamp]')) delete lamp.dataset.lit;
      select(callId, input.value as AgentId);
    }
    if (input.name === 'call') showKey(calm.matches ? 'instant' : 'smooth');
    send();
    // Last, because Safari throws when the address changes too often, such as with an arrow key held down.
    history.replaceState(null, '', share());
  });
  amountInput.addEventListener('input', () => {
    amount = Number(amountInput.value);
    amountValue.textContent = String(amount);
  });
  rig.addEventListener('click', async (event) => {
    const button = (event.target as Element).closest('button');
    if (!button) return;
    if (button.dataset.decide) decide(button.dataset.decide as Decision);
    else if (button.hasAttribute('data-again')) send();
    else if (button.hasAttribute('data-share')) {
      history.replaceState(null, '', share());
      button.textContent = await navigator.clipboard.writeText(location.href).then(
        () => 'Copied',
        () => 'It is in the address bar',
      );
      setTimeout(() => (button.textContent = 'Copy link'), 1600);
    } else if (button.dataset.pin) {
      const pin = button.dataset.pin as PinId;
      const mine = pins.get(agentId)!;
      if (!mine.delete(pin)) mine.add(pin);
      showPins();
      if (pin === call().pin) send();
    }
  });

  // ---- start ----
  /** Follows a link such as #call=read-repo&agent=codex. */
  const fromLink = (): boolean => {
    const asked = new URLSearchParams(location.hash.slice(1));
    const linked = CALLS.some((c) => c.id === asked.get('call'));
    select(linked ? (asked.get('call') as CallId) : callId, AGENTS.some((a) => a.id === asked.get('agent')) ? (asked.get('agent') as AgentId) : agentId);
    one<HTMLInputElement>(`input[name='call'][value='${callId}']`).checked = true;
    one<HTMLInputElement>(`input[name='agent'][value='${agentId}']`).checked = true;
    if (linked) showKey();
    return linked;
  };
  const linked = fromLink();
  const follow = () => {
    if (!fromLink()) return;
    rig.scrollIntoView({ behavior: calm.matches ? 'instant' : 'smooth' });
    one(`input[name='call'][value='${callId}']`).focus({ preventScroll: true });
    send();
  };
  addEventListener('hashchange', follow);
  // The address already names the selected call, so a link to that same call changes nothing by itself.
  document.addEventListener('click', (event) => {
    const link = (event.target as Element).closest<HTMLAnchorElement>("a[href^='#call=']");
    if (link?.hash === location.hash) follow();
  });
  clearStages();
  auditBody.replaceChildren();
  rig.dataset.outcome = 'sending';
  canDecide(false);
  receivedBox.textContent = '';
  showLines([]);
  say('Ready');
  redraw();
  new ResizeObserver(redraw).observe(bay);
  rig.dataset.ready = '';
  if (linked) rig.scrollIntoView({ behavior: 'instant' });

  const first = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      first.disconnect();
      send();
    },
    { threshold: 0.3 },
  );
  first.observe(bay);
}

for (const rig of document.querySelectorAll<HTMLElement>('[data-rig]')) mount(rig);
