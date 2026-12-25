// Helipads on the map: when the map rests, each OSM helipad in view finds the building under it (its height `h`)
// and gets a thin white ring extruded just above that roof, or on the ground without one.
import type { GeoJSONSource, Map as MLMap } from 'maplibre-gl';
import { fxOf } from '../core/fx';
import { ringPolygon } from '../core/helipads';
import type { Place, Theme } from '../core/types';
import { dataUrl as sourceUrl } from '@orizont3d/data/data';
import { BUILDING_LAYERS } from './building-pick';

const SRC = 'fx:helipads', LAYER = 'fx:helipads';
const idles = new WeakMap<MLMap, () => void>();

export async function setHelipads(m: MLMap, place: Place, theme: Theme) {
  const look = fxOf(theme).helipads;
  if (m.getLayer(LAYER)) m.removeLayer(LAYER);
  if (m.getSource(SRC)) m.removeSource(SRC);
  const old = idles.get(m);
  if (old) { m.off('idle', old); idles.delete(m); }
  if (!look.enabled || !place.sources.helipads) return;
  const fc = await fetch(sourceUrl(place.sources.helipads.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null) as { features: { geometry: { coordinates: [number, number] } }[] } | null;
  if (!fc?.features.length || !m.getStyle() || m.getSource(SRC)) return;
  m.addSource(SRC, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  m.addLayer({ id: LAYER, type: 'fill-extrusion', source: SRC, minzoom: 14, paint: { 'fill-extrusion-color': look.color, 'fill-extrusion-base': ['get', 'base'] as never, 'fill-extrusion-height': ['get', 'top'] as never, 'fill-extrusion-opacity': 1 } });
  let lastKey = '';
  const draw = () => {
    const b = m.getBounds();
    const layers = BUILDING_LAYERS.filter((l) => m.getLayer(l));
    const feats = fc.features.filter((f) => b.contains(f.geometry.coordinates)).map((f) => {
      const [lng, lat] = f.geometry.coordinates;
      const p = m.project([lng, lat]);
      const under = layers.length ? m.queryRenderedFeatures([[p.x - 2, p.y - 2], [p.x + 2, p.y + 2]], { layers })[0] : undefined;
      const roof = Number(under?.properties?.h ?? 0) || 0;
      return { type: 'Feature' as const, geometry: { type: 'Polygon' as const, coordinates: ringPolygon(lng, lat, look.radius, look.radius - 0.8) }, properties: { base: roof + 0.15, top: roof + 0.35 } };
    });
    // Only when the features changed; setting the same data again on every
    // `idle` loads the source again, which ends the idle, which draws again: the map never rested
    const key = JSON.stringify(feats);
    if (key === lastKey) return;
    lastKey = key;
    (m.getSource(SRC) as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: feats });
  };
  idles.set(m, draw);
  m.on('idle', draw);
  draw();
}
