// The 3D buildings rising on the clip's clock (core/building-rise.ts): the extrusion layers of the cladiri-3d
// module take their own height expression times the progress, and get it back whole when the rise ends.
import type { Map as MLMap } from 'maplibre-gl';
import { onBuildingRise } from '../core/building-rise';

// The 1955 sheet's built-up mass (map/sheet-life.ts) rises with the same clock.
const LAYERS = ['cladiri-3d', 'cladiri-3d-parts', 'cladiri-3d-ghost', 'fx:sheet-mass'];
const bases = new WeakMap<MLMap, Map<string, unknown>>();

/** Registers the map; the heights scaled by the progress, the layers' own expression kept and restored. */
export function wireBuildingRise(m: MLMap) {
  onBuildingRise((k) => {
    if (!m.getStyle()) return;
    let base = bases.get(m);
    if (!base) { base = new Map(); bases.set(m, base); }
    for (const id of LAYERS) {
      if (!m.getLayer(id)) continue;
      if (!base.has(id)) base.set(id, m.getPaintProperty(id, 'fill-extrusion-height'));
      const own = base.get(id);
      if (k === null) { if (own !== undefined) m.setPaintProperty(id, 'fill-extrusion-height', own as never); base.delete(id); continue; }
      m.setPaintProperty(id, 'fill-extrusion-height', ['*', Math.max(0.001, k), own as never] as never);
    }
  });
}
