// Lit shop fronts: at night the ground floor of each building that holds an OSM shop, cafe, restaurant or bar glows
// warm as a shop window band (the first ~4 m of the building, drawn over the city's extrusion); every other building
// keeps its dark ground floor. Found under the shops' points in view when the map rests; off unless fx.shopFronts is
// on.
import type { Map as MLMap } from 'maplibre-gl';
import { dataUrl as sourceUrl } from '@orizont3d/data/data';
import { fxOf } from '../core/fx';
import { discFromFx, inDisc } from '../core/disc-clip';
import type { Place, Theme } from '../core/types';
import { BUILDING_LAYERS } from './building-pick';

const LAYER = 'fx:shop-fronts';
const idles = new WeakMap<MLMap, () => void>();
const cache = new Map<string, [number, number][]>();

export async function setShopFronts(m: MLMap, place: Place, theme: Theme, night: number) {
  const look = fxOf(theme).shopFronts;
  const old = idles.get(m);
  if (old) { m.off('idle', old); idles.delete(m); }
  if (!look.enabled || !place.sources.shops || night < 0.3) { if (m.getLayer(LAYER)) m.removeLayer(LAYER); return; }
  let pts = cache.get(place.id);
  if (!pts) {
    const fc = await fetch(sourceUrl(place.sources.shops.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null) as { features: { geometry: { coordinates: [number, number] } }[] } | null;
    pts = fc?.features.map((f) => f.geometry.coordinates) ?? [];
    cache.set(place.id, pts);
  }
  const source = `${place.id}/buildings`;
  const list = pts;
  const find = () => {
    if (!m.getSource(source) || m.getZoom() < 15) return;
    const layers = BUILDING_LAYERS.filter((l) => m.getLayer(l));
    if (!layers.length) return;
    const b = m.getBounds(), ids = new Set<string>();
    const disc = discFromFx(fxOf(theme));
    for (const at of list) {
      if (!b.contains(at) || !inDisc(disc, at[0], at[1])) continue;
      const p = m.project(at);
      for (const f of m.queryRenderedFeatures([[p.x - 2, p.y - 2], [p.x + 2, p.y + 2]], { layers })) if (f.properties?.id) ids.add(String(f.properties.id));
    }
    const filter = ['in', ['get', 'id'], ['literal', [...ids]]] as never;
    if (!m.getLayer(LAYER)) m.addLayer({ id: LAYER, type: 'fill-extrusion', source, 'source-layer': 'buildings', filter,
      paint: { 'fill-extrusion-color': look.color, 'fill-extrusion-base': 0.3, 'fill-extrusion-height': ['min', ['coalesce', ['get', 'h'], 4], 4] as never, 'fill-extrusion-opacity': 0.95, 'fill-extrusion-vertical-gradient': false } });
    else m.setFilter(LAYER, filter);
  };
  idles.set(m, find);
  m.on('idle', find);
  find();
}
