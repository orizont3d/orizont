// The ring drawn on the map (core/ring-reveal.ts): the city, its neighbours lighting up, the county's outline, each
// neighbour's name at its point, from our own tiles of the ANCPI units (place source `admin`, layers `uat` and
// `county`) and the neighbours / points files.: each neighbour spreads from the border it shares with the city
// (`ring-bands`, cut by the distance from that border), the shared borders drawn with their width by length
// (`ring-borders`), the roads crossing the line (`ring-gates`), the stretches built on both sides pulsing
// (`ring-seamless`); all from pipeline/admin/ring_study.py. Opacities as feature state, set only when one changes. The
// style's hierarchy: the city warm with a thick outline, the neighbours a desaturated turquoise with a thin outline
// and a transparent fill, the county a secondary white-blue outline with a very faint fill.
import type { Map as MLMap } from 'maplibre-gl';
import type { Place } from '../core/types';
import { dataUrl } from '@orizont3d/data/data';
import { alongLine, bandAlpha, borderAlpha, lineUpTo, onRing, ringAlphas, ringCard, ringNow, ringOf, traceShare, type Neighbours, type UnitPoints } from '../core/ring-reveal';

const COUNTY_FILL = 'fx:ring-county-fill', COUNTY = 'fx:ring-county', BANDS = 'fx:ring-bands', LINE = 'fx:ring-line', BORDERS = 'fx:ring-borders',
  SEAM = 'fx:ring-seamless', CITY = 'fx:ring-city', CITY_LINE = 'fx:ring-city-line', CITY_GLOW = 'fx:ring-city-glow', TRACE = 'fx:ring-trace', GATES = 'fx:ring-gates', NAMES = 'fx:ring-names', MARK = 'fx:ring-marker', BLD = 'fx:ring-buildings', BLD_GHOST = 'fx:ring-buildings-ghost', CITY_MOD = 'fx:ring-city-modelled', CITY_MOD_GHOST = 'fx:ring-city-modelled-ghost';
/** The layers in their drawing order (the city's warm glow UNDER the shared borders, so it never tints
 *  them; the thin warm outline over them). */
export const RING_ORDER = [COUNTY_FILL, COUNTY, BANDS, LINE, CITY, CITY_GLOW, BORDERS, TRACE, SEAM, CITY_LINE, GATES, MARK, NAMES];
const ORDER = RING_ORDER;
/** A shared border's width by its km (at least BORDER_MIN_PX, so the shortest, Ciurila's 4.6 km or Tureni's 0.7 km,
 *  still shows its cyan on both sides of the city's outline), and the outline's own width. */
export const BORDER_MIN_PX = 6, BORDER_MAX_PX = 11, CITY_LINE_PX = 1.4;
/** The built-up border's red, 9 px, kept 1 px inside the cyan of the border it lies on. */
export const SEAM_PX = 9;
export const seamWidthPx = (borderKm: number) => Math.min(SEAM_PX, borderWidthPx(borderKm) - 1);
export const borderWidthPx = (km: number) => BORDER_MIN_PX + (BORDER_MAX_PX - BORDER_MIN_PX) * Math.min(1, Math.max(0, km / 24));
type FC = GeoJSON.FeatureCollection;
let data: { nb: Neighbours; pts: UnitPoints; city: FC | null; bandsOf: Map<string, number>; borders: FC | null; bands: FC | null; gates: FC | null; seamless: FC | null } | null = null;
/** The last opacities set (quantised): the states are set again only when one changes (E4.9). */
let lastSig = '';
let lastMark = '';
/** The feature states last set, so a pulse frame touches only what changed. */
const states = new Map<string, number>();
let loading: Promise<void> | null = null;
const json = (url?: string) => (url ? fetch(dataUrl(url)).then((r) => (r.ok ? r.json() : null)).catch(() => null) : Promise.resolve(null));
const load = (place: Place) => (loading ??= Promise.all(['admin-neighbours', 'admin-points', 'ring-city', 'ring-borders', 'ring-bands', 'ring-gates', 'ring-seamless'].map((k) => json(place.sources[k]?.url)))
  .then(([nb, pts, city, borders, bands, gates, seamless]) => {
    if (!nb || !pts) { loading = null; return; }
    // each neighbour's number of bands (one step from the border for all, so the far ones have more)
    const bandsOf = new Map<string, number>();
    for (const f of (bands as FC | null)?.features ?? []) bandsOf.set(String(f.properties?.siruta), Math.max(bandsOf.get(String(f.properties?.siruta)) ?? 0, Number(f.properties?.n) || 0));
    data = { nb, pts, city, bandsOf, borders, bands, gates, seamless };
  }));
/** The colours (night): the city's warm accent, the neighbours' turquoise, the county's white-blue, the gates by class,
 *  the built-up border's red.: the city a transparent amber, the warm light of a city at night, its
 *  outline one thin colour over the shared borders (their length only by their width, never by a change of colour). */
export const RING_COLOURS = { city: '#ffc463', cityLine: '#ffe0a3', ring: '#5fa9a3', border: '#8fe3d8', county: '#cfdcf0', names: '#ffffff', halo: '#0b1420', DN: '#ffd166', DJ: '#f4a259', street: '#c9d3da', seam: '#ff5d73' };
const C = RING_COLOURS;

/** The city's building layers as the module puts them in the style (map/style-layers.ts prefixes every module
 *  layer with `od:`; looking for 'cladiri-3d' found nothing, and the neighbours' buildings were never added). */
export const CITY_BUILDINGS = 'od:cladiri-3d', CITY_GHOSTS = ['od:cladiri-3d-ghost', 'od:cladiri-3d-ghost-edge'];
type RingMap = Pick<MLMap, 'getLayer' | 'getSource' | 'addSource' | 'addLayer' | 'getPaintProperty' | 'getLayoutProperty' | 'setLayoutProperty' | 'getFilter' | 'setFilter' | 'moveLayer' | 'getLayersOrder'>;
/** The ring's flat layers (the fills, the outlines, the borders) under the buildings, as the city's
 *  own streets are, so a fill never tints a building nor a line crosses it; the gates, the marker and the names stay on top. */
export const BORDERS_ID = BORDERS;
export const RING_FLAT = [COUNTY_FILL, COUNTY, BANDS, LINE, CITY, CITY_GLOW, BORDERS, TRACE, SEAM, CITY_LINE];
/** The ring's layers right under the city's buildings, in this order, after everything else the style puts there.
 *  Checked on every ring update against the style's real order (getLayersOrder), moved only when it is not so. */
export function placeRing(m: Pick<MLMap, 'getLayersOrder' | 'moveLayer' | 'getLayer'>) {
  if (!m.getLayer(CITY_BUILDINGS)) return;
  const want = [...RING_FLAT, BLD, BLD_GHOST, CITY_MOD, CITY_MOD_GHOST].filter((id) => m.getLayer(id));
  const order = m.getLayersOrder(), at = order.indexOf(CITY_BUILDINGS);
  if (want.every((id, i) => order[at - want.length + i] === id)) return;
  for (const id of want) m.moveLayer(id, CITY_BUILDINGS);
}
/** The ring's buildings in the colour most of the city's buildings have (most have no measured height:
 *  the city's colour for those), not its height ramp, so the modelled blocks never stand out by their colour. */
const majorityColour = (c: unknown) => (Array.isArray(c) && c[0] === 'case' && JSON.stringify(c[1]) === JSON.stringify(['==', ['get', 'h'], null]) ? c[2] : c);
/** What the city's layers had before the step changed them: the main layer's filter, the ghosts' visibility. */
const saved = { filter: undefined as unknown, applied: undefined as unknown, set: false, ghosts: new Map<string, string>() };
/** The neighbours' buildings (ring-buildings) and, on this story, the city's unknown heights at their modelled height
 *  (ring-city-modelled), in the city's own style, under its layers; `on` false hides them and gives the city's layers
 *  back what they had. Runs on every ring update, so a module change that rebuilds the city's layers is followed. */
export function ringBuildings(m: RingMap, place: Pick<Place, 'sources'>, on: boolean, url: (u: string) => string = dataUrl) {
  const city = !!m.getLayer(CITY_BUILDINGS);
  const show = on && city && !!place.sources['ring-buildings'];
  if (show && !m.getLayer(BLD)) {
    const keys = ['fill-extrusion-height', 'fill-extrusion-color', 'fill-extrusion-opacity', 'fill-extrusion-vertical-gradient'];
    const copy = (from: string, flat = false) => Object.fromEntries(keys.map((k) => [k, k === 'fill-extrusion-color' && flat ? majorityColour(m.getPaintProperty(from, k as never)) : m.getPaintProperty(from, k as never)]).filter(([, v]) => v !== undefined));
    const ghost = !!m.getLayer(CITY_GHOSTS[0]);
    const add = (src: string, url0: string, id: string, ghostId: string) => {
      if (!m.getSource(src)) m.addSource(src, { type: 'vector', url: `pmtiles://${url(url0)}` } as never);
      m.addLayer({ id, type: 'fill-extrusion', source: src, 'source-layer': 'buildings', minzoom: 12, ...(ghost ? { filter: ['!=', ['get', 'h'], null] } : {}), paint: copy(CITY_BUILDINGS, true) } as never, CITY_BUILDINGS);
      if (ghost) m.addLayer({ id: ghostId, type: 'fill-extrusion', source: src, 'source-layer': 'buildings', minzoom: 13, filter: ['==', ['get', 'h'], null], paint: copy(CITY_GHOSTS[0]) } as never, CITY_BUILDINGS);
    };
    add('ring-buildings', place.sources['ring-buildings']!.url, BLD, BLD_GHOST);
    if (place.sources['ring-city-modelled']) add('ring-city-modelled', place.sources['ring-city-modelled']!.url, CITY_MOD, CITY_MOD_GHOST);
  }
  for (const id of [BLD, BLD_GHOST, CITY_MOD, CITY_MOD_GHOST]) if (m.getLayer(id) && m.getLayoutProperty(id, 'visibility') !== (show ? 'visible' : 'none')) m.setLayoutProperty(id, 'visibility', show ? 'visible' : 'none');
  if (show) placeRing(m);
  if (!m.getLayer(CITY_MOD)) return;
  // The city's unknown heights: drawn by its main layer at a nominal height (ghosts off, the default) or by its ghosts;
  // while its modelled ones stand, the main layer keeps only the known heights and the ghosts are hidden.
  if (show) {
    // (a module change rebuilt the city's layer: its filter is the module's again, saved anew and narrowed again)
    const now = m.getFilter(CITY_BUILDINGS);
    if (!saved.set || JSON.stringify(now) !== JSON.stringify(saved.applied)) {
      saved.filter = now; saved.set = true;
      saved.applied = now ? ['all', now, ['!=', ['get', 'h'], null]] : ['!=', ['get', 'h'], null];
      m.setFilter(CITY_BUILDINGS, saved.applied as never);
    }
    for (const id of CITY_GHOSTS) if (m.getLayer(id) && !saved.ghosts.has(id)) { saved.ghosts.set(id, String(m.getLayoutProperty(id, 'visibility') ?? 'visible')); m.setLayoutProperty(id, 'visibility', 'none'); }
  } else restoreCity(m);
}
function restoreCity(m: RingMap) {
  if (saved.set && m.getLayer(CITY_BUILDINGS)) m.setFilter(CITY_BUILDINGS, (saved.filter ?? null) as never);
  saved.set = false; saved.filter = undefined; saved.applied = undefined;
  for (const [id, v] of saved.ghosts) if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', v as 'visible' | 'none');
  saved.ghosts.clear();
}

export function wireRing(m: MLMap, placeOf: () => Place | undefined) {
  const drawRing = (r: ReturnType<typeof ringNow>) => {
    const place = placeOf();
    if (!m.getStyle() || !place?.sources.admin) return;
    if (!r) { lastSig = ''; lastMark = ''; states.clear(); for (const id of [...ORDER, BLD, BLD_GHOST, CITY_MOD, CITY_MOD_GHOST]) if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', 'none'); ringBuildings(m, place, false); return; }
    // the data comes once; then the ring is drawn as it is now (a still frame, a cover, would otherwise stay empty)
    if (!data) { void load(place).then(() => { const now = ringNow(); if (now && data) drawRing(now); m.triggerRepaint(); }); return; }
    const ring = ringOf(r.look.city, data.nb, data.pts); if (!ring) return;
    const key = `${place.id}/admin-ring`;
    if (!m.getSource(key)) m.addSource(key, { type: 'vector', attribution: 'ANCPI administrative units, CC BY 4.0', url: `pmtiles://${dataUrl(place.sources.admin.url)}`, promoteId: { uat: 'siruta', county: 'county_code' } });
    const ids = ring.neighbours.map((n) => n.siruta);
    const st = (k: number) => ['*', ['coalesce', ['feature-state', 'a'], 0], k] as never;
    const gj = (id: string, fc: FC | null, promoteId?: string) => { if (!m.getSource(id)) m.addSource(id, { type: 'geojson', data: fc ?? { type: 'FeatureCollection', features: [] }, ...(promoteId ? { promoteId } : {}) }); };
    if (!m.getLayer(BANDS)) {
      // a new style (a theme or a module change rebuilt it): every state is set again
      states.clear(); lastSig = ''; lastMark = '';
      gj('ring-bands', data.bands, 'band'); gj('ring-borders', data.borders, 'siruta'); gj('ring-city', data.city); gj('ring-trace', null); gj('ring-gates', data.gates); gj('ring-seamless', data.seamless);
      m.addLayer({ id: COUNTY_FILL, type: 'fill', source: key, 'source-layer': 'county', filter: ['==', ['get', 'county_code'], ring.county], paint: { 'fill-color': C.county, 'fill-opacity': st(0.05) } });
      m.addLayer({ id: COUNTY, type: 'line', source: key, 'source-layer': 'county', filter: ['==', ['get', 'county_code'], ring.county], paint: { 'line-color': C.county, 'line-width': 1.6, 'line-dasharray': [3, 1.5], 'line-opacity': st(0.9) } });
      // The neighbour whose card is highlighted, in the cards' own accent (the chart's --accent-graphic)
      const accent = (typeof document !== 'undefined' && getComputedStyle(document.documentElement).getPropertyValue('--accent-graphic').trim()) || '#43d9cd';
      const hl = (base: string) => ['case', ['boolean', ['feature-state', 'hl'], false], accent, base] as never;
      m.addLayer({ id: BANDS, type: 'fill', source: 'ring-bands', paint: { 'fill-color': hl(C.ring), 'fill-opacity': st(0.34) } });
      m.addLayer({ id: LINE, type: 'line', source: key, 'source-layer': 'uat', filter: ['in', ['get', 'siruta'], ['literal', ids]], paint: { 'line-color': C.ring, 'line-width': 0.9, 'line-opacity': st(0.9) } });
      m.addLayer({ id: CITY, type: 'fill', source: key, 'source-layer': 'uat', filter: ['==', ['get', 'siruta'], ring.city], paint: { 'fill-color': C.city, 'fill-opacity': 0.1 } });
      // The outline from the same simplified line the shared borders are cut from (ring-city): the two never part.
      m.addLayer({ id: CITY_GLOW, type: 'line', source: 'ring-city', paint: { 'line-color': C.city, 'line-width': 7, 'line-blur': 5, 'line-opacity': 0.3 } });
      m.addLayer({ id: BORDERS, type: 'line', source: 'ring-borders', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': hl(C.border), 'line-width': ['interpolate', ['linear'], ['get', 'km'], 0, BORDER_MIN_PX, 24, BORDER_MAX_PX] as never, 'line-opacity': st(1) } });
      // The line drawn behind the marker, then the border itself once the marker has run it.
      m.addLayer({ id: TRACE, type: 'line', source: 'ring-trace', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': C.border, 'line-width': 7 } });
      m.addLayer({ id: SEAM, type: 'line', source: 'ring-seamless', layout: { 'line-cap': 'round' }, paint: { 'line-color': C.seam, 'line-width': ['min', SEAM_PX, ['-', ['interpolate', ['linear'], ['coalesce', ['get', 'border_km'], 24], 0, BORDER_MIN_PX, 24, BORDER_MAX_PX], 1]] as never, 'line-blur': 1, 'line-opacity': 0 } });
      m.addLayer({ id: CITY_LINE, type: 'line', source: 'ring-city', layout: { 'line-join': 'round' }, paint: { 'line-color': C.cityLine, 'line-width': CITY_LINE_PX } });
      m.addLayer({ id: GATES, type: 'circle', source: 'ring-gates', paint: {
        'circle-radius': ['match', ['get', 'cls'], 'DN', 6.5, 'DJ', 5, 3.4] as never, 'circle-color': ['match', ['get', 'cls'], 'DN', C.DN, 'DJ', C.DJ, C.street] as never,
        'circle-stroke-color': C.halo, 'circle-stroke-width': 1.2, 'circle-opacity': 0, 'circle-stroke-opacity': 0 } });
      m.addSource(MARK, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      m.addLayer({ id: MARK, type: 'circle', source: MARK, paint: { 'circle-radius': 7, 'circle-color': '#ffffff', 'circle-blur': 0.15, 'circle-stroke-color': C.border, 'circle-stroke-width': 3 } });
      m.addSource(NAMES, { type: 'geojson', promoteId: 'siruta', data: { type: 'FeatureCollection', features: ring.neighbours.map((n) => ({ type: 'Feature', properties: { siruta: n.siruta, name: n.name }, geometry: { type: 'Point', coordinates: [data!.pts[n.siruta][0], data!.pts[n.siruta][1]] } })) } });
      m.addLayer({ id: NAMES, type: 'symbol', source: NAMES, layout: { 'text-field': ['get', 'name'], 'text-size': 21, 'text-font': ['Noto Sans Regular'], 'text-allow-overlap': true, 'text-letter-spacing': 0.04 }, paint: { 'text-color': hl(C.names), 'text-halo-color': C.halo, 'text-halo-width': 2.4, 'text-halo-blur': 0.5, 'text-opacity': st(1) } });
    }
    // C: the marker along the focus neighbour's shared border, while its trace runs.
    const share = traceShare(r.look, r.into), focusLine = r.look.focus ? data.borders?.features.find((f) => f.properties?.siruta === r.look.focus) : undefined;
    const at = share !== null && share < 1 && focusLine ? alongLine((focusLine.geometry.type === 'MultiLineString' ? focusLine.geometry.coordinates : [(focusLine.geometry as GeoJSON.LineString).coordinates]) as number[][][], share) : null;
    const markKey = at ? at.map((x) => x.toFixed(6)).join(',') : '';
    if (markKey !== lastMark) {
      lastMark = markKey;
      (m.getSource(MARK) as import('maplibre-gl').GeoJSONSource).setData({ type: 'FeatureCollection', features: at ? [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: at } }] : [] });
      const part = at && focusLine ? lineUpTo((focusLine.geometry.type === 'MultiLineString' ? focusLine.geometry.coordinates : [(focusLine.geometry as GeoJSON.LineString).coordinates]) as number[][][], share!) : null;
      (m.getSource('ring-trace') as import('maplibre-gl').GeoJSONSource).setData({ type: 'FeatureCollection', features: part && part.length > 1 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: part } }] : [] });
    }
    // The neighbours' buildings and the city's modelled heights (ringBuildings above).
    ringBuildings(m, place, !!r.look.buildings);
    const a = ringAlphas(r.look, r.into, ids.length, ids);
    const q = (x: number) => Math.round(x * 32) / 32;
    const dim = r.look.dim ?? 1;
    const prog = a.progress.map(q), county = q(a.county), seam = q(a.seamless), gates = { DN: q(a.gates.DN), DJ: q(a.gates.DJ), street: q(a.gates.street) };
    const focusCard = ringCard();
    const sig = `${focusCard ?? ''}|${ring.city}|${share !== null ? (share >= 1 ? 1 : 0) : '-'}|${prog.join(',')}|${county}|${seam}|${gates.DN},${gates.DJ},${gates.street}|${r.look.borders}|${dim}`;
    if (sig === lastSig && m.getLayoutProperty(BANDS, 'visibility') === 'visible') return;
    lastSig = sig;
    for (const id of ORDER) m.setLayoutProperty(id, 'visibility', 'visible');
    // a card highlighted: its neighbour in the accent, the others a little dimmed
    const put = (source: string, id: string | number, v0: number, sourceLayer?: string, owner?: string) => {
      const on = !!focusCard && owner === focusCard, v = focusCard && owner && !on ? q(v0 * 0.55) : v0;
      const k = `${source}/${sourceLayer ?? ''}/${id}`, val = v + (on ? 1000 : 0); if (states.get(k) === val) return; states.set(k, val);
      m.setFeatureState({ source, id, ...(sourceLayer ? { sourceLayer } : {}) }, { a: v, hl: on });
    };
    ids.forEach((id, i) => {
      const p = prog[i], lit = q(a.neighbours[i]);
      put(key, id, lit, 'uat'); put(NAMES, id, lit, undefined, id);
      // The focus neighbour's border while its marker runs: only the trace (drawn behind the marker), whole once it has run.
      const traced = r.look.focus === id && share !== null;
      put('ring-borders', id, traced ? (share! >= 1 ? 1 : 0) : r.look.borders || r.look.focus === id ? q(borderAlpha(p)) : 0, undefined, id);
      const n = data!.bandsOf.get(id) ?? 0;
      for (let k = 0; k < n; k++) put('ring-bands', Number(id) * 100 + k, q(bandAlpha(p, k, n) * dim), undefined, id);
    });
    put(key, ring.county, county, 'county');
    m.setPaintProperty(SEAM, 'line-opacity', seam);
    const g = ['match', ['get', 'cls'], 'DN', gates.DN, 'DJ', gates.DJ, gates.street] as never;
    m.setPaintProperty(GATES, 'circle-opacity', g); m.setPaintProperty(GATES, 'circle-stroke-opacity', g);
  };
  onRing(drawRing);
}
