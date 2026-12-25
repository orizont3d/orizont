// On a step with data the base map's own labels (villages, road numbers) step back, so the
// step's own labels read. A step's `fx.baseLabels.opacity` (0..1) sets the share of the base map's symbol layers; none = the style's own. Pure here;
// map/base-labels.ts applies it. One value per step (no fade: the step change already carries the cut).
import type { Story } from './stories';

/** The base labels' opacity share at `t` seconds into the clip, null on a step that leaves them as they are. */
export function baseLabelsAt(s: Pick<Story, 'steps'>, t: number): number | null {
  let start = 0;
  for (const st of s.steps) {
    if (st.clip === false) continue;
    if (t < start + st.duration || st === s.steps[s.steps.length - 1]) {
      const v = (st.fx as { baseLabels?: { opacity?: number } } | undefined)?.baseLabels?.opacity;
      return typeof v === 'number' ? Math.min(1, Math.max(0, v)) : null;
    }
    start += st.duration;
  }
  return null;
}
let current: number | null = null;
let listener: ((v: number | null) => void) | null = null;
export function setBaseLabels(v: number | null) { if (v === current) return; current = v; listener?.(v); }
export function onBaseLabels(fn: ((v: number | null) => void) | null) { listener = fn; if (fn) fn(current); }

// `fx.baseLabels.hide` names the base map's
// labels that step aside entirely (the step draws its own); none = all stay.
export function baseHideAt(s: Pick<Story, 'steps'>, t: number): string[] {
  let start = 0;
  for (const st of s.steps) {
    if (st.clip === false) continue;
    if (t < start + st.duration || st === s.steps[s.steps.length - 1]) return (st.fx as { baseLabels?: { hide?: string[] } } | undefined)?.baseLabels?.hide ?? [];
    start += st.duration;
  }
  return [];
}
let hideNow = '';
let hideListener: ((names: string[]) => void) | null = null;
export function setBaseHide(names: string[]) { const k = names.join('|'); if (k === hideNow) return; hideNow = k; hideListener?.(names); }
export function onBaseHide(fn: ((names: string[]) => void) | null) { hideListener = fn; if (fn) fn(hideNow ? hideNow.split('|') : []); }
