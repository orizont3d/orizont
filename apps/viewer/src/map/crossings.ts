// Zebra crossings on the map: when the map rests at street zoom, each marked OSM crossing in view finds the basemap
// road under it, and its stripes are laid across that road; a flat white fill under the buildings. Off unless
// fx.crossings is on.
import type { GeoJSONSource, Map as MLMap } from 'maplibre-gl';
import { dataUrl as sourceUrl } from '@orizont3d/data/data';
import { fxOf } from '../core/fx';
import { discFromFx, inDisc } from '../core/disc-clip';
import { zebraStripes } from '../core/zebra';
import type { Place, Theme } from '../core/types';

const SRC = 'fx:crossings', LAYER = 'fx:crossings';
const idles = new WeakMap<MLMap, () => void>();
const MIN_ZOOM = 17;

export async function setCrossings(m: MLMap, place: Place, theme: Theme) {
  const on = fxOf(theme).crossings;
  if (m.getLayer(LAYER)) m.removeLayer(LAYER);
  if (m.getSource(SRC)) m.removeSource(SRC);
  const old = idles.get(m);
  if (old) { m.off('idle', old); idles.delete(m); }
  if (!on || !place.sources.crossings) return;
  const disc = discFromFx(fxOf(theme));
  const fc = await fetch(sourceUrl(place.sources.crossings.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null) as { features: { geometry: { coordinates: [number, number] } }[] } | null;
  if (!fc?.features.length || !m.getStyle() || m.getSource(SRC)) return;
  m.addSource(SRC, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  const extr = m.getStyle().layers.find((l) => l.type === 'fill-extrusion')?.id;
  m.addLayer({ id: LAYER, type: 'fill', source: SRC, minzoom: MIN_ZOOM, paint: { 'fill-color': '#f4f4f0', 'fill-opacity': 0.85 } }, extr);
  let lastKey = '';
  const draw = () => {
    if (m.getZoom() < MIN_ZOOM) return;
    const b = m.getBounds();
    const roads = m.getStyle().layers.filter((l) => l.type === 'line' && /^highway_(major|minor|motorway)/.test(l.id)).map((l) => l.id);
    const feats: GeoJSON.Feature[] = [];
    for (const f of fc.features) {
      const [lng, lat] = f.geometry.coordinates;
      if (!b.contains([lng, lat]) || feats.length > 6000 || !inDisc(disc, lng, lat)) continue;
      const p = m.project([lng, lat]);
      // The road under the node: the closest segment of a basemap road in a small box round it.
      let best = Infinity, bearing: number | null = null;
      for (const r of m.queryRenderedFeatures([[p.x - 6, p.y - 6], [p.x + 6, p.y + 6]], { layers: roads })) {
        const lines = r.geometry.type === 'LineString' ? [r.geometry.coordinates] : r.geometry.type === 'MultiLineString' ? r.geometry.coordinates : [];
        for (const ln of lines) for (let i = 1; i < ln.length; i++) {
          const a = m.project(ln[i - 1] as [number, number]), c = m.project(ln[i] as [number, number]);
          const dx = c.x - a.x, dy = c.y - a.y, L2 = dx * dx + dy * dy || 1;
          const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2));
          const d = (a.x + t * dx - p.x) ** 2 + (a.y + t * dy - p.y) ** 2;
          if (d < best) {
            best = d;
            const k = Math.cos((lat * Math.PI) / 180);
            bearing = (Math.atan2((ln[i][0] - ln[i - 1][0]) * k, ln[i][1] - ln[i - 1][1]) * 180) / Math.PI;
          }
        }
      }
      if (bearing === null) continue;
      for (const poly of zebraStripes(lng, lat, bearing)) feats.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: poly }, properties: {} });
    }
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
