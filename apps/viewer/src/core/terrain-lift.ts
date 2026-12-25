// A step with
// `fx.terrainLift` scales the 3D terrain's exaggeration to `factor` over `seconds` after `delay`, on the clip's clock
// (Play and the export alike), back to the modules' own when the step ends. Pure here; map/terrain-lift.ts applies it.
import type { Story } from './stories';

export const TERRAIN_LIFT = { factor: 1, seconds: 0, delay: 0 } as const;
const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** The terrain's scale at `t` seconds into the clip, null on a step without the lift (the terrain's own). */
export function terrainLiftAt(s: Pick<Story, 'steps'>, t: number): number | null {
  let start = 0;
  for (const st of s.steps) {
    if (t < start + st.duration || st === s.steps[s.steps.length - 1]) {
      const f = (st.fx as { terrainLift?: Partial<typeof TERRAIN_LIFT> } | undefined)?.terrainLift;
      if (!f || !(f.factor! > 0) || f.factor === 1) return null;
      const k = f.seconds! > 0 ? smooth((t - start - (f.delay ?? 0)) / f.seconds!) : 1;
      return 1 + (f.factor! - 1) * k;
    }
    start += st.duration;
  }
  return null;
}
let current: number | null = null;
let listener: ((k: number | null) => void) | null = null;
export function setTerrainLift(k: number | null) { if (k === current) return; current = k; listener?.(k); }
export function onTerrainLift(fn: ((k: number | null) => void) | null) { listener = fn; if (fn) fn(current); }
