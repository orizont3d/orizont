// Shop signs (finish F21): while fx.shopSigns is on (the street detail level) and the view is close (zoom 16.5 up),
// the named OSM shops in view (the 80 nearest the centre) get their name on the wall of the building they stand in.
// The building is the one rendered under the shop's point; a shop outside every building gets no sign.
import type { Map as MLMap } from 'maplibre-gl';
import { dataUrl } from '@orizont3d/data/data';
import { fxOf } from '../core/fx';
import { discFromFx, inDisc } from '../core/disc-clip';
import type { Place, Theme } from '../core/types';
import { BUILDING_LAYERS } from './building-pick';
import { firstLabel } from './streets';

const ID = 'three:shop-signs';
const idles = new WeakMap<MLMap, () => void>();
const keys = new WeakMap<MLMap, string>();
const named = new Map<string, { at: [number, number]; name: string }[]>();
const layers = new WeakMap<MLMap, import('../three/shop-signs-layer').ShopSignsLayer>();

export async function setShopSigns(m: MLMap, place: Place, theme: Theme) {
  const look = fxOf(theme).shopSigns;
  // Called with every change of the clock (applyTime): nothing to do while the place, theme and look are the same.
  const key = `${place.id}|${theme.id}|${JSON.stringify(look)}`;
  if (look.enabled && keys.get(m) === key && m.getLayer(ID)) return;
  keys.set(m, key);
  const old = idles.get(m);
  if (old) { m.off('idle', old); idles.delete(m); }
  if (!look.enabled || !place.sources.shops) { if (m.getLayer(ID)) m.removeLayer(ID); layers.delete(m); return; }
  let list = named.get(place.id);
  if (!list) {
    const fc = await fetch(dataUrl(place.sources.shops.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null) as { features: { geometry: { coordinates: [number, number] }; properties: { name?: string } }[] } | null;
    list = (fc?.features ?? []).filter((f) => f.properties?.name).map((f) => ({ at: f.geometry.coordinates, name: f.properties.name! }));
    named.set(place.id, list);
  }
  const { ShopSignsLayer } = await import('../three/shop-signs-layer');
  if (!m.getStyle()) return;
  // A new style drops custom layers: a layer no longer on the map is made again.
  let layer = m.getLayer(ID) ? layers.get(m) : undefined;
  if (!layer) { layer = new ShopSignsLayer(look.board || theme.palette.bg, look.ink || theme.palette.ink); m.addLayer(layer, firstLabel(m)); layers.set(m, layer); }
  const all = list, signs = layer;
  const find = () => {
    if (m.getZoom() < look.minZoom) { signs.set([0, 0], []); return; }
    const under = BUILDING_LAYERS.filter((l) => m.getLayer(l));
    const b = m.getBounds(), c = m.getCenter();
    const disc = discFromFx(fxOf(theme));
    const near = all.filter((s) => b.contains(s.at) && inDisc(disc, s.at[0], s.at[1])).sort((p, q) => Math.hypot(p.at[0] - c.lng, p.at[1] - c.lat) - Math.hypot(q.at[0] - c.lng, q.at[1] - c.lat)).slice(0, 80);
    const out = [];
    for (const s of near) {
      const p = m.project(s.at);
      const f = under.length ? m.queryRenderedFeatures([p.x, p.y], { layers: under })[0] : undefined;
      const g = f?.geometry;
      const ring = g?.type === 'Polygon' ? g.coordinates[0] : g?.type === 'MultiPolygon' ? g.coordinates[0][0] : null;
      if (ring) out.push({ name: s.name, at: s.at, ring: ring as [number, number][] });
    }
    signs.set([c.lng, c.lat], out);
  };
  idles.set(m, find);
  m.on('idle', find);
  find();
}
