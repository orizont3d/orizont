// The 3D terrain's exaggeration scaled by the clip's lift (core/terrain-lift.ts), the terrain's own exaggeration
// back when the lift ends; the valley's and the scene's own terrain calls are not touched.
import type { Map as MLMap } from 'maplibre-gl';
import { onTerrainLift } from '../core/terrain-lift';

const own = new WeakMap<MLMap, { source: string; exaggeration: number }>();
export function wireTerrainLift(m: MLMap) {
  onTerrainLift((k) => {
    if (!m.getStyle()) return;
    const now = m.getTerrain();
    if (k === null) { const base = own.get(m); if (base) { own.delete(m); if (m.getTerrain()) m.setTerrain(base); } return; }
    if (!now) return;
    const base = own.get(m) ?? { source: now.source, exaggeration: now.exaggeration ?? 1 };
    own.set(m, base);
    m.setTerrain({ ...base, exaggeration: base.exaggeration * k });
  });
}
