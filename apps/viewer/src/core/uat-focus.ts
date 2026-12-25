// The highlight from the chart to the map, on the clock of the cues. A step's `uatFocus` names, from a second of the step on, the UAT
// whose bar is lit in the chart and whose polygons are lit on the map; the other is dimmed to 35 % of its opacity. The change takes 0.4 s (none under reduced
// motion). One mechanism for the chart (which series is full) and the map (which polygons are full): both read this function. Pure here; map/uat-focus.ts applies it.
import type { Story } from './stories';

export const DIM = 0.35, FADE_S = 0.4;
// Any UAT id (the polygons' `uat` property), not only the pair. `share` holds the pair and every UAT the step
// names; `rest` is the share of a UAT the step does not name (dimmed while one is in focus), so a map of eight UATs dims the seven others.
export type UatId = string;
export const UATS: UatId[] = ['cluj-napoca', 'floresti'];
export const UAT_NAMES: Record<string, string> = { 'cluj-napoca': 'Cluj-Napoca', floresti: 'Florești' };
export interface UatFocusEntry { at: number; uat: UatId | null }
export type UatShare = Record<UatId, number>;
export interface UatFocusNow { share: UatShare; focus: UatId | null; rest: number }

const target = (focus: UatId | null, ids: UatId[]): UatShare => Object.fromEntries(ids.map((id) => [id, focus && focus !== id ? DIM : 1]));
const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
/** A UAT's share in a focus (the pair's and the named ones' own, the others' `rest`). */
export const shareOf = (f: UatFocusNow, id: UatId) => f.share[id] ?? f.rest;

/** The opacity share of each UAT's polygons at `t` seconds into the clip (1 = full, DIM = dimmed), and the UAT in focus, null on a step without `uatFocus`. */
export function uatFocusAt(s: Pick<Story, 'steps'>, t: number, reducedMotion = false): UatFocusNow | null {
  let start = 0;
  for (const st of s.steps) {
    if (st.clip === false) continue;
    if (t < start + st.duration || st === s.steps[s.steps.length - 1]) {
      const list = (st as { uatFocus?: UatFocusEntry[] }).uatFocus;
      if (!list?.length) return null;
      const ids = [...new Set([...UATS, ...list.map((e) => e.uat).filter((u): u is UatId => !!u)])];
      const u = t - start, sorted = [...list].sort((a, b) => a.at - b.at);
      let i = -1; sorted.forEach((e, k) => { if (u >= e.at) i = k; });
      if (i < 0) return { share: target(null, ids), focus: null, rest: 1 };
      const now = target(sorted[i].uat, ids), before = target(i > 0 ? sorted[i - 1].uat : null, ids), k = reducedMotion ? 1 : smooth((u - sorted[i].at) / FADE_S);
      const restNow = sorted[i].uat ? DIM : 1, restBefore = i > 0 && sorted[i - 1].uat ? DIM : 1;
      return { share: Object.fromEntries(ids.map((id) => [id, before[id] + (now[id] - before[id]) * k])), focus: sorted[i].uat, rest: restBefore + (restNow - restBefore) * k };
    }
    start += st.duration;
  }
  return null;
}
let current: UatFocusNow | null = null;
let listener: ((f: UatFocusNow | null) => void) | null = null;
export function setUatFocus(f: UatFocusNow | null) { if (JSON.stringify(f) === JSON.stringify(current)) return; current = f; listener?.(f); }
export function onUatFocus(fn: ((f: UatFocusNow | null) => void) | null) { listener = fn; if (fn) fn(current); }
