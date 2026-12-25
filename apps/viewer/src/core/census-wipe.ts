// On the clip's clock (Play and the export). Pure here; map/census-wipe.ts draws it. Times are seconds into the step;
// reduced motion: no wipe, a crossfade over the same span. The short lines' times match the phases
// (stories/09-urban-rural-floresti.json, step 4).
import type { Story } from './stories';

export interface CensusWipeLook {
  enabled: boolean;
  /** [from, to] s: the model wipes in from the west (reduced motion: fades in). */
  wipe?: [number, number];
  /** [from, to] s: the people per cell crossfade to the gap (the module's colouring). */
  gap?: [number, number];
}
export const CENSUS_WIPE: CensusWipeLook = { enabled: false, wipe: [2.4, 3.9], gap: [5.0, 5.6] };

/** People per cell, one scale for the census and the model (viridis' dark half: CVD-safe, each stop >= 3:1 on the
 *  warm terrain at RAMP_OPACITY, core/census-wipe.test.ts). Cells under RAMP_MIN people (or null) are not filled. */
export const RAMP: [number, string][] = [[100, '#2a788e'], [1000, '#3b528b'], [3000, '#472d7b'], [9500, '#440154']];
export const RAMP_MIN = 100;
export const RAMP_OPACITY = 0.9;

export type CensusPhase = 'census' | 'wipe' | 'model' | 'gap';
export interface CensusWipeDraw {
  phase: CensusPhase;
  /** 0..1: the share of the grid (west to east) showing the model; reduced motion: the model's crossfade weight. */
  wipeX: number;
  /** 0..1: the gap colouring's weight over the people per cell. */
  gap: number;
  /** true: no wipe, a uniform crossfade (B4). */
  reduced: boolean;
}

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };

/** The step's phase `t` seconds into the clip; null on a step without fx.censusWipe. */
export function censusWipeAt(s: Pick<Story, 'steps'>, t: number, reduced = false): CensusWipeDraw | null {
  let start = 0;
  for (const st of s.steps) {
    if (t < start + st.duration || st === s.steps[s.steps.length - 1]) {
      const fx = (st.fx as { censusWipe?: CensusWipeLook } | undefined)?.censusWipe;
      if (!fx?.enabled) return null;
      const w = fx.wipe ?? CENSUS_WIPE.wipe!, g = fx.gap ?? CENSUS_WIPE.gap!;
      const u = Math.max(0, t - start);
      const wipeX = u <= w[0] ? 0 : u >= w[1] ? 1 : smooth((u - w[0]) / Math.max(0.01, w[1] - w[0]));
      const gap = u <= g[0] ? 0 : smooth((u - g[0]) / Math.max(0.01, g[1] - g[0]));
      const phase: CensusPhase = gap > 0 ? 'gap' : wipeX >= 1 ? 'model' : wipeX > 0 ? 'wipe' : 'census';
      return { phase, wipeX, gap, reduced };
    }
    start += st.duration;
  }
  return null;
}

let current: CensusWipeDraw | null = null;
let listener: ((r: CensusWipeDraw | null) => void) | null = null;
const q = (x: number) => Math.round(x * 64) / 64;
export function setCensusWipe(r: CensusWipeDraw | null) {
  const v = r && { ...r, wipeX: q(r.wipeX), gap: q(r.gap) };
  if (JSON.stringify(v) === JSON.stringify(current)) return;
  current = v; listener?.(v);
}
export function onCensusWipe(fn: ((r: CensusWipeDraw | null) => void) | null) { listener = fn; if (fn) fn(current); }
