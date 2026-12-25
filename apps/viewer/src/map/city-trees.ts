// One draw per tile per layer, nothing on the CPU per tree. The crown a disc on the ground, its radius in metres from
// the treetop's height (the canopy's `h`, else 9 m), never under `minPx`; light green by day, muted at night (a dark
// theme). Where the step draws its own 3D trees (fx.streetTrees: the same data points as procedural trees, plus the
// illustrative rows) the discs give way within that circle, so no tree is drawn twice and none is lost. Nothing
// illustrative here.
import type { ExpressionSpecification, LayerSpecification, Map as MLMap } from 'maplibre-gl';
import { streetTreesLook } from '../core/ez-trees';
import type { Place, Theme } from '../core/types';
import { addSource } from './style-layers';
import { OBJECT_MIN_ZOOM } from '../core/detail-level';
import { sourceLook } from '../core/layer-cascade/global-sources';

export const CITY_TREES = { enabled: false, color: '#9ccf5a', nightColor: '#4f7a45', opacity: 0.85, nightOpacity: 0.5, crown: 0.3, minPx: 0.9 };
export type CityTreesLook = typeof CITY_TREES;
const IDS = ['fx:city-trees-canopy', 'fx:city-trees-osm'];

/** A circle of `metres` round [lng, lat] as a polygon of `n` sides inscribed (a point just inside the circle may sit
 *  outside it: drawn by both layers, never by neither). */
export function circlePolygon(c: [number, number], metres: number, n = 64): { type: 'Polygon'; coordinates: [number, number][][] } {
  const kx = 1 / (111320 * Math.cos((c[1] * Math.PI) / 180)), ring: [number, number][] = [];
  for (let i = 0; i <= n; i++) { const a = (i / n) * 2 * Math.PI; ring.push([c[0] + Math.cos(a) * metres * kx, c[1] + (Math.sin(a) * metres) / 110540]); }
  return { type: 'Polygon', coordinates: [ring] };
}

/** The two layers (pure): `src` the place's source keys, `lat` for metres to pixels, `exclude` the 3D trees' circle,
 *  `canopyK` the canopy's step. */
export function cityTreeLayers(look: CityTreesLook, dark: boolean, src: { osm?: string; canopy?: string }, lat: number, exclude?: { centre: [number, number]; radius: number }, canopyK = 1): LayerSpecification[] {
  // pixels per metre at zoom z: 2^z / (156543.03 cos(lat))
  const k = 1 / (156543.03 * Math.cos((lat * Math.PI) / 180));
  const r = ['*', look.crown, ['coalesce', ['to-number', ['get', 'h']], 9]];
  const radius = ['interpolate', ['exponential', 2], ['zoom'], 10, ['max', look.minPx, ['*', r, 2 ** 10 * k]], 22, ['max', look.minPx, ['*', r, 2 ** 22 * k]]] as unknown as ExpressionSpecification;
  const filter = exclude ? (['!', ['within', circlePolygon(exclude.centre, exclude.radius)]] as unknown as ExpressionSpecification) : undefined;
  const paint = { 'circle-color': dark ? look.nightColor : look.color, 'circle-opacity': dark ? look.nightOpacity : look.opacity, 'circle-radius': radius, 'circle-blur': 0.35, 'circle-pitch-alignment': 'map' as const, 'circle-pitch-scale': 'map' as const };
  const out: LayerSpecification[] = [];
  // Single trees only from OBJECT_MIN_ZOOM; under it the woods are their areas
  // The data colour stays; only the opacity says the step (a circle has no dashed outline in MapLibre).
  const canopyPaint = canopyK === 1 ? paint : { ...paint, 'circle-opacity': paint['circle-opacity'] * canopyK };
  if (src.canopy) out.push({ id: IDS[0], type: 'circle', source: src.canopy, 'source-layer': 'trees', minzoom: OBJECT_MIN_ZOOM, paint: canopyPaint, ...(filter ? { filter } : {}) });
  if (src.osm) out.push({ id: IDS[1], type: 'circle', source: src.osm, 'source-layer': 'trees', minzoom: OBJECT_MIN_ZOOM, paint, ...(filter ? { filter } : {}) });
  return out;
}

export function setCityTrees(m: MLMap, place: Place, theme: Theme) {
  const fx = theme.fx as Record<string, unknown> | undefined;
  const look = { ...CITY_TREES, ...((fx?.cityTrees ?? {}) as Partial<CityTreesLook>) };
  if (!look.enabled) { for (const id of IDS) if (m.getLayer(id)) m.removeLayer(id); return; }
  // The urls are the place's, or on the map's copy of a place without its own trees the cascade's (resolveLayer().url,
  // core/layer-cascade/global-sources.ts): never a path built here.
  const osm = place.sources.trees ? `${place.id}/trees` : undefined, canopy = place.sources['trees-canopy'] ? `${place.id}/trees-canopy` : undefined;
  if (osm) addSource(m, place, 'trees');
  if (canopy) addSource(m, place, 'trees-canopy');
  const st = streetTreesLook(fx);
  const before = m.getLayer('od:cladiri-3d-contact') ? 'od:cladiri-3d-contact' : m.getLayer('od:cladiri-3d') ? 'od:cladiri-3d' : undefined;
  const lat = place.center?.[1] ?? m.getCenter().lat;
  const want = cityTreeLayers(look, theme.mode === 'dark', { osm: osm && m.getSource(osm) ? osm : undefined, canopy: canopy && m.getSource(canopy) ? canopy : undefined }, lat, st.enabled ? { centre: st.centre, radius: st.radius } : undefined, sourceLook(place, { source: 'trees-canopy' })?.k ?? 1);
  for (const id of IDS) if (m.getLayer(id) && !want.some((l) => l.id === id)) m.removeLayer(id);
  // A layer already there takes the step's paint and filter in
  // place, instead of being removed and added again (its tiles laid out anew on every step).
  for (const l of want) {
    const was = m.getLayer(l.id) as { source?: string } | undefined;
    if (was && was.source === (l as { source?: string }).source) {
      for (const [k, v] of Object.entries((l as { paint?: Record<string, unknown> }).paint ?? {})) m.setPaintProperty(l.id, k as never, v as never);
      m.setFilter(l.id, (l as { filter?: never }).filter ?? null);
      continue;
    }
    if (was) m.removeLayer(l.id);
    m.addLayer(l, before);
  }
}
