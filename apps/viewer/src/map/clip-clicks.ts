import type { Map as MLMap } from 'maplibre-gl';
import type { Story } from '../core/stories';
import type { Lang } from '../core/types';
import { stepAt } from '../core/video-timeline/step-at';
import { tourOf, PICK_FROM, PICK_FROM_FIRST, PICK_S, PICK_CLICK, QUIZ_THINK } from '../core/walk-clip';
import { askControllerOf } from './ask-controller';
import { domPopTarget } from './dom-pop';

/** Seconds the pointer takes to reach a click's place; seconds a click's ring spreads; "Go to next stop" this long before the stop's end. */
export const GLIDE_S = 0.7, RING_S = 0.45, NEXT_BEFORE_S = 0.5;
type Target = 'ask' | number | 'next';
export interface ClipCursor { x: number; y: number; ring: number | null; press: boolean; /** the hand over what can be clicked, the arrow on the way */ hand: boolean }

/** A stop's clicks: the "?" once the camera has turned to it, the right answer after a moment's thought, "Go to next
 *  stop" just before the walk (none at the last stop). */
export function clicksOf(s: Pick<Story, 'steps'>, i: number): { u: number; target: Target }[] {
  const st = s.steps[i], fx = st?.fx as { walkTour?: { screen?: string; stop?: number }; askMarker?: unknown } | undefined, w = fx?.walkTour, tour = tourOf(s);
  if (!tour || w?.screen !== 'stop' || w.stop === undefined || !fx?.askMarker) return [];
  const q = tour.stops[w.stop]?.quiz;
  if (!q) return [];
  const ask = (w.stop === 0 ? PICK_FROM_FIRST : PICK_FROM) + PICK_CLICK * PICK_S;
  const out: { u: number; target: Target }[] = [{ u: ask, target: 'ask' }, { u: ask + QUIZ_THINK, target: q.answer }];
  if (w.stop < tour.stops.length - 1) out.push({ u: Math.max(ask + QUIZ_THINK + 0.8, st.duration - NEXT_BEFORE_S), target: 'next' });
  return out;
}

const states = new WeakMap<MLMap, { story: unknown; step: number; last: number; fired: number; at: { x: number; y: number } | null; firedAt: number | null }>();

/** Where a click goes (the map's CSS pixels) and what receives it: the map's canvas for the "?", the popup's button
 *  (MapLibre's popup, map/dom-pop.ts) for an answer or "Go to next stop". */
function pointOf(m: MLMap, t: Target): { x: number; y: number; el: HTMLElement } | null {
  if (t === 'ask') { const a = askControllerOf(m).askAt; if (!a) return null; const p = m.project(a); return { x: p.x, y: p.y, el: m.getCanvas() }; }
  return domPopTarget(m, t);
}

function dispatchClick(m: MLMap, p: { x: number; y: number; el: HTMLElement }) {
  const c = m.getContainer().getBoundingClientRect();
  const init = { clientX: c.left + p.x, clientY: c.top + p.y, bubbles: true, cancelable: true, button: 0, buttons: 1, view: window };
  p.el.dispatchEvent(new MouseEvent('mousedown', init));
  p.el.dispatchEvent(new MouseEvent('mouseup', { ...init, buttons: 0 }));
  p.el.dispatchEvent(new MouseEvent('click', { ...init, buttons: 0 }));
}

/** Runs the clip's clicks up to `time` and returns the pointer to draw (shares of the map's width and height), or null. */
export function clipClicks(m: MLMap, clip: Story, time: number, lang: Lang): ClipCursor | null {
  const { i, start } = stepAt(clip, time), u = time - start, ctl = askControllerOf(m);
  let s = states.get(m);
  if (!s || s.story !== clip || s.step !== i || time < s.last - 1e-6) {
    ctl.onNext = undefined; ctl.onAnswered = undefined; // the clip's clock moves on by itself
    ctl.setStep(clip, i, lang, 'clock');
    s = { story: clip, step: i, last: time, fired: 0, at: null, firedAt: null };
    states.set(m, s);
  }
  s.last = time;
  const evs = clicksOf(clip, i);
  while (s.fired < evs.length && evs[s.fired].u <= u) {
    const ev = evs[s.fired];
    ctl.clock = ev.u; ctl.render();
    const p = pointOf(m, ev.target);
    if (p) { dispatchClick(m, p); s.at = { x: p.x, y: p.y }; s.firedAt = ev.u; }
    s.fired++;
  }
  ctl.clock = u; ctl.render();
  if (!evs.length) return null;
  // the pointer: gliding to the next click's place in its last GLIDE_S, else resting where the last one landed
  const w = m.getContainer().clientWidth || 1, h = m.getContainer().clientHeight || 1;
  const nx = evs[s.fired], to = nx && nx.u - u <= GLIDE_S ? pointOf(m, nx.target) : null;
  let at = s.at, hand = true;
  if (to) {
    const from = s.at ?? { x: to.x + 0.06 * w, y: to.y + 0.08 * h }, k = Math.min(1, Math.max(0, 1 - (nx.u - u) / GLIDE_S)), e = k * k * (3 - 2 * k);
    at = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e };
    hand = k > 0.82; // over the target only for the glide's last stretch
  }
  if (!at) return null;
  const since = s.firedAt === null ? Infinity : u - s.firedAt;
  return { x: at.x / w, y: at.y / h, ring: since < RING_S ? since / RING_S : null, press: since < 0.12, hand };
}

/** Off the walk: the controller back to nothing. */
export function clipClicksOff(m: MLMap) { states.delete(m); askControllerOf(m).setStep({ steps: [] }, -1, 'en', 'clock'); }
