// The cities' circles empty, only their outlines stay.
// A step's `fx.emptyCircles: { over }` takes the fill of the proportional circles (map/circle-empty.ts names the layers) from its own
// opacity to 0 over `over` seconds from the step's start (0.8 s by default) and keeps it at 0 to the step's end; a step without it
// leaves the layers' own fill. Pure here, one value per moment, so the export draws it frame by frame like the preview.
import type { Story } from './stories';

export const EMPTY_OVER_S = 0.8;

/** The share of the circles' own fill at `t` seconds into the clip (1 = full, 0 = empty), null on a step that leaves it. */
export function circleFillAt(s: Pick<Story, 'steps'>, t: number, reducedMotion = false): number | null {
  let start = 0;
  for (const st of s.steps) {
    if (st.clip === false) continue;
    if (t < start + st.duration || st === s.steps[s.steps.length - 1]) {
      const e = (st.fx as { emptyCircles?: { over?: number; at?: number } } | undefined)?.emptyCircles;
      if (!e) return null;
      // `at` seconds into the step (the cities and "where it went" in one step); before it, full
      const at = e.at ?? 0, over = typeof e.over === 'number' && e.over > 0 ? e.over : EMPTY_OVER_S;
      if (t - start < at) return at > 0 ? 1 : 1;
      return reducedMotion ? 0 : Math.max(0, Math.min(1, 1 - (t - start - at) / over));
    }
    start += st.duration;
  }
  return null;
}
let current: number | null = null;
let listener: ((v: number | null) => void) | null = null;
export function setCircleFill(v: number | null) { if (v === current) return; current = v; listener?.(v); }
export function onCircleFill(fn: ((v: number | null) => void) | null) { listener = fn; if (fn) fn(current); }

// Cluj-Napoca's and Florești's circles first, at their places, then the other
// cities: a step's `fx.revealCities: { at, over }` gives the OTHER cities' share (0 to 1) from `at` seconds into the step over `over` seconds; null
// on a step without it. Whole at once under reduced motion.
export function circleOthersAt(s: Pick<Story, 'steps'>, t: number, reducedMotion = false): number | null {
  let start = 0;
  for (const st of s.steps) {
    if (st.clip === false) continue;
    if (t < start + st.duration || st === s.steps[s.steps.length - 1]) {
      const r = (st.fx as { revealCities?: { at?: number; over?: number } } | undefined)?.revealCities;
      if (!r) return null;
      if (reducedMotion) return 1;
      const at = r.at ?? 1.6, over = r.over && r.over > 0 ? r.over : 0.8;
      return Math.max(0, Math.min(1, (t - start - at) / over));
    }
    start += st.duration;
  }
  return null;
}
// The circles' size share of the step (fx.circleScale, set per format by core/format-cams.ts); null = their own size
export function circleScaleAt(s: Pick<Story, 'steps'>, t: number): number | null {
  let start = 0;
  for (const st of s.steps) {
    if (st.clip === false) continue;
    if (t < start + st.duration || st === s.steps[s.steps.length - 1]) { const k = (st.fx as { circleScale?: number } | undefined)?.circleScale; return typeof k === 'number' && k > 0 ? k : null; }
    start += st.duration;
  }
  return null;
}
// 18:24 (green = what has a place on the map, WARM = what is not): on a step that empties the circles, their outlines turn
// to the theme's warm accent as the fill goes (the outline stays, only its hue changes); the share 0..1, null elsewhere (the outlines' own color)
export function circleWarmAt(s: Pick<Story, 'steps'>, t: number, reducedMotion = false): number | null {
  const f = circleFillAt(s, t, reducedMotion);
  return f === null ? null : 1 - f;
}
// 18:10: a step whose labels the clip draws itself with pins (fx.cityLabels) hides the map's own city labels
export function ownLabelsHiddenAt(s: Pick<Story, 'steps'>, t: number): boolean {
  let start = 0;
  for (const st of s.steps) {
    if (st.clip === false) continue;
    if (t < start + st.duration || st === s.steps[s.steps.length - 1]) return !!(st.fx as { cityLabels?: unknown } | undefined)?.cityLabels;
    start += st.duration;
  }
  return false;
}
let hiddenNow = false;
let hiddenListener: ((v: boolean) => void) | null = null;
export function setOwnLabelsHidden(v: boolean) { if (v === hiddenNow) return; hiddenNow = v; hiddenListener?.(v); }
export function onOwnLabelsHidden(fn: ((v: boolean) => void) | null) { hiddenListener = fn; if (fn) fn(hiddenNow); }
let warmNow: number | null = null;
let warmListener: ((v: number | null) => void) | null = null;
export function setCircleWarm(v: number | null) { if (v === warmNow) return; warmNow = v; warmListener?.(v); }
export function onCircleWarm(fn: ((v: number | null) => void) | null) { warmListener = fn; if (fn) fn(warmNow); }
let scaleNow: number | null = null;
let scaleListener: ((v: number | null) => void) | null = null;
export function setCircleScale(v: number | null) { if (v === scaleNow) return; scaleNow = v; scaleListener?.(v); }
/** The step's share of the circles' size now (null: the whole size), for the coding checks (src/ops/encoding/specs.ts). */
export const circleScaleNow = () => scaleNow;
export function onCircleScale(fn: ((v: number | null) => void) | null) { scaleListener = fn; if (fn) fn(scaleNow); }
let others: number | null = null;
let othersListener: ((v: number | null) => void) | null = null;
export function setCircleOthers(v: number | null) { if (v === others) return; others = v; othersListener?.(v); }
export function onCircleOthers(fn: ((v: number | null) => void) | null) { othersListener = fn; if (fn) fn(others); }
