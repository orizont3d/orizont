// The park's trees and alleys kept off the ramp to the underground car park (core/park-ramp.ts). The ramp is
// found from the loaded tiles, often after the park is laid out: the layout is cut now, and again (through
// `apply`) each time the ramp's plan changes.
import type { Map as MLMap } from 'maplibre-gl';
import type { PlacedTree } from '../core/ez-trees';
import { onParkRamp, parkRampNow, rampCut } from '../core/park-ramp';

type Line = [number, number][];
const off = new WeakMap<MLMap, () => void>();

export function cutByRamp<T extends PlacedTree>(m: MLMap, laid: { trees: T[]; alleys: Line[] | null }, apply: (trees: T[], alleys: Line[] | null) => void): { trees: T[]; alleys: Line[] | null } {
  off.get(m)?.();
  off.set(m, onParkRamp((p) => { const c = rampCut(p, laid.trees, laid.alleys); apply(c.trees, c.alleys); }));
  return rampCut(parkRampNow(), laid.trees, laid.alleys);
}
