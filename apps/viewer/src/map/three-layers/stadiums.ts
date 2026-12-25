import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';
import { dataUrl as sourceUrl } from '@orizont3d/data/data';
import { idsUnder, stadiumsOf, type StadiumFootprint } from '../../core/stadium';

type StadiumsFile = { features: { geometry: { type: string; coordinates: [number, number][][] }; properties: StadiumFootprint }[] };

/** The buildings under the stadiums' footprints, out of the buildings layer while the models stand in their place
 *  (found among the loaded tiles' buildings by their first vertex; looked for again as tiles come in, and the filter
 *  put back when the style rebuilds the layer). */
const hidden = new WeakMap<MLMap, { rings: [number, number][][]; ids: string[]; apply: () => void }>();
const LAYERS = ['od:cladiri-3d', 'od:cladiri-3d-glow', 'od:cladiri-3d-parts'];
function hideUnder(m: MLMap, rings: [number, number][][]) {
  const was = hidden.get(m);
  if (was) { m.off('idle', was.apply); m.off('styledata', was.apply); hidden.delete(m); }
  if (!rings.length) {
    if (was?.ids.length) for (const id of LAYERS) if (m.getLayer(id)) { const f = m.getFilter(id) as unknown[] | undefined; if (Array.isArray(f) && f[0] === 'all' && JSON.stringify(f[f.length - 1]).includes(was.ids[0])) m.setFilter(id, (f.length === 3 ? f[1] : f.slice(0, -1)) as never); else if (f && JSON.stringify(f).includes(was.ids[0]) && f[0] === '!') m.setFilter(id, null); }
    return;
  }
  const state = { rings, ids: [] as string[], apply: () => {
    if (!m.getStyle() || !m.getSource('buildings')) return;
    const found = idsUnder(m.querySourceFeatures('buildings', { sourceLayer: 'buildings' }).flatMap((f) => {
      const g = f.geometry as { type: string; coordinates: unknown };
      const at = g.type === 'Polygon' ? (g.coordinates as [number, number][][])[0]?.[0] : g.type === 'MultiPolygon' ? (g.coordinates as [number, number][][][])[0]?.[0]?.[0] : undefined;
      return at && f.properties?.id != null ? [{ id: String(f.properties.id), at }] : [];
    }), rings);
    for (const id of found) if (!state.ids.includes(id)) state.ids.push(id);
    if (!state.ids.length) return;
    const out = ['!', ['in', ['get', 'id'], ['literal', state.ids]]];
    for (const id of LAYERS) {
      if (!m.getLayer(id)) continue;
      const f = m.getFilter(id) as unknown[] | undefined;
      if (JSON.stringify(f ?? null).includes(JSON.stringify(state.ids))) continue;
      // Our own earlier, shorter list is replaced, not stacked.
      const mine = (x: unknown) => Array.isArray(x) && x[0] === '!' && JSON.stringify(x).includes(`"${state.ids[0]}"`);
      const rest = Array.isArray(f) && f[0] === 'all' ? f.slice(1).filter((x) => !mine(x)) : f && !mine(f) ? [f] : [];
      m.setFilter(id, (rest.length ? ['all', ...rest, out] : out) as never);
    }
  } };
  hidden.set(m, state);
  m.on('idle', state.apply); m.on('styledata', state.apply);
  state.apply();
}

/** The stadiums: while fx.stadiums is on and the place has its stadiums file (the pipeline's
 *  `stadiums` step: OSM footprints with their axis and sizes). */
export const stadiumsOfMap = new WeakMap<MLMap, import('../../three/stadiums-layer').StadiumsLayer>();
const files = new Map<string, Promise<StadiumsFile | null>>();
export async function setStadiums(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = fxOf(theme).stadiums;
  const src = place.sources.stadiums;
  const has = stadiumsOfMap.get(m);
  if (!look.enabled || !src) { if (has && m.getLayer('three:stadiums')) m.removeLayer('three:stadiums'); stadiumsOfMap.delete(m); hideUnder(m, []); return; }
  if (!files.has(src.url)) files.set(src.url, fetch(sourceUrl(src.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  const fc = await files.get(src.url)!;
  const list = stadiumsOf(fc);
  if (!fc || !list.length || !m.getStyle()) return;
  hideUnder(m, look.hideBuildings ? fc.features.filter((f) => f.geometry?.type === 'Polygon' && list.includes(f.properties)).map((f) => f.geometry.coordinates[0]) : []);
  if (has) { has.setLook(look); if (!m.getLayer('three:stadiums')) m.addLayer(has, before); return; }
  if (stadiumsOfMap.get(m)) return;
  const { StadiumsLayer } = await import('../../three/stadiums-layer');
  if (stadiumsOfMap.get(m) || !m.getStyle()) return;
  const layer = new StadiumsLayer(list, look);
  m.addLayer(layer, before);
  stadiumsOfMap.set(m, layer);
}
