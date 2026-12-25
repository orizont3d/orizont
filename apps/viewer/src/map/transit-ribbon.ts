// The route as a glowing ribbon: one real public transport line of the place (OSM route relations in the transit
// tiles, by its `ref`) drawn on the ground as a wide soft glow and a bright core in a pink -> orange gradient along
// each piece, for the night clips; the city's own map unchanged. Off unless fx.routeRibbon names a line. In a clip
// whose camera travels the line (`along`, core/along.ts) the ribbon draws itself on the clip's clock
// (core/ribbon-draw.ts): its pieces read once from the archive around the line (so what is drawn never waits for the
// tiles in view), cut into bits measured on the camera's spine (core/route-draw.ts), the colour running along the
// journey; frame by frame only the filters move: the part travelled bright, the rest faint ahead, a soft head.
// Reduced motion and the live map: the whole ribbon at once. `dim` fades the other lines while it draws.
import { reapplyValley } from './valley';
import type { GeoJSONSource, Map as MLMap } from 'maplibre-gl';
import { PMTiles } from 'pmtiles';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { spineOf, type Spine } from '../core/along';
import { dataUrl } from '@orizont3d/data/data';
import { fxOf } from '../core/fx';
import { onRibbon, ribbonNow, type RibbonDraw } from '../core/ribbon-draw';
import { drawBits, drawFilters, offSpine } from '../core/route-draw';
import type { Place, Theme } from '../core/types';
import { addSource } from './style-layers';

const SRC = 'fx:transit-ribbon', GLOW = 'fx:transit-ribbon-glow', CASING = 'fx:transit-ribbon-casing', CORE = 'fx:transit-ribbon-core';
const HEADS = 'fx:transit-ribbon-heads', AHEAD = 'fx:transit-ribbon-ahead', HEAD = 'fx:transit-ribbon-head', DOT = 'fx:transit-ribbon-dot';
const BIT = 20;
const idles = new WeakMap<MLMap, () => void>();
/** The call that built the ribbon last (a slower archive read for an older one is dropped). */
const builds = new WeakMap<MLMap, object>();
/** The other lines' opacities before `dim` (put back when the ribbon stops drawing). */
const dimmed = new WeakMap<MLMap, Map<string, unknown>>();
const OTHERS = ['od:transport-halo', 'od:transport-casing', 'od:transport'];

type Pt = [number, number];
const tileOf = (lng: number, lat: number, z: number): [number, number] => {
  const n = 2 ** z, r = (lat * Math.PI) / 180;
  return [Math.floor(((lng + 180) / 360) * n), Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n)];
};
/** The line `ref`'s pieces in the archive, every tile around the spine (300 m out) at zoom 14 or the archive's finest. */
const pieces = new Map<string, Promise<Pt[][]>>();
function piecesAround(url: string, ref: string, s: Spine): Promise<Pt[][]> {
  const key = `${url}|${ref}|${s.pts[0].join()}|${s.pts[s.pts.length - 1].join()}`;
  if (!pieces.has(key)) pieces.set(key, (async () => {
    try {
      const pm = new PMTiles(dataUrl(url)), z = Math.min(14, (await pm.getHeader()).maxZoom);
      const lngs = s.pts.map((p) => p[0]), lats = s.pts.map((p) => p[1]), dLat = 300 / 111320, dLng = dLat / Math.cos((lats[0] * Math.PI) / 180);
      const [x0, y0] = tileOf(Math.min(...lngs) - dLng, Math.max(...lats) + dLat, z), [x1, y1] = tileOf(Math.max(...lngs) + dLng, Math.min(...lats) - dLat, z);
      const out: Pt[][] = [];
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
        const t = await pm.getZxy(z, x, y);
        const l = t?.data ? new VectorTile(new PbfReader(new Uint8Array(t.data))).layers.lines : undefined;
        for (let i = 0; l && i < l.length; i++) {
          const f = l.feature(i);
          if (String(f.properties.ref ?? '') !== ref) continue;
          const g = f.toGeoJSON(x, y, z).geometry;
          out.push(...((g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []) as Pt[][]));
        }
      }
      return out;
    } catch {
      return [];
    }
  })());
  return pieces.get(key)!;
}

function undim(m: MLMap) {
  const was = dimmed.get(m);
  if (!was) return;
  for (const [id, v] of was) if (m.getLayer(id)) m.setPaintProperty(id, 'line-opacity', v as never);
  dimmed.delete(m);
}
function dim(m: MLMap, k: number) {
  if (k >= 1 || dimmed.has(m)) return;
  const was = new Map<string, unknown>();
  for (const id of OTHERS) if (m.getLayer(id)) { const v = m.getPaintProperty(id, 'line-opacity'); was.set(id, v); m.setPaintProperty(id, 'line-opacity', ['*', k, v ?? 1] as never); }
  dimmed.set(m, was);
}

export function setTransitRibbon(m: MLMap, place: Place, theme: Theme, before?: string): Promise<void> | void {
  const look = fxOf(theme).routeRibbon;
  for (const id of [DOT, HEAD, AHEAD, GLOW, CASING, CORE]) if (m.getLayer(id)) m.removeLayer(id);
  for (const id of [SRC, HEADS]) if (m.getSource(id)) m.removeSource(id);
  const old = idles.get(m);
  if (old) { m.off('idle', old); idles.delete(m); }
  onRibbon(null);
  undim(m);
  const build = {};
  builds.set(m, build);
  // `walk` draws the step's own computed route (`along.line`, a walk to a doctor), not a transit line.
  const walk = !!(look as { walk?: boolean }).walk;
  if (!look.enabled || (!walk && (!look.ref || !place.sources.transit))) return;
  if (!walk) addSource(m, place, 'transit');
  const draw = ribbonNow();
  // A walk has no line in the tiles: the live map shows nothing until a clip draws it.
  if (walk && !draw) { onRibbon((d) => { if (d) void setTransitRibbon(m, place, theme, before); }); return; }
  const round = { 'line-cap': 'round', 'line-join': 'round' } as const;
  const width = (a: number, b: number) => ['interpolate', ['linear'], ['zoom'], 12, a, 17, b] as never;
  m.addSource(SRC, { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, lineMetrics: true });
  if (!draw) {
    // The live map: the whole line, the gradient along each piece, filled from the tiles in view.
    const gradient = ['interpolate', ['linear'], ['line-progress'], 0, look.from, 1, look.to] as never;
    m.addLayer({ id: GLOW, type: 'line', source: SRC, layout: round, paint: { 'line-gradient': gradient, 'line-width': width(10, 40), 'line-blur': width(8, 30), 'line-opacity': 0.45 } }, before);
    // A casing in the paper's colour between the glow and the core, so the line reads over the map.
    m.addLayer({ id: CASING, type: 'line', source: SRC, layout: round, paint: { 'line-color': theme.palette.bg, 'line-width': width(4.5, 11), 'line-opacity': 0.8 } }, before);
    m.addLayer({ id: CORE, type: 'line', source: SRC, layout: round, paint: { 'line-gradient': gradient, 'line-width': width(2.5, 8), 'line-opacity': 0.95 } }, before);
    let lastLines = '';
    const fill = () => {
      const key = `${place.id}/transit`;
      if (!m.getSource(key)) return;
      const feats = m.querySourceFeatures(key, { sourceLayer: 'lines', filter: ['==', ['to-string', ['get', 'ref']], look.ref] as never });
      const lines = feats.flatMap((f) => (f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : []));
      // Only when the lines changed; the same data set again on every idle
      // loads the source again, which ends the idle (core/idle-loops.test.ts)
      const sig = JSON.stringify(lines);
      if (sig === lastLines) return;
      lastLines = sig;
      (m.getSource(SRC) as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: lines.map((c) => ({ type: 'Feature', geometry: { type: 'LineString', coordinates: c }, properties: {} })) });
    };
    idles.set(m, fill);
    m.on('idle', fill);
    fill();
    reapplyValley(m);
    // A clip that starts driving it after the look came: drawn again on the clip's line.
    onRibbon((d) => { if (d) void setTransitRibbon(m, place, theme, before); });
    return;
  }
  // The clip: the colour by the share of the journey, the bits filtered by the head's progress.
  const colour = ['interpolate', ['linear'], ['get', 'm'], 0, look.from, 1, look.to] as never;
  m.addSource(HEADS, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  m.addLayer({ id: AHEAD, type: 'line', source: SRC, layout: round, paint: { 'line-color': colour, 'line-width': width(2, 6), 'line-opacity': look.ahead } }, before);
  m.addLayer({ id: GLOW, type: 'line', source: SRC, layout: round, paint: { 'line-color': colour, 'line-width': width(10, 40), 'line-blur': width(8, 30), 'line-opacity': 0.45 } }, before);
  m.addLayer({ id: CASING, type: 'line', source: SRC, layout: round, paint: { 'line-color': theme.palette.bg, 'line-width': width(4.5, 11), 'line-opacity': 0.8 } }, before);
  m.addLayer({ id: CORE, type: 'line', source: SRC, layout: round, paint: { 'line-color': colour, 'line-width': width(2.5, 8), 'line-opacity': 0.95 } }, before);
  // The soft head: the last metres drawn, wider and blurred, white-hot over the colour; and its glow.
  // The head's long blurred tail read as a tail; `head` 0 = the dot alone.
  if (look.head > 0) m.addLayer({ id: HEAD, type: 'line', source: SRC, layout: round, paint: { 'line-color': '#fff4e0', 'line-width': width(6, 18), 'line-blur': width(4, 12), 'line-opacity': 0.75 } }, before);
  m.addLayer({ id: DOT, type: 'circle', source: HEADS, paint: { 'circle-color': '#fff4e0', 'circle-radius': width(9, 30), 'circle-blur': 1, 'circle-opacity': 0.6, 'circle-pitch-alignment': 'map' } }, before);
  const line = draw.line, s = spineOf(line);
  const headShare = look.head / Math.max(1, s.length), bitShare = BIT / Math.max(1, s.length);
  const show = (d: RibbonDraw | null) => {
    if (!m.getLayer(CORE)) return;
    // Another line: built again on it. No clip any more: the whole ribbon.
    if (d && d.line !== line) { void setTransitRibbon(m, place, theme, before); return; }
    const k = d ? d.k : null;
    const f = drawFilters(k, headShare, bitShare);
    m.setFilter(AHEAD, f.ahead as never); if (m.getLayer(HEAD)) m.setFilter(HEAD, f.head as never); m.setFilter(DOT, f.dot as never);
    for (const id of [GLOW, CASING, CORE]) m.setFilter(id, f.done as never);
    if (k !== null && k < 1) dim(m, look.dim); else undim(m);
  };
  onRibbon(show);
  show(draw);
  reapplyValley(m);
  return (walk ? Promise.resolve([line as Pt[]]) : piecesAround(place.sources.transit!.url, look.ref, s)).then((lines) => {
    if (builds.get(m) !== build || !m.getSource(SRC)) return;
    const off = offSpine(s, lines);
    // A line drawn by hand (`along.draft`), or the route moved since it was read: say so (npm run check-console).
    if (lines.length && off > 150) console.warn(`transit-ribbon: line ${look.ref} runs up to ${Math.round(off)} m off the camera's line; run npm run route-line`);
    if (!lines.length) console.warn(`transit-ribbon: no line ${look.ref} in ${place.sources.transit!.url}`);
    const { bits, heads } = drawBits(s, lines, BIT);
    (m.getSource(SRC) as GeoJSONSource).setData({ type: 'FeatureCollection', features: bits });
    (m.getSource(HEADS) as GeoJSONSource).setData({ type: 'FeatureCollection', features: heads });
  });
}
