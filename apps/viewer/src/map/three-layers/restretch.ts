import { type Map as MLMap } from 'maplibre-gl';
import { latest } from './road-effects';
import { fxOf } from '../../core/fx';
import { hypsoRange } from './hypso-range';
import { setHypso } from '../terrain-look';

export const hypsoLast = new WeakMap<MLMap, string>();
/** Re-stretches the tint when the heights in view moved by more than 5% of their span (after a move settles). */
export function restretch(m: MLMap) {
  const t = latest(m).theme;
  if (!t || !fxOf(t).hypso.enabled || !fxOf(t).hypso.stretch || !m.getLayer('fx:hypso')) return;
  const r = hypsoRange(m);
  if (!r) return;
  const prev = hypsoLast.get(m)?.split(',').map(Number);
  const tol = (r.max - r.min) * 0.05;
  if (prev && Math.abs(prev[0] - r.min) < tol && Math.abs(prev[1] - r.max) < tol) return;
  hypsoLast.set(m, `${r.min},${r.max}`);
  setHypso(m, latest(m).place, t, r);
}
