// The stop's quiz as ONE controller on
// the map, answering real mouse clicks wherever they come from: the user's in the story, or the clip's own (map/
// clip-clicks.ts dispatches real mousedown / mouseup / click events on the map's canvas at the "?", at the right answer,
// at "Go to next stop"; the map turns them into its click event, this listens to it). Its time is the story's clock in
// the clip (frame-exact: the pop-in, the answer's light, the hatch going are functions of it) and the wall clock in the
// story. It owns the popup in the map (map/ask-pop.ts) and the mystery building's hatch (three/maquette-layer.ts).
import type { Map as MLMap, MapMouseEvent } from 'maplibre-gl';
import type { Story } from '../core/stories';
import type { Lang } from '../core/types';
import type { AskPop } from '../core/quiz-clip';
import { tourOf, type WalkTour } from '../core/walk-clip';
import { showDomPop } from './dom-pop';
import { maquettesOf } from './three-layers/maquettes';

const T = {
  en: { arrived: (n: number) => `STOP ${n} - YOU HAVE ARRIVED`, prev: (n: number) => `STOP ${n} - PREVIOUS STOP`, which: 'Which place is this?', wrong: 'Not this one, try again.', right: 'Right:', keys: 'Press A, B or C to answer.', next: 'Go to next stop', nextKey: 'Press N for the next stop.' },
  ro: { arrived: (n: number) => `OPRIREA ${n} - AI AJUNS`, prev: (n: number) => `OPRIREA ${n} - OPRIREA PRECEDENTĂ`, which: 'Ce loc este acesta?', wrong: 'Nu acesta, mai încearcă.', right: 'Corect:', keys: 'Apasă A, B sau C ca să răspunzi.', next: 'Mergi la următoarea oprire', nextKey: 'Apasă N pentru următoarea oprire.' },
};
/** The "?" answers a click within this many CSS pixels of its centre (its disc is 15 px, its ring 24). */
export const ASK_HIT_PX = 24;
const POP_S = 0.25, UNHATCH_S = 0.6, REVEAL_S = 0.25;
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

type Step = { fx?: unknown; duration: number };
type Fx = { walkTour?: { screen?: string; stop?: number; leg?: number }; askMarker?: { at: [number, number] } };

export class AskController {
  readonly m: MLMap;
  /** 'clock': times are the clip's step seconds (set by the driver); 'wall': performance.now() seconds (the story). */
  mode: 'clock' | 'wall' = 'wall';
  clock = 0;
  onNext?: () => void;
  onAnswered?: (stop: number) => void;
  private story: Pick<Story, 'steps'> | null = null;
  private tour: WalkTour | null = null;
  private lang: Lang = 'en';
  private step = -1;
  private j = -1;
  private at: [number, number] | null = null;
  private openedAt: number | null = null;
  private wrong: number | null = null;
  private answeredAt: number | null = null;
  /** On a walk: the stop just left (its answered popup fading) and the building ahead (hatched). */
  private leg: { prev: number; next: number; d: number } | null = null;
  private live: HTMLDivElement;
  private click = (e: MapMouseEvent) => this.onClick(e);

  constructor(m: MLMap) {
    this.m = m;
    this.live = document.createElement('div');
    this.live.setAttribute('aria-live', 'polite');
    this.live.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;';
    m.getContainer().append(this.live);
    m.on('click', this.click);
  }

  dispose() { this.m.off('click', this.click); this.live.remove(); this.clear(); }

  now() { return this.mode === 'clock' ? this.clock : performance.now() / 1000; }

  /** The story's step `i` (a stop, a walk, or neither): everything back to that step's start. */
  setStep(story: Pick<Story, 'steps'>, i: number, lang: Lang, mode: 'clock' | 'wall') {
    this.story = story; this.tour = tourOf(story); this.lang = lang; this.mode = mode; this.step = i;
    this.openedAt = null; this.wrong = null; this.answeredAt = null; this.leg = null; this.j = -1; this.at = null;
    const st = story.steps[i] as Step | undefined, fx = st?.fx as Fx | undefined, w = fx?.walkTour;
    if (this.tour && w?.screen === 'stop' && w.stop !== undefined && fx?.askMarker && this.tour.stops[w.stop]?.quiz) { this.j = w.stop; this.at = fx.askMarker.at; }
    else if (this.tour && w?.screen === 'leg' && w.leg !== undefined) this.leg = { prev: w.leg, next: w.leg + 1, d: st!.duration };
    this.live.textContent = '';
    this.render();
  }

  get stopIndex() { return this.j; }
  get stepIndex() { return this.step; }
  get isOpen() { return this.openedAt !== null; }
  get isAnswered() { return this.answeredAt !== null; }
  get askAt() { return this.at; }

  open() {
    if (this.j < 0 || this.openedAt !== null) return;
    this.openedAt = this.now();
    const q = this.tour!.stops[this.j].quiz!, t = T[this.lang];
    this.live.textContent = `${t.which} ${q.options[this.lang].map((o, k) => `${String.fromCharCode(65 + k)}: ${o}`).join('. ')}. ${t.keys}`;
    this.render();
  }

  pick(k: number) {
    if (this.j < 0 || this.openedAt === null || this.answeredAt !== null) return;
    const stop = this.tour!.stops[this.j], q = stop.quiz!, t = T[this.lang];
    if (k < 0 || k >= q.options[this.lang].length) return;
    if (k === q.answer) {
      this.answeredAt = this.now(); this.wrong = null;
      this.live.textContent = `${t.right} ${stop.name[this.lang]}. ${stop.text[this.lang]}${this.hasNext() ? ` ${t.nextKey}` : ''}`;
      this.onAnswered?.(this.j);
    } else { this.wrong = k; this.live.textContent = t.wrong; }
    this.render();
  }

  /** Esc / the ×: the popup closed; the "?" opens it again until the right answer. */
  close() { if (this.answeredAt === null) { this.openedAt = null; this.wrong = null; } this.pop(null); this.render(); }

  next() { if (this.answeredAt !== null && this.hasNext()) this.onNext?.(); }

  private hasNext() { return !!this.tour && this.j < this.tour.stops.length - 1; }

  private onClick(e: MapMouseEvent) {
    if (this.j < 0) return;
    if (this.openedAt === null) {
      const p = this.m.project(this.at!);
      if (Math.hypot(e.point.x - p.x, e.point.y - p.y) <= ASK_HIT_PX) this.open();
      return;
    }
    // an open popup's buttons answer their own clicks (map/dom-pop.ts)
  }

  /** The quiz in MapLibre's popup (map/dom-pop.ts): its buttons pick and go on; its × closes it (the "?" opens it again). */
  private pop(p: AskPop | null) {
    showDomPop(this.m, p, { pick: (k) => this.pick(k), next: () => this.next(), close: () => { if (this.answeredAt === null) { this.openedAt = null; this.wrong = null; } } }, this.mode === 'clock' ? 'left' : undefined, this.mode === 'wall');
  }

  /** The popup and the hatch as they stand now (call every frame while something moves). */
  render() {
    const m = this.m;
    if (!m.getStyle()) return;
    const now = this.now(), still = this.mode === 'wall' && matchMedia('(prefers-reduced-motion: reduce)').matches, t = T[this.lang];
    const hatch = (id: string | undefined, k: number) => maquettesOf.get(m)?.setHatch(id ?? null, k);
    if (this.leg && this.tour) {
      // on a walk: the stop just left, answered, fading over the walk's first third; the building ahead hatched
      const prev = this.tour.stops[this.leg.prev], q = prev.quiz, u = this.mode === 'clock' ? this.clock : 0;
      const fade = this.mode === 'clock' ? clamp01((0.35 - u / Math.max(0.001, this.leg.d)) / 0.12) : 0;
      const at = (this.story!.steps.find((x) => { const w = (x.fx as Fx | undefined)?.walkTour; return w?.screen === 'stop' && w.stop === this.leg!.prev; })?.fx as Fx | undefined)?.askMarker?.at ?? prev.at;
      this.pop(q && fade > 0.01 ? { at, kicker: t.prev(this.leg.prev + 1), title: t.which, options: q.options[this.lang], answer: q.answer, revealed: 1, name: prev.name[this.lang], text: prev.text[this.lang], opacity: fade, side: 'right' } : null);
      hatch(this.tour.stops[this.leg.next]?.maquette, 1);
      return;
    }
    if (this.j < 0 || !this.tour) { this.pop(null); return; }
    const stop = this.tour.stops[this.j], q = stop.quiz!;
    const pop = this.openedAt === null ? 0 : still ? 1 : clamp01((now - this.openedAt) / POP_S), e = 1 - (1 - pop) ** 3;
    const revealed = this.answeredAt === null ? 0 : still ? 1 : clamp01((now - this.answeredAt) / REVEAL_S);
    const unhatch = this.answeredAt === null ? 0 : still ? 1 : clamp01((now - this.answeredAt) / UNHATCH_S);
    hatch(stop.maquette, 1 - unhatch);
    if (this.openedAt === null) { this.pop(null); return; }
    const p: AskPop = { at: this.at!, kicker: t.arrived(this.j + 1), title: t.which, options: q.options[this.lang], answer: q.answer, revealed, wrong: this.wrong,
      ...(this.answeredAt !== null ? { name: stop.name[this.lang], text: stop.text[this.lang], ...(this.hasNext() ? { next: t.next } : {}) } : {}),
      opacity: e, scale: 0.7 + 0.3 * e, ...(this.mode === 'clock' ? { side: 'right' as const } : {}) };
    this.pop(p);
  }

  /** Still moving (the pop-in, the answer's light, the hatch going)? */
  moving() {
    const now = this.now();
    return (this.openedAt !== null && now - this.openedAt < POP_S) || (this.answeredAt !== null && now - this.answeredAt < UNHATCH_S);
  }

  clear() { this.pop(null); maquettesOf.get(this.m)?.setHatch(null, 0); }
}

const controllers = new WeakMap<MLMap, AskController>();
/** The map's one controller (made on first use). */
export function askControllerOf(m: MLMap): AskController {
  let c = controllers.get(m);
  if (!c) { c = new AskController(m); controllers.set(m, c); }
  return c;
}
