// The route ribbon: a soft glow, the route left in a dim colour, the part done in the warm colour (one line with a
// `line-gradient` stepped at the share done, so moving along it is one paint change), chevrons along the way. One
// ribbon per id on a map (the ride, the landing approach); removed with clearRoute. Dotted: MapLibre draws no
// gradient on a dashed line, so the part done is its own source, the route cut at the share done (sliceRoute),
// dotted in the warm colour over the whole route dotted in the dim one.
import type { Map as MLMap, GeoJSONSource } from 'maplibre-gl';
import type { Theme } from '../core/types';
import { cumulative, marchPattern, sliceRoute, type RouteLook } from '../core/route';
import { animSeconds } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { parseHex } from '../core/color';

const CHEVRON = 'fx:route-chevron';

function chevronImage(): ImageData {
  const s = 32;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const g = c.getContext('2d')!;
  g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.lineCap = 'round'; g.lineJoin = 'round';
  // Pointing along the line (MapLibre lays a line-placed icon with its +x along the line).
  g.beginPath(); g.moveTo(10, 7); g.lineTo(22, 16); g.lineTo(10, 25); g.stroke();
  return g.getImageData(0, 0, s, s);
}

const ids = (id: string) => ({ src: `route:${id}`, doneSrc: `route:${id}:done`, glow: `fx:route-${id}-glow`, line: `fx:route-${id}-line`, done: `fx:route-${id}-done`, chev: `fx:route-${id}-chevrons`, casing: `fx:route-${id}-casing`, march: `fx:route-${id}-march` });
const lastProgress = new WeakMap<MLMap, Map<string, number>>();
/** The look the layers of each ribbon were built with: a change rebuilds them (a dashed line cannot turn into a gradient). */
const builtWith = new WeakMap<MLMap, Map<string, string>>();
const cums = new WeakMap<[number, number][], number[]>();

/** Draws or updates the ribbon `id` along `route` with `progress` (0..1) done. The geometry is set only when it changes. */
// The route each ribbon source holds (no property written onto MapLibre's own objects).
const geomKeys = new WeakMap<object, string>();

export function setRoute(m: MLMap, id: string, route: [number, number][], progress: number, look: RouteLook, theme: Theme, before?: string) {
  if (!m.getStyle() || route.length < 2) return;
  const k = ids(id);
  const base = look.color || '#ffffff';
  const done = look.doneColor || theme.ui?.sun || '#ffd166';
  const data = { type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: route } };
  const src = m.getSource(k.src) as GeoJSONSource | undefined;
  const geomKey = `${route.length}:${route[0].join(',')}:${route[route.length - 1].join(',')}`;
  if (!src) m.addSource(k.src, { type: 'geojson', data, lineMetrics: true });
  else if (geomKeys.get(src) !== geomKey) src.setData(data);
  const now = m.getSource(k.src);
  if (now) geomKeys.set(now, geomKey);
  if (!m.hasImage(CHEVRON)) m.addImage(CHEVRON, chevronImage(), { sdf: true });
  const p = Math.min(1, Math.max(0, progress));
  const left = `rgba(${hexRgb(base)}, ${look.remainingOpacity})`;
  const gradient = (): never => (['step', ['line-progress'], done, Math.max(1e-6, p), left] as never);
  const lookKey = JSON.stringify([look.dotted, look.dotGap, look.glow > 0, look.chevronSpacing > 0, look.march]);
  const built = builtWith.get(m) ?? new Map<string, string>();
  builtWith.set(m, built);
  if (m.getLayer(k.line) && built.get(id) !== lookKey) {
    for (const l of [k.march, k.chev, k.done, k.line, k.glow, k.casing]) if (m.getLayer(l)) m.removeLayer(l);
    lastProgress.get(m)?.delete(id);
  }
  built.set(id, lookKey);
  if (!m.getLayer(k.line)) {
    // A casing in the paper's colour under the ribbon, so it reads over any map.
    m.addLayer({ id: k.casing, type: 'line', source: k.src, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': theme.palette.bg, 'line-width': look.width + 3, 'line-opacity': 0.85 } }, before);
    if (look.glow > 0) m.addLayer({ id: k.glow, type: 'line', source: k.src, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': done, 'line-width': look.glow, 'line-blur': look.glow * 0.8, 'line-opacity': look.glowOpacity } }, before);
    if (look.dotted) {
      // A zero dash with a round cap is a dot; the gap is in line widths.
      const dots = { 'line-width': look.width, 'line-dasharray': [0, Math.max(0.5, look.dotGap)] } as never;
      if (!m.getSource(k.doneSrc)) m.addSource(k.doneSrc, { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [route[0], route[0]] } } });
      m.addLayer({ id: k.line, type: 'line', source: k.src, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { ...(dots as object), 'line-color': left } }, before);
      m.addLayer({ id: k.done, type: 'line', source: k.doneSrc, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { ...(dots as object), 'line-color': done } }, before);
    } else m.addLayer({ id: k.line, type: 'line', source: k.src, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-width': look.width, 'line-gradient': gradient() } }, before);
    // The column on the move, short dashes in the warm colour marching along the whole route.
    const marching = look.march && !prefersReducedMotion();
    if (marching) m.addLayer({ id: k.march, type: 'line', source: k.src, layout: { 'line-cap': 'butt', 'line-join': 'round' }, paint: { 'line-color': done, 'line-width': Math.max(1, look.width * 0.6), 'line-dasharray': marchPattern(0) as never } }, before);
    marchers(m).set(id, marching ? look.marchSpeed : 0);
    if (marching) march(m);
    if (look.chevronSpacing > 0) m.addLayer({ id: k.chev, type: 'symbol', source: k.src, layout: { 'symbol-placement': 'line', 'symbol-spacing': look.chevronSpacing, 'icon-image': CHEVRON, 'icon-size': look.chevronSize, 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-rotation-alignment': 'map' }, paint: { 'icon-color': theme.palette.bg, 'icon-opacity': 0.85 } }, before);
  }
  const store = lastProgress.get(m) ?? new Map<string, number>();
  lastProgress.set(m, store);
  // A gradient is a texture: repaint it only when the share done moved by a visible amount.
  if (Math.abs((store.get(id) ?? -1) - p) > 0.0015) {
    store.set(id, p);
    if (!look.dotted) m.setPaintProperty(k.line, 'line-gradient', gradient());
    else {
      let cum = cums.get(route);
      if (!cum) { cum = cumulative(route); cums.set(route, cum); }
      (m.getSource(k.doneSrc) as GeoJSONSource | undefined)?.setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: sliceRoute(route, cum, p) } });
    }
  }
}

/** The marching ribbons of a map (id -> line widths a second) and one frame loop for them, running only while one
 *  marches: each frame sets the dash pattern at the animation clock's time (the export's frame time while exporting),
 *  a quarter width at a time. */
const marchingOf = new WeakMap<MLMap, Map<string, number>>();
const looping = new WeakSet<MLMap>();
function marchers(m: MLMap): Map<string, number> {
  let list = marchingOf.get(m);
  if (!list) { list = new Map(); marchingOf.set(m, list); }
  return list;
}
const marched = new WeakMap<MLMap, Map<string, number>>();
/** Sets the marching dashes for the clock's moment; false when nothing marches (the loop can stop). */
function marchStep(m: MLMap): boolean {
  const list = marchingOf.get(m);
  if (!m.getStyle() || !list || ![...list.values()].some((v) => v > 0)) return false;
  let seen = marched.get(m);
  if (!seen) { seen = new Map(); marched.set(m, seen); }
  for (const [id, speed] of list) {
    const layer = ids(id).march;
    if (!speed || !m.getLayer(layer)) continue;
    const shift = Math.round(animSeconds() * speed * 4) / 4;
    if (seen.get(id) === shift) continue;
    seen.set(id, shift);
    m.setPaintProperty(layer, 'line-dasharray', marchPattern(shift) as never);
  }
  return true;
}
/** The export calls this before drawing a frame or a sub-frame: the dashes follow the export's clock now, not on the
 *  next animation frame (which may come after the map has drawn). */
export function syncMarch(m: MLMap) { marchStep(m); }
function march(m: MLMap) {
  if (looping.has(m)) return;
  looping.add(m);
  const tick = () => {
    if (!marchStep(m)) { looping.delete(m); return; }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

export function clearRoute(m: MLMap, id: string) {
  const k = ids(id);
  if (!m.getStyle()) return;
  marchingOf.get(m)?.delete(id);
  for (const l of [k.march, k.chev, k.done, k.line, k.glow, k.casing]) if (m.getLayer(l)) m.removeLayer(l);
  for (const s of [k.doneSrc, k.src]) if (m.getSource(s)) m.removeSource(s);
  lastProgress.get(m)?.delete(id);
  builtWith.get(m)?.delete(id);
}

/** The channels of a hex colour for an rgba() string; white for anything else. */
const hexRgb = (c: string): string => (parseHex(c) ?? [255, 255, 255]).join(', ');
