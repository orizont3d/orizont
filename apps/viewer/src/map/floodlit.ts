// Buildings really floodlit at night: only the ones the place lists with a cited public source (OSM has no lighting
// tags for them), each lit in a cold light over the city's own (warm) look: its footprint, found under its point on
// the buildings layer, re-drawn a hair taller in the cold colour, and a cold glow at its foot. Off unless fx.floodlit
// is on.
import type { Map as MLMap } from 'maplibre-gl';
import { fxOf } from '../core/fx';
import type { Place, Theme } from '../core/types';
import { BUILDING_LAYERS } from './building-pick';

const LIT = 'fx:floodlit', GLOW = 'fx:floodlit-glow', SRC = 'fx:floodlit-points';
const idles = new WeakMap<MLMap, () => void>();

export function setFloodlit(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = fxOf(theme).floodlit;
  for (const id of [LIT, GLOW]) if (m.getLayer(id)) m.removeLayer(id);
  if (m.getSource(SRC)) m.removeSource(SRC);
  const old = idles.get(m);
  if (old) { m.off('idle', old); idles.delete(m); }
  const list = place.floodlit ?? [];
  if (!look.enabled || !list.length) return;
  m.addSource(SRC, { type: 'geojson', data: { type: 'FeatureCollection', features: list.map((b) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: b.at }, properties: { name: b.name } })) } });
  m.addLayer({ id: GLOW, type: 'circle', source: SRC, paint: { 'circle-color': look.color, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 13, 8, 17, 60] as never, 'circle-blur': 1, 'circle-opacity': 0.35 * look.intensity, 'circle-pitch-alignment': 'map' } }, before);
  const source = `${place.id}/buildings`;
  // The footprints under the listed points, once the buildings are drawn (they come in with the tiles).
  const find = () => {
    if (!m.getSource(source)) return;
    const layers = BUILDING_LAYERS.filter((l) => m.getLayer(l));
    if (!layers.length) return;
    const ids = new Set<string>();
    for (const b of list) {
      const p = m.project(b.at);
      for (const f of m.queryRenderedFeatures([[p.x - 3, p.y - 3], [p.x + 3, p.y + 3]], { layers })) if (f.properties?.id) ids.add(String(f.properties.id));
    }
    if (!ids.size) return;
    const filter = ['in', ['get', 'id'], ['literal', [...ids]]] as never;
    if (!m.getLayer(LIT)) m.addLayer({ id: LIT, type: 'fill-extrusion', source, 'source-layer': 'buildings', filter,
      paint: { 'fill-extrusion-color': look.color, 'fill-extrusion-height': ['+', ['coalesce', ['get', 'h'], 12], 0.3] as never, 'fill-extrusion-opacity': Math.min(1, 0.85 * look.intensity + 0.1), 'fill-extrusion-vertical-gradient': true } }, before);
    else m.setFilter(LIT, filter);
  };
  idles.set(m, find);
  m.on('idle', find);
  find();
}
