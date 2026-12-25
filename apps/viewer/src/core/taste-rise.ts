// The prisms of the landscape of taste rise out of the paper. A step asks for it with `fx.tasteLandscape.rise`
// (seconds, after `riseDelay`); the cells start flat on the ground in their own colors (the same map, seen from above
// the paper) and every prism grows to its height on one ease, so the tallest cell (the most cafes) is still the
// tallest at every frame: the order of the heights never changes while they grow. Pure: the share by the step's own
// clock. The clip's preview and the export set it frame by frame (setTasteRise), so both paint the same frames; with
// no clock set (the app's map, reduced motion) the prisms stand at full height.
import type { Story } from './stories';

export interface TasteRiseLook { enabled?: boolean; rise?: number; riseDelay?: number }
const easeOutCubic = (x: number) => 1 - (1 - x) ** 3;

/** The share of its height a prism stands at, `u` seconds into the step: 0 until `riseDelay`, 1 from `riseDelay + rise`. */
export function tasteRiseShare(look: TasteRiseLook | undefined, u: number): number {
  const rise = look?.rise ?? 0;
  if (!(rise > 0)) return 1;
  return easeOutCubic(Math.min(1, Math.max(0, (u - (look?.riseDelay ?? 0)) / rise)));
}

/** The prisms' share at `t` seconds into the clip: on a step whose landscape rises, its share; any other step: null (full height). */
export function tasteRiseAt(s: Pick<Story, 'steps'>, t: number): number | null {
  let start = 0;
  for (const st of s.steps) {
    if (st.clip === false) continue;
    if (t < start + st.duration || st === s.steps[s.steps.length - 1]) {
      const look = (st.fx as { tasteLandscape?: TasteRiseLook } | undefined)?.tasteLandscape;
      return look?.enabled && (look.rise ?? 0) > 0 ? tasteRiseShare(look, t - start) : null;
    }
    start += st.duration;
  }
  return null;
}

let share: number | null = null;
let listener: ((k: number) => void) | null = null;
/** The clip's clock for the prisms (null: full height). */
export function setTasteRise(k: number | null) { if (k === share) return; share = k; listener?.(k ?? 1); }
export const tasteRiseNow = () => share ?? 1;
/** The map's layer listens here (one listener: the last map that drew the landscape). */
export function onTasteRise(fn: ((k: number) => void) | null) { listener = fn; }
