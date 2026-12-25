// The surveyed visible area (the place's viewshed.pmtiles, the pipeline's polygon) revealed outward from the
// viewpoint to the analysis' radius, with a thin ring there. The polygon is read once at one zoom, drawn into a mask
// in Web Mercator (the canvas source's own space), and each frame the front shows the mask up to its radius
// (core/viewshed-reveal.ts shownAt). On the clip's clock in Play and the export (video-timeline.ts viewshedRevealAt),
// live from the step's arrival in the browser; under reduced motion the whole area at once.
import type { CanvasSource, GeoJSONSource, Map as MLMap } from 'maplibre-gl';
import { PMTiles } from 'pmtiles';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { animSeconds, exporting } from '../core/anim-clock';
import { dataUrl } from '@orizont3d/data/data';
import { fxOf } from '../core/fx';
import { prefersReducedMotion } from '../core/motion';
import type { Place, Theme } from '../core/types';
import { farthestKm, onViewshedReveal, revealBand, revealEnd, revealState, ringAround, viewshedRevealNow, type ViewshedRevealLook, publishFront } from '../core/viewshed-reveal';
import { nextFrame } from './frame-cap';
import { fxOff } from './fx-off';
import { maskBox, type MaskJob } from '../core/reveal-mask';
import { perfBuild, perfNote } from '../core/perf';

const SRC = 'fx:viewshed-reveal', LAYER = 'fx:viewshed-reveal', RING_SRC = 'fx:viewshed-reveal-ring', RING = 'fx:viewshed-reveal-ring';
/** The mask's side, px (~20 m a pixel over 42 km): finer than the 30 m grid the area was computed on. */
const SIDE = 2048;
/** The zoom the polygon is read at (the archive holds 8-14; at 11 a tile is ~13 km here, its grid ~3 m). */
const READ_Z = 11;


interface Mask { box: [number, number, number, number]; inside: Uint8Array; km: Float32Array; /** Each pixel's bearing from the viewpoint, degrees (the sweep). */ deg: Float32Array }
// The masks kept are the last MASKS_KEPT (~36 MB each at 2048 px), the least recently used
// dropped.
const MASKS_KEPT = 2;
const masks = new Map<string, Promise<Mask | null>>();
const touchMask = (key: string) => { const p = masks.get(key); if (p) { masks.delete(key); masks.set(key, p); } while (masks.size > MASKS_KEPT) masks.delete(masks.keys().next().value!); return p; };



type Poly = [number, number][][];
const polysOf = (geom: { type: string; coordinates: unknown }) => (geom.type === 'Polygon' ? [geom.coordinates] : geom.type === 'MultiPolygon' ? geom.coordinates : []) as Poly[];

/** The surveyed visible area's polygons in the box (the place's viewshed.pmtiles at READ_Z). */
async function viewshedPolys(url: string, x0: number, y0: number, x1: number, y1: number): Promise<Poly[]> {
  const pm = new PMTiles(dataUrl(url)), n = 2 ** READ_Z, out: Poly[] = [];
  for (let tx = Math.floor(x0 * n); tx <= Math.floor(x1 * n); tx++) for (let ty = Math.floor(y0 * n); ty <= Math.floor(y1 * n); ty++) {
    const t = await pm.getZxy(READ_Z, tx, ty);
    const l = t?.data ? new VectorTile(new PbfReader(new Uint8Array(t.data))).layers.viewshed : undefined;
    for (let i = 0; l && i < l.length; i++) out.push(...polysOf(l.feature(i).toGeoJSON(tx, ty, READ_Z).geometry as Parameters<typeof polysOf>[0]));
  }
  return out;
}

/** The area seen within `radiusKm` of (lng, lat) as a 0/1 mask, each pixel's distance (km) and bearing (degrees);
 *  `polys` reads the polygons in the box (Web Mercator 0..1).: drawn in a worker (map/reveal-mask-worker.ts), the
 *  main thread free (it held it ~5 s). */
let worker: Worker | null = null, jobs = 0;
const waiting = new Map<number, (m: Mask | null) => void>();
function inWorker(job: MaskJob): Promise<Mask | null> {
  if (!worker) {
    worker = new Worker(new URL('./reveal-mask-worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; ok: boolean } & Mask>) => { const done = waiting.get(e.data.id); waiting.delete(e.data.id); done?.(e.data.ok ? { box: e.data.box, inside: e.data.inside, km: e.data.km, deg: e.data.deg } : null); };
    worker.onerror = () => { for (const done of waiting.values()) done(null); waiting.clear(); };
  }
  const id = ++jobs;
  return new Promise((done) => { waiting.set(id, done); worker!.postMessage({ id, ...job }); });
}
function maskOf(key: string, lng: number, lat: number, radiusKm: number, polys: (x0: number, y0: number, x1: number, y1: number) => Promise<Poly[]>): Promise<Mask | null> {
  if (!touchMask(key)) masks.set(key, (async () => {
    try {
      const box = maskBox(lng, lat, radiusKm);
      return await inWorker({ lng, lat, side: SIDE, box, polys: await polys(...box) });
    } catch {
      return null;
    }
  })());
  const p = masks.get(key)!;
  touchMask(key);
  return p;
}

/** The isovist file's first feature: the scan's centre (its `properties.origin`, the pipeline's point) and polygon;
 *  null without an origin. */
export function isovistFrom(d: { features?: { properties?: { origin?: unknown }; geometry: { type: string; coordinates: unknown } }[] } | null) {
  const f = d?.features?.[0], o = f?.properties?.origin;
  return f && Array.isArray(o) && o.length >= 2 ? { origin: [Number(o[0]), Number(o[1])] as [number, number], polys: polysOf(f.geometry) } : null;
}

/** The street-level isovist (the place's isovist.geojson, the pipeline's rays from `properties.origin`): its centre
 *  and polygon. */
const isovists = new Map<string, Promise<{ origin: [number, number]; polys: Poly[] } | null>>();
function isovistOf(place: Place) {
  const url = `data/${place.id}/isovist.geojson`;
  if (!isovists.has(url)) isovists.set(url, fetch(dataUrl(url)).then((r) => (r.ok ? r.json() : null)).then(isovistFrom).catch(() => null));
  return isovists.get(url)!;
}

/** The place's boundary rings (its boundary.geojson), for a reveal bound to the city. */
const bounds = new Map<string, Promise<[number, number][][] | null>>();
function boundOf(place: Place) {
  if (!bounds.has(place.id)) bounds.set(place.id, fetch(dataUrl(`data/${place.id}/boundary.geojson`)).then((r) => (r.ok ? r.json() : null)).then((d) => {
    const g = d?.features?.[0]?.geometry ?? d?.geometry ?? d;
    return g ? polysOf(g).flat() : null;
  }).catch(() => null));
  return bounds.get(place.id)!;
}

const runs = new WeakMap<MLMap, () => void>();
const shown = new WeakMap<MLMap, string>();
const tokens = new WeakMap<MLMap, object>();

function drop(m: MLMap) {
  publishFront(null);
  runs.get(m)?.(); runs.delete(m);
  onViewshedReveal(null);
  for (const id of [LAYER, RING]) if (m.getLayer(id)) m.removeLayer(id);
  for (const id of [SRC, RING_SRC]) if (m.getSource(id)) m.removeSource(id);
  shown.delete(m);
}

const hex = (c: string): [number, number, number] => {
  const h = c.replace('#', ''), f = h.length === 3 ? h.split('').map((x) => x + x).join('') : h.slice(0, 6);
  const v = parseInt(f, 16);
  return Number.isFinite(v) ? [(v >> 16) & 255, (v >> 8) & 255, v & 255] : [80, 170, 255];
};

export async function setViewshedReveal(m: MLMap, place: Place, theme: Theme, before?: string) {
  let look: ViewshedRevealLook = fxOf(theme).viewshedReveal;
  const token = {};
  tokens.set(m, token);
  runs.get(m)?.(); runs.delete(m);
  if (!look.enabled || fxOff('reveal')) { drop(m); return; }
  // The area: the hill's viewshed (the first viewpoint) or the square's isovist (its own origin).
  let centre: [number, number] | null = null, key = '', polys: Parameters<typeof maskOf>[4] | null = null;
  if (look.source === 'isovist') {
    const iso = await isovistOf(place);
    if (iso) { centre = iso.origin; key = `isovist:${place.id}`; polys = async () => iso.polys; }
  } else {
    const vp = place.viewpoints?.[0], url = look.file ? `data/${place.id}/${look.file}` : place.sources.viewshed?.url;
    if (vp && url) { centre = [vp.lon, vp.lat]; key = `viewshed:${url}`; polys = (a, b, c, d) => viewshedPolys(url, a, b, c, d); }
  }
  if (!centre || !polys) { if (tokens.get(m) === token) drop(m); return; }
  // Bound to the city: the radius is the boundary's farthest point (the area the pipeline cut to it fits inside).
  const city = look.bound === 'city' ? await boundOf(place) : null;
  const radiusKm = city?.length ? Math.ceil(farthestKm(centre[0], centre[1], city) * 100) / 100 : look.radiusKm;
  look = { ...look, radiusKm };
  const tm = performance.now();
  const mask = await maskOf(`${key}|${centre.join()}|${look.radiusKm}`, centre[0], centre[1], look.radiusKm, polys);
  perfNote('reveal mask', performance.now() - tm);
  if (tokens.get(m) !== token || !m.getStyle()) return;
  if (!mask) { drop(m); return; }
  // Another area than the one on the map: its canvas and ring made again.
  const sig = `${key}|${look.radiusKm}`;
  if (shown.get(m) !== sig) { drop(m); shown.set(m, sig); }
  const vp = { lon: centre[0], lat: centre[1] };
  const accent = theme.palette.accent, [cr, cg, cb] = hex(accent);
  const canvas = document.createElement('canvas');
  canvas.width = SIDE; canvas.height = SIDE;
  const g = canvas.getContext('2d')!, img = g.createImageData(SIDE, SIDE);
  const [w, s, e, n] = [mask.box[0], mask.box[3], mask.box[2], mask.box[1]];
  if (!m.getSource(SRC)) m.addSource(SRC, { type: 'canvas', canvas, coordinates: [[w, n], [e, n], [e, s], [w, s]], animate: false });
  if (!m.getLayer(LAYER)) m.addLayer({ id: LAYER, type: 'raster', source: SRC, paint: { 'raster-opacity': 1, 'raster-fade-duration': 0, 'raster-resampling': 'linear' } }, before && m.getLayer(before) ? before : undefined);
  const ring = city?.length
    ? { type: 'Feature' as const, properties: {}, geometry: { type: 'MultiLineString' as const, coordinates: city } }
    : { type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: ringAround(vp.lon, vp.lat, look.radiusKm) } };
  if (!m.getSource(RING_SRC)) m.addSource(RING_SRC, { type: 'geojson', data: ring });
  else (m.getSource(RING_SRC) as GeoJSONSource).setData(ring);
  if (!m.getLayer(RING)) m.addLayer({ id: RING, type: 'line', source: RING_SRC, paint: { 'line-color': look.ringColor || accent, 'line-width': 1.2, 'line-opacity': 0 } }, before && m.getLayer(before) ? before : undefined);

  let lastFront = -1;
  // The colour set once; each frame only the pixels whose share the front's move can change
  // (the band between its last place and its new one, its soft edge included), from the pixels bucketed by distance
  // (radial) or by the turn (sweep).
  const d = img.data, a = Math.round(255 * look.opacity);
  for (let o = 0; o < SIDE * SIDE; o++) { const p = o * 4; d[p] = cr; d[p + 1] = cg; d[p + 2] = cb; d[p + 3] = 0; }
  const band = perfBuild('reveal buckets', () => revealBand(mask, look, [cr, cg, cb]));
  const show = (u: number) => {
    const st = revealState(u, look);
    // The front for the layers that colour the buildings with it (the roofs layer).
    publishFront({ lng: vp.lon, lat: vp.lat, front: st.front, look });
    if (m.getLayer(RING)) m.setPaintProperty(RING, 'line-opacity', look.ring * st.ring);
    if (Math.abs(st.front - lastFront) < 1e-4) return;
    perfBuild('reveal frame', () => band(d, a, lastFront, st.front));
    lastFront = st.front;
    g.putImageData(img, 0, 0);
    // The canvas source reads its canvas again on play(); paused right after, so it is not re-read every frame.
    const cs = m.getSource(SRC) as CanvasSource | undefined;
    cs?.play(); cs?.pause();
    m.triggerRepaint();
  };
  const end = revealEnd(look);
  const still = prefersReducedMotion() && !exporting();
  onViewshedReveal((u) => show(still ? end : u));
  if (exporting()) { show(viewshedRevealNow() ?? end); return; }
  if (still) { show(end); return; }
  const t0 = animSeconds();
  let raf = 0, done = false;
  const tick = () => {
    if (done) return;
    const u = viewshedRevealNow() ?? animSeconds() - t0;
    show(u);
    if (viewshedRevealNow() !== null || u < end) { raf = requestAnimationFrame(tick); nextFrame(m); } else done = true;
  };
  tick();
  runs.set(m, () => { if (!done) cancelAnimationFrame(raf); done = true; });
}
