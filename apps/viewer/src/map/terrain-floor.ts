import type { Map as MLMap } from 'maplibre-gl';
import { autoBase } from '../core/height-fog';

/** The floor in metres above the sea; 0 without 3D terrain; null while the terrain under the view is not loaded. */
export function terrainFloor(m: Pick<MLMap, 'getTerrain' | 'getCenter' | 'queryTerrainElevation'>): number | null {
  if (!m.getTerrain()) return 0;
  const c = m.getCenter();
  // The centre first: no elevation there, the view's terrain is not in yet.
  const mid = m.queryTerrainElevation([c.lng, c.lat]);
  if (mid === null || mid === undefined) return null;
  const k = Math.cos((c.lat * Math.PI) / 180);
  const samples: number[] = [];
  for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
    const e = m.queryTerrainElevation([c.lng + (i * 750) / (111320 * k), c.lat + (j * 750) / 111320]);
    if (e !== null && e !== undefined) samples.push(e);
  }
  return samples.length ? autoBase(samples) : null;
}
