// A step's `fx.outlineIn {at, in}` keeps the place's outline (the thin line,
// its glow and the inner glow) off until `at` seconds into the step, then fades it in over `in` seconds. Pure here; map/outline-in.ts applies it.
import type { Story } from './stories';

/** The outline's opacity share at `t` seconds into the clip; null on a step without `fx.outlineIn` (the layers' own). */
export function outlineAt(s: Pick<Story, 'steps'>, t: number, reducedMotion = false): number | null {
  let start = 0;
  for (const st of s.steps) {
    if (st.clip === false) continue;
    if (t < start + st.duration || st === s.steps[s.steps.length - 1]) {
      const o = (st.fx as { outlineIn?: { at: number; in?: number } } | undefined)?.outlineIn;
      if (!o) return null;
      const u = t - start - o.at, d = reducedMotion ? 0 : Math.max(0, o.in ?? 0.6);
      return u <= 0 ? 0 : d === 0 ? 1 : Math.min(1, u / d);
    }
    start += st.duration;
  }
  return null;
}
let current: number | null = null;
let listener: ((v: number | null) => void) | null = null;
export function setOutline(v: number | null) { if (v === current) return; current = v; listener?.(v); }
export function onOutline(fn: ((v: number | null) => void) | null) { listener = fn; if (fn) fn(current); }
