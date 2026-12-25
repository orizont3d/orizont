import type { Story } from './stories';

export const EXTRUSION_RISE = { seconds: 0, delay: 0 } as const;

const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** The rise's progress 0..1 at `t` seconds into the clip, null on a step without the effect (the full height). */
export function buildingRiseAt(s: Pick<Story, 'steps'>, t: number): number | null {
  let start = 0;
  for (const st of s.steps) {
    if (t < start + st.duration || st === s.steps[s.steps.length - 1]) {
      const r = (st.fx as { extrusionRise?: { seconds?: number; delay?: number } } | undefined)?.extrusionRise;
      if (!r || !(r.seconds! > 0)) return null;
      return smooth((t - start - (r.delay ?? 0)) / r.seconds!);
    }
    start += st.duration;
  }
  return null;
}

let current: number | null = null;
let listener: ((k: number | null) => void) | null = null;
/** The clip sets the progress each frame (null: no rise, the buildings whole); the map listens. */
export function setBuildingRise(k: number | null) { if (k === current) return; current = k; listener?.(k); }
export const buildingRiseNow = () => current;
export function onBuildingRise(fn: ((k: number | null) => void) | null) { listener = fn; if (fn) fn(current); }
