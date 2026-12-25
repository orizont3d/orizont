// Whether a step's procedural trees (fx.streetTrees, fx.parkTrees)
// are on the map, their shaders in and every tree on the ground, so the Play preview holds the step's clock at its
// first frame until they are (ui/ClipPreview.tsx, at most TREE_HOLD_S), as the export waits for the Three layers
// (map/three-layers.ts threeLayersReady). Light on purpose (no Three.js, no tiles): the preview imports it.
import { parkTreesLook, streetTreesLook } from '../core/ez-trees';
import { treeLodLook } from '../three/trees/tree-lod';

/** The longest the preview holds a step's first frame for its trees, seconds. */
export const TREE_HOLD_S = 4;

type Fx = Record<string, unknown> | undefined;
/** The key a tree layer is made for (its look and its LOD), the same one map/street-trees.ts and park-trees.ts use. */
export function streetTreesKey(fx: Fx): string | null {
  const look = streetTreesLook(fx);
  if (!look.enabled) return null;
  const lod0 = treeLodLook(fx);
  const lod = (fx?.streetTrees as { cardsOnly?: boolean } | undefined)?.cardsOnly ? { ...lod0, enabled: true, fullPx: Infinity } : lod0;
  // `rowsHidden` is a state of the kept layer (ez-trees-layer setRowsHidden), not a new look
  const { rowsHidden: _rh, ...kept } = look as typeof look & { rowsHidden?: boolean };
  return JSON.stringify([kept, lod]);
}
export function parkTreesKey(fx: Fx): string | null {
  const look = parkTreesLook(fx);
  // The alleys keep clear of the landing pad, so its place is part of the layout
  const lift = (fx?.carLift ?? {}) as { enabled?: boolean; at?: unknown };
  return look.enabled ? JSON.stringify([look, treeLodLook(fx), ...(look.layout === 'alleys' && lift.enabled ? [lift.at ?? null] : []), ...(look.layout === 'plan' ? [fx?.parkRamp ?? null] : [])]) : null;
}

const live = new Map<string, () => boolean>();
/** A tree layer made for `key`, with its own test of being settled (EzTreesLayer.settled). */
export function treesLive(key: string, settled: () => boolean) { live.set(key, settled); }
export function treesGone(key: string) { live.delete(key); }

/** Whether the trees a step's fx asks for are in: true when it asks for none. */
export function treesReadyFor(fx: Fx): boolean {
  for (const key of [streetTreesKey(fx), parkTreesKey(fx)]) {
    if (key === null) continue;
    const s = live.get(key);
    if (!s || !s()) return false;
  }
  return true;
}

/** The preview's hold at a step's start: true while the clock should stay at 0 (trees not in, under the cap). Pure. */
export function holdForTrees(ready: boolean, heldSeconds: number, cap = TREE_HOLD_S): boolean {
  return !ready && heldSeconds < cap;
}
