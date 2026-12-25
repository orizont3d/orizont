// Contour lines as vectors with their height written along them (maplibre-contour, BSD-3-Clause), computed in
// the browser, in a worker, from the place's own terrain tiles (the raster-dem of the 3D relief). The interval follows
// the zoom as the raster contours do (core/relief-analysis.ts) or is fixed by the look; every fifth is an index
// contour, thicker and labelled in metres.: the relief can rise, a threshold climbing from `from` to `to`
// metres over `rise` seconds (core/contour-rise.ts): the contours under it drawn, the one at it fading in; on the
// export's clock frame by frame, on the browser's live (a function of time since the look came, so the same twice);
// under reduced motion the final state at once. Loaded only when fx.contourLines is on.: with `radial` metres,
// a disc grows from `centre` (the place's centre when empty) on the same clock, over the height threshold: the tiles go
// through the od-radial protocol, which cuts the lines into short pieces carrying `r` (core/contour-radial.ts).
import { addProtocol, type Map as MLMap } from 'maplibre-gl';
import mlcontour from 'maplibre-contour';
import { animSeconds, exporting } from '../core/anim-clock';
import { radialEdge, radialFade, radialTile } from '../core/contour-radial';
import { onRise, riseNow, riseThreshold, valleyAt, valleyEnd } from '../core/contour-rise';
import { applyValley } from './valley';
import { dumpLayers } from './layer-dump';
import { fxOf } from '../core/fx';
import { prefersReducedMotion } from '../core/motion';
import { contourOpacityByZoom, contourThresholdsOf, labelsFromOf } from '../core/contour-style';
import type { Place, Theme } from '../core/types';
import { nextFrame } from './frame-cap';
import { MIN_DATA_LABEL_PX } from '../core/label-place';

/** The contour labels' spacing along their line (px): 10 px type stood every 320 px; the 18 px type stands further apart. */
const CONTOUR_LABEL_SPACING = 480;

const SRC = 'fx:contours', LINES = 'fx:contour-lines', LABELS = 'fx:contour-labels', GLOW = 'fx:contour-glow', MINOR = 'fx:contour-minor';
/** The contours shown at once with a fade (`appear`), not drawn: the index lines and the
 *  others on two layers whose paint is plain numbers and colours, so nothing reloads their tiles during the step.
 *  Alone: their colour lightened toward ALONE (not white), 2.5 times as wide, 0.9 and 0.65; back to their look (0.4)
 *  with the streets. */
const ALONE = '#c8dcea', ALONE_MIX = 0.7, ALONE_WIDE = 1.5, ALONE_INDEX = 0.9, ALONE_MINOR = 0.65;
const curveOf = (a: number, b: number) => ['interpolate', ['linear'], ['zoom'], 15, a, 17, b];
/** The contours while they draw alone: twice as wide, near white-blue, a soft glow; back to their own look as the other
 *  lines come back (the prominence is 1 - the others' factor). Near pure white, 2.75 times as wide; the width reads the
 *  features (index or not), so it moves in tenths (a change of it reloads the contours' tiles). */
const LIT = '#f4fbff', GLOW_OPACITY = 0.35;
const mixHex = (a: string, b: string, t: number) => {
  if (!/^#[0-9a-f]{6}$/i.test(a)) return t > 0.5 ? b : a;
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const x = p(a), y = p(b);
  return `#${x.map((c, i) => Math.round(c + (y[i] - c) * t).toString(16).padStart(2, '0')).join('')}`;
};
const widthTimes = (k: number) => ['interpolate', ['linear'], ['zoom'], 15, ['match', ['get', 'level'], 1, 1.1 * k, 0.5 * k], 17, ['match', ['get', 'level'], 1, 2 * k, 1 * k]];
let dem: { url: string; source: InstanceType<typeof mlcontour.DemSource> } | null = null;
const risers = new WeakMap<MLMap, { stop: () => void }>();
let radialReady = false;

/** od-radial://{z}/{x}/{y}?c=<lng>,<lat>&src=<the contour tile URL, its {z}/{x}/{y} left in>: the contour tile, its
 *  lines cut and measured from the centre. */
function setupRadial() {
  if (radialReady) return;
  radialReady = true;
  addProtocol('od-radial', async (req, abort) => {
    const m = /^od-radial:\/\/(\d+)\/(\d+)\/(\d+)\?(.*)$/.exec(req.url);
    if (!m || !dem) throw new Error(`od-radial: bad url ${req.url}`);
    const [z, x, y] = [+m[1], +m[2], +m[3]], q = new URLSearchParams(m[4]);
    const centre = (q.get('c') ?? '').split(',').map(Number) as [number, number];
    const url = (q.get('src') ?? '').replace('{z}', `${z}`).replace('{x}', `${x}`).replace('{y}', `${y}`);
    const res = await dem.source.contourProtocolV4({ url }, abort);
    const out = radialTile(res.data, z, x, y, centre);
    return { data: out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer };
  });
}

export function setContourLines(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = fxOf(theme).contourLines;
  risers.get(m)?.stop(); risers.delete(m);
  // A step cut short (or left) mid-sequence: the other lines and the terrain put back whole.
  if (!(look.enabled && look.rise > 0) && m.getStyle()) applyValley(m, 1, 1);
  for (const id of [LABELS, LINES, GLOW, MINOR]) if (m.getLayer(id)) m.removeLayer(id);
  if (m.getSource(SRC)) m.removeSource(SRC);
  const t = place.sources.terrain;
  if (!look.enabled || !t || t.kind !== 'raster-dem') { onRise(null); return; }
  if (dem?.url !== t.url) {
    const source = new mlcontour.DemSource({ url: t.url, encoding: 'terrarium', maxzoom: Math.min(t.maxzoom ?? 14, 14), worker: true, cacheSize: 100, timeoutMs: 10_000 });
    source.setupMaplibre({ addProtocol });
    dem = { url: t.url, source };
  }
  const interval = look.interval > 0 ? look.interval : 0;
  // A theme's own steps per zoom (fx.contourLines.steps), else the raster contours' (a broken token throws).
  const thresholds = contourThresholdsOf(look, interval);
  const contourUrl = dem.source.contourProtocolUrl({ thresholds, contourLayer: 'contours', elevationKey: 'ele', levelKey: 'level' });
  const rising = look.rise > 0 && look.to > look.from;
  const radius = rising && look.radial > 0 ? look.radial : 0;
  const centre = (look.centre?.length === 2 ? look.centre : place.center) as [number, number];
  if (radius) setupRadial();
  const tiles = radius ? `od-radial://{z}/{x}/{y}?c=${centre[0]},${centre[1]}&src=${encodeURIComponent(contourUrl)}` : contourUrl;
  m.addSource(SRC, { type: 'vector', tiles: [tiles], maxzoom: 15 });
  const ink = look.color || theme.palette.ink;
  // Over the ground, under the buildings, the modules' lines and the labels.
  const under = m.getStyle().layers.find((l) => l.type === 'fill-extrusion' || l.id.startsWith('od:'))?.id ?? before;
  const opacity = ['match', ['get', 'level'], 1, look.opacity, look.opacity * 0.55] as never;
  // From z15 to z17 they rise to at least 0.75 (a step that rises sets its own opacity frame by frame, at the
  // valley's wide zoom). `fadeIn` [from, to] keeps the lines at 0 below `from` (opt-in). With `indexOnlyBelow`, only
  // the index contours below that zoom (swisstopo's wide views); core/contour-style.ts.
  const byZoom = contourOpacityByZoom(look) as never;
  m.addLayer({ id: LINES, type: 'line', source: SRC, 'source-layer': 'contours',
    paint: { 'line-color': ink, 'line-opacity': byZoom, 'line-width': widthTimes(1) as never } }, under);
  // The glow under the drawing lines (a rising look only; at 0 while the other lines are on the map).
  if (look.rise > 0 && look.to > look.from) m.addLayer({ id: GLOW, type: 'line', source: SRC, 'source-layer': 'contours',
    paint: { 'line-color': LIT, 'line-opacity': 0, 'line-blur': 3, 'line-width': widthTimes(4) as never } }, LINES);
  // The heights from `labelsFrom` (a minzoom token, not requested below it) in `labelColor` (AA on the paper).
  const labelsFrom = labelsFromOf(look), labelInk = (look as { labelColor?: string }).labelColor || ink;
  if (look.labels) m.addLayer({ id: LABELS, type: 'symbol', source: SRC, 'source-layer': 'contours', filter: ['>', ['get', 'level'], 0], ...(labelsFrom ? { minzoom: labelsFrom } : {}),
    // The data label minimum, the labels further apart along
    // their line so the map carries no more ink than before; the map's own collision keeps them off each other and inside the frame
    layout: { 'symbol-placement': 'line', 'symbol-spacing': CONTOUR_LABEL_SPACING, 'text-field': ['concat', ['number-format', ['get', 'ele'], {}], ' m'], 'text-font': theme.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': MIN_DATA_LABEL_PX, 'text-pitch-alignment': 'viewport', 'text-max-angle': 30 },
    paint: { 'text-color': labelInk, 'text-opacity': Math.min(1, look.opacity + 0.3), 'text-halo-color': theme.palette.bg, 'text-halo-width': 1.4 } }, before);
  if (!rising) { onRise(null); return; }
  const appear = !!(look as { appear?: boolean }).appear;
  if (appear) {
    m.setFilter(LINES, ['==', ['get', 'level'], 1]);
    m.setPaintProperty(LINES, 'line-opacity', 0);
    m.addLayer({ id: MINOR, type: 'line', source: SRC, 'source-layer': 'contours', filter: ['!=', ['get', 'level'], 1],
      paint: { 'line-color': ink, 'line-opacity': 0, 'line-width': curveOf(0.5, 1) as never } }, LINES);
    if (m.getLayer(GLOW)) m.setPaintProperty(GLOW, 'line-color', ALONE);
  }
  // The rise: the threshold's fade spans a contour and a half, so the newest line comes in rather than pops.
  const fade = Math.max(5, (interval || 10) * 1.5);
  const rFade = radialFade(radius);
  // The valley as a sequence on the step's clock (core/contour-rise.ts valleyAt): the terrain growing, the
  // other lines out while the contours draw, back after.
  const show = (u: number) => {
    if (!m.getLayer(LINES)) return;
    const v = valleyAt(u, look);
    applyValley(m, v.others, look.grow ? v.terrain : 1);
    // Dev only (`&debugLayers=1`): the map once early in the fade and once mid-drawing.
    { const clip = document.documentElement.dataset.clip === '1'; for (const at of [1.2, 4]) if (u >= at && u < at + 1) dumpLayers(m, `valley-u${at}-${clip ? 'play' : 'story'}`, { u, valley: v, clip }); }
    if (appear) {
      // Everything a number: the fade in (eased), the prominence while alone (1 - the others), the contours' own
      // quieter look once the streets are back (`self`).
      const f = v.k * v.k * (3 - 2 * v.k), lit = 1 - v.others, wide = 1 + ALONE_WIDE * lit, colour = mixHex(ink, ALONE, ALONE_MIX * lit);
      const index = f * (lit * ALONE_INDEX + (1 - lit) * look.opacity * v.self), minor = f * (lit * ALONE_MINOR + (1 - lit) * look.opacity * 0.55 * v.self);
      m.setPaintProperty(LINES, 'line-opacity', index);
      m.setPaintProperty(LINES, 'line-width', curveOf(1.1 * wide, 2 * wide) as never);
      m.setPaintProperty(LINES, 'line-color', colour);
      if (m.getLayer(MINOR)) { m.setPaintProperty(MINOR, 'line-opacity', minor); m.setPaintProperty(MINOR, 'line-width', curveOf(0.5 * wide, wide) as never); m.setPaintProperty(MINOR, 'line-color', colour); }
      if (m.getLayer(GLOW)) { m.setPaintProperty(GLOW, 'line-opacity', GLOW_OPACITY * lit * f); }
      if (m.getLayer(LABELS)) { m.setPaintProperty(LABELS, 'text-opacity', f * Math.min(1, look.opacity + 0.3)); m.setPaintProperty(LABELS, 'text-color', colour); }
      return;
    }
    // The drawing's filters and opacity read the features, so
    // each change of them reloads the contours' tiles; they move ten times a second (the valley's own fades and the
    // camera stay smooth), not on every frame: about 75 reloads over the drawing instead of 450.
    const k = valleyAt(Math.floor(u * 10) / 10, look).k;
    // Prominent while they draw alone, back to their look as the lines return.
    const lit = Math.round((1 - v.others) * 10) / 10, self = Math.round(v.self * 10) / 10;
    const strong = ['min', 1, ['*', 1 + 0.9 * lit, opacity]];
    m.setPaintProperty(LINES, 'line-width', widthTimes(1 + 1.75 * lit) as never);
    m.setPaintProperty(LINES, 'line-color', mixHex(ink, LIT, lit));
    if (m.getLayer(LABELS)) m.setPaintProperty(LABELS, 'text-color', mixHex(ink, LIT, lit));
    const thr = riseThreshold(k, look.from, look.to + fade);
    const ramp = ['interpolate', ['linear'], ['get', 'ele'], thr - fade, 1, thr, 0];
    if (!radius) {
      m.setFilter(LINES, ['<=', ['get', 'ele'], thr]);
      m.setPaintProperty(LINES, 'line-opacity', ['*', strong, ramp, self] as never);
      if (m.getLayer(GLOW)) { m.setFilter(GLOW, ['<=', ['get', 'ele'], thr]); m.setPaintProperty(GLOW, 'line-opacity', ['*', GLOW_OPACITY * lit, ramp] as never); }
      if (m.getLayer(LABELS)) m.setFilter(LABELS, ['all', ['>', ['get', 'level'], 0], ['<=', ['get', 'ele'], thr - fade]]);
      return;
    }
    // The disc's edge, its fade inside it; a piece is drawn when both its height and its distance are reached.
    const edge = radialEdge(k, radius, rFade);
    const disc = ['interpolate', ['linear'], ['get', 'r'], edge - rFade, 1, edge, 0];
    m.setFilter(LINES, ['all', ['<=', ['get', 'ele'], thr], ['<=', ['get', 'r'], edge]]);
    m.setPaintProperty(LINES, 'line-opacity', ['*', strong, ramp, disc, self] as never);
    if (m.getLayer(GLOW)) { m.setFilter(GLOW, ['all', ['<=', ['get', 'ele'], thr], ['<=', ['get', 'r'], edge]]); m.setPaintProperty(GLOW, 'line-opacity', ['*', GLOW_OPACITY * lit, ramp, disc] as never); }
    if (m.getLayer(LABELS)) m.setFilter(LABELS, ['all', ['>', ['get', 'level'], 0], ['<=', ['get', 'ele'], thr - fade], ['<=', ['get', 'r'], edge - rFade]]);
  };
  onRise(show);
  const end = valleyEnd(look);
  if (exporting()) { show(riseNow() ?? end); return; }
  if (prefersReducedMotion()) { show(end); return; }
  const t0 = animSeconds();
  let raf = 0, done = false, last = NaN;
  const tick = () => {
    // The Play preview drives it on the clip's clock (and holds it when paused), as the export does.
    const u = riseNow() ?? animSeconds() - t0;
    // A held clock gives the same moment every frame; painting it again
    // changed the style 60 times a second and the map never rested. Paint only a moment that moved.
    const moved = u !== last;
    if (moved) { show(u); last = u; }
    if (riseNow() !== null || u < end) { raf = requestAnimationFrame(tick); if (moved) nextFrame(m); } else done = true;
  };
  tick();
  risers.set(m, { stop: () => { if (!done) cancelAnimationFrame(raf); done = true; } });
}

