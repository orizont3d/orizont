// A GeoJSON source the map draws from changing data: added the first time, its data replaced after.
import type { GeoJSON } from 'geojson';
import type { GeoJSONSource, Map as MLMap } from 'maplibre-gl';

/** `tolerance` (MapLibre's simplification, default 0.375): 0 keeps every vertex at every zoom. */
export function putGeoJson(m: MLMap, key: string, data: GeoJSON, tolerance?: number) {
  const src = m.getSource(key) as GeoJSONSource | undefined;
  if (src) src.setData(data); else m.addSource(key, { type: 'geojson', data, ...(tolerance !== undefined ? { tolerance } : {}) });
}
