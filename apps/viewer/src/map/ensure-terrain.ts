// `setTerrain` in MapLibre 6 always destroys the terrain and its render-to-texture and builds them again, even for
// the same options. The rebuild of the look calls it on every step, so the terrain is set only when it changes:
// another source, another exaggeration, on or off, or its source object replaced since it was set.
import type { Map as MLMap, TerrainSpecification } from 'maplibre-gl';

const EPS = 1e-4;

/** The tile manager the live terrain reads, against the style's current one for that source (MapLibre internals:
 *  undefined when either is not there, which counts as "changed"). */
function sameSourceObject(m: MLMap, source: string): boolean {
  const own = (m as unknown as { terrain?: { tileManager?: unknown } | null }).terrain?.tileManager;
  const now = (m as unknown as { style?: { tileManagers?: Record<string, unknown> } }).style?.tileManagers?.[source];
  return own !== undefined && own === now;
}

/** True when `want` differs from the terrain the map has now. */
export function terrainChanged(m: MLMap, want: TerrainSpecification | null): boolean {
  const now = m.getTerrain();
  if (!want) return now !== null;
  if (!now) return true;
  if (now.source !== want.source) return true;
  if (Math.abs((now.exaggeration ?? 1) - (want.exaggeration ?? 1)) > EPS) return true;
  return !sameSourceObject(m, want.source);
}

/** Set the terrain only when it changes; returns whether it was set. */
export function ensureTerrain(m: MLMap, want: TerrainSpecification | null): boolean {
  if (!terrainChanged(m, want)) return false;
  m.setTerrain(want);
  return true;
}
