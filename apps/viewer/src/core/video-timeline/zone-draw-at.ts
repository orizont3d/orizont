// The zone of the step at `t` (its fx.trailZone) and the share of its outline drawn, from the step's key arrival
// (`key.at`).
import type { Story } from '../stories';
import { stepAt } from './step-at';

export const ZONE_DRAW_S = 0.5; // A fade only (nothing animated on lines); 15:39: the fog in 0.5 s
export interface ZoneDraw { zone: string; k: number; /** The orthophoto's opacity in its window on the step (fx.orthoWindow), else undefined. */ ortho?: number; /** The walk isochrones' sequence: each band's share drawn, and the rest of the map's share back. */ iso?: { bands: number[]; rest: number } }

export function zoneDrawAt(s: Story, t: number, reducedMotion = false): ZoneDraw | null {
  const { i, start } = stepAt(s, t);
  const st = s.steps[i];
  const zone = (st?.fx as { trailZone?: string } | undefined)?.trailZone;
  const hasOrtho = !!(st?.fx as { orthoWindow?: unknown } | undefined)?.orthoWindow;
  const seq = (st?.fx as { isoSequence?: boolean } | undefined)?.isoSequence;
  if (st && seq) {
    // 0-0.4 s a clean map; the bands one by one (0.4 s fades, 0.5 s apart); at 3.5 s the bands down to 35 % and the
    // rest of the map back (0.6 s). On the story clock, the same in Play and the export.
    const u = t - start, sm = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };
    const back = reducedMotion ? (u >= 3.5 ? 1 : 0) : sm((u - 3.5) / 0.6);
    const bands = [0, 1, 2, 3].map((b) => (reducedMotion ? (u >= 0.4 ? 1 : 0) : sm((u - 0.4 - b * 0.5) / 0.4)) * (1 - 0.65 * back));
    return { zone: '', k: 0, iso: { bands, rest: back } };
  }
  if (!st || (!zone && !hasOrtho)) return null;
  // 19:33: from the step's first frame, whole at 0.4 s (it waited for the key at 0.5 s + 0.5 s)
  const k = reducedMotion ? 1 : Math.min(1, Math.max(0, (t - start) / 0.4));
  const ow = (st.fx as { orthoWindow?: { at: number; fade: number; hold: number } } | undefined)?.orthoWindow;
  let ortho: number | undefined;
  if (ow) {
    const u = t - start, a = ow.at, f = Math.max(0.05, ow.fade), b = a + f + ow.hold;
    const x = u < a ? 0 : u < a + f ? (u - a) / f : u < b ? 1 : u < b + f ? 1 - (u - b) / f : 0;
    ortho = reducedMotion ? (u >= a && u < b + f ? 1 : 0) : x * x * (3 - 2 * x);
  }
  return { zone: zone ?? '', k: zone ? k * k * (3 - 2 * k) : 0, ortho };
}
