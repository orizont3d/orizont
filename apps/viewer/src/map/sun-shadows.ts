// The buildings' shadows from the real Sun (core/sun-shadows.ts) on a map: the loaded footprints of the 3D buildings'
// source swept along the Sun's ray into one canvas (a square round the map's centre, opaque where in shadow), shown
// as a MapLibre canvas source under the buildings, draped on the terrain when there is one, at the look's opacity:
// one darkening wherever shadows overlap. Redrawn when the story time moves the Sun, when the view leaves the square,
// when building tiles arrive; the Sun from core/sun.ts (suncalc), the same as the light on the walls. Standalone (no
// registry entry yet): after the registry split it is wired with one line in map/three-layers/wire-later.ts.
import { MercatorCoordinate, type CanvasSource, type Map as MLMap } from 'maplibre-gl';
import { sunPlace } from '../core/sun';
import { clockNow } from './clock-now';
import { exporting } from '../core/anim-clock';
import { castHeight, crownShadow, hourBlend, sunFlecks, heightBands, type RoundCaster, shadowPieces, shadowStep, sunShadowsLook, type SunShadowsLook } from '../core/sun-shadows';
import type { Place } from '../core/types';
import { tierQualityLevel } from './quality';
import { shadowSizeAt } from '../core/gpu-tier';

export const SUN_SHADOWS_SOURCE = 'fx:sun-shadows', SUN_SHADOWS_LAYER = 'fx:sun-shadows';
const BUILDINGS = 'od:cladiri-3d';
/** Where the shadows go: under the 3D buildings when the module draws them, else under the first label. */
function anchorOf(m: MLMap): string | undefined {
  if (m.getLayer(BUILDINGS)) return BUILDINGS;
  for (const id of m.getLayersOrder?.() ?? []) { const l = m.getLayer(id); if (l && l.type === 'symbol') return id; }
  return undefined;
}

interface State { hours?: { day: string; mins: number[]; frames: HTMLCanvasElement[] }; place: Place; look: SunShadowsLook; timeOf: () => string | undefined; canvas: HTMLCanvasElement; centre: [number, number]; time?: string; altitude: number; azimuth: number; field?: HTMLCanvasElement; version: number; timer?: ReturnType<typeof setTimeout> }
const wiredMaps = new WeakSet<MLMap>();
const states = new WeakMap<MLMap, State>();

/** The square's corners (lng / lat: top-left, top-right, bottom-right, bottom-left) round `centre`, `r` m half side. */
export function squareCorners(centre: [number, number], r: number): [[number, number], [number, number], [number, number], [number, number]] {
  const ky = 111320, kx = ky * Math.cos((centre[1] * Math.PI) / 180), dx = r / kx, dy = r / ky;
  const [x, y] = centre;
  return [[x - dx, y + dy], [x + dx, y + dy], [x + dx, y - dy], [x - dx, y - dy]];
}

/** Draws the shadows of `features` (GeoJSON in lng / lat) on `ctx`, a square of `size` px round `centre`. Returns how
 *  many buildings cast. Pure but for the canvas: tested with a recording context. */
export function drawShadows(ctx: Pick<CanvasRenderingContext2D, 'clearRect' | 'beginPath' | 'moveTo' | 'lineTo' | 'closePath' | 'fill'> & { fillStyle: unknown }, size: number, centre: [number, number], features: { geometry?: { type: string; coordinates: unknown } | null; properties?: Record<string, unknown> | null }[], azimuth: number, altitude: number, look: SunShadowsLook, casters: RoundCaster[] = []): number {
  ctx.clearRect(0, 0, size, size);
  const step = shadowStep(azimuth, altitude, look);
  if (!step) return 0;
  const ky = 111320, kx = ky * Math.cos((centre[1] * Math.PI) / 180), r = look.radius, px = size / (2 * r);
  const local = ([lng, lat]: [number, number]): [number, number] => [(lng - centre[0]) * kx, (lat - centre[1]) * ky];
  ctx.fillStyle = look.color;
  // A soft penumbra (a canvas blur on the one fill); 0 = as before.
  if ('filter' in ctx) (ctx as { filter: string }).filter = look.softness > 0 ? `blur(${look.softness}px)` : 'none';
  ctx.beginPath();
  let n = 0;
  for (const f of features) {
    const h = castHeight(f.properties, look);
    const g = f.geometry;
    if (h === null || !g) continue;
    // Outer rings only: a courtyard is drawn as in shadow (it mostly is), said nowhere else.
    const rings = g.type === 'Polygon' ? [(g.coordinates as [number, number][][])[0]] : g.type === 'MultiPolygon' ? (g.coordinates as [number, number][][][]).map((p) => p[0]) : [];
    for (const ring of rings) {
      if (!ring || ring.length < 4) continue;
      const loc = ring.map(local);
      if (loc.every(([x, y]) => Math.abs(x) > r + look.maxLength || Math.abs(y) > r + look.maxLength)) continue;
      for (const piece of shadowPieces(loc, h, step, look.maxLength)) {
        piece.forEach(([x, y], i) => { const X = (x + r) * px, Y = (r - y) * px; if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); });
        ctx.closePath();
      }
      n++;
    }
  }
  if (look.treeColor) {
    // Two tones; the crowns first, the buildings over them (the building's shade wins where both fall)
    const built = ctx as unknown as { fill: () => void };
    ctx.fill();
    const save = ctx.fillStyle;
    ctx.beginPath(); ctx.fillStyle = look.treeColor;
    n += crownPaths(ctx, size, centre, casters, step, look);
    if ('globalCompositeOperation' in ctx) (ctx as unknown as CanvasRenderingContext2D).globalCompositeOperation = 'destination-over';
    built.fill();
    if ('globalCompositeOperation' in ctx) (ctx as unknown as CanvasRenderingContext2D).globalCompositeOperation = 'source-over';
    ctx.fillStyle = save;
  } else {
    n += crownPaths(ctx, size, centre, casters, step, look);
    ctx.fill();
  }
  // The sun flecks in the crowns' shadows, cut out of the one fill (light through the leaves).
  if (look.dapple > 0 && casters.length && step && 'globalCompositeOperation' in ctx) {
    const c2 = ctx as unknown as CanvasRenderingContext2D;
    const ky = 111320, kx = ky * Math.cos((centre[1] * Math.PI) / 180), r = look.radius, px = size / (2 * r);
    c2.globalCompositeOperation = 'destination-out';
    c2.beginPath();
    for (const cs of casters) {
      const x = (cs.lng - centre[0]) * kx, y = (cs.lat - centre[1]) * ky;
      if (Math.abs(x) > r + look.maxLength || Math.abs(y) > r + look.maxLength) continue;
      for (const f of sunFlecks(x, y, cs, step, look.maxLength, look.dapple)) {
        f.forEach(([X0, Y0], i) => { const X = (X0 + r) * px, Y = (r - Y0) * px; if (i) c2.lineTo(X, Y); else c2.moveTo(X, Y); });
        c2.closePath();
      }
    }
    c2.fill();
    c2.globalCompositeOperation = 'source-over';
  }
  return n;
}

/** The highest roof the field encodes (m): the red channel's 1.0. Taller roofs saturate there. */
export const FIELD_MAX_H = 120;

/** The shadow height field of `features` on `ctx` (black = none, red = the height of the shadow ray over
 *  the ground / FIELD_MAX_H), max-composited ('lighten'), `bands` slabs per building. Pure but for the canvas. */
export function drawHeightField(ctx: Pick<CanvasRenderingContext2D, 'clearRect' | 'fillRect' | 'beginPath' | 'moveTo' | 'lineTo' | 'closePath' | 'fill'> & { fillStyle: unknown; globalCompositeOperation: string }, size: number, centre: [number, number], features: { geometry?: { type: string; coordinates: unknown } | null; properties?: Record<string, unknown> | null }[], azimuth: number, altitude: number, look: SunShadowsLook, bands = 6): number {
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, size, size);
  const step = shadowStep(azimuth, altitude, look);
  if (!step) return 0;
  ctx.globalCompositeOperation = 'lighten';
  const ky = 111320, kx = ky * Math.cos((centre[1] * Math.PI) / 180), r = look.radius, px = size / (2 * r);
  const local = ([lng, lat]: [number, number]): [number, number] => [(lng - centre[0]) * kx, (lat - centre[1]) * ky];
  let n = 0;
  for (const f of features) {
    const h = castHeight(f.properties, look);
    const g = f.geometry;
    if (h === null || !g) continue;
    const rings = g.type === 'Polygon' ? [(g.coordinates as [number, number][][])[0]] : g.type === 'MultiPolygon' ? (g.coordinates as [number, number][][][]).map((p) => p[0]) : [];
    for (const ring of rings) {
      if (!ring || ring.length < 4) continue;
      const loc = ring.map(local);
      if (loc.every(([x, y]) => Math.abs(x) > r + look.maxLength || Math.abs(y) > r + look.maxLength)) continue;
      for (const band of heightBands(loc, h, step, look.maxLength, bands)) {
        const v = Math.max(0, Math.min(255, Math.round((255 * band.value) / FIELD_MAX_H)));
        if (!v) continue;
        ctx.fillStyle = `rgb(${v},0,0)`;
        ctx.beginPath();
        for (const piece of band.pieces) {
          piece.forEach(([x, y], i) => { const X = (x + r) * px, Y = (r - y) * px; if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); });
          ctx.closePath();
        }
        ctx.fill();
      }
      n++;
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  return n;
}

/** The shadows' height field for a shader-drawn building layer: null while off. Upload `canvas`
 *  as a texture when `version` changes; the uniforms of core/sun-shadows.ts SUN_SHADOW_GLSL from the rest. */
export interface SunShadowField { canvas: HTMLCanvasElement; version: number; centreMerc: [number, number]; metresPerMerc: number; radius: number; maxHeight: number; azimuth: number; altitude: number; on: boolean }
export function sunShadowField(m: MLMap): SunShadowField | null {
  const s = states.get(m);
  if (!s || !s.field) return null;
  const mc = MercatorCoordinate.fromLngLat(s.centre, 0);
  return { canvas: s.field, version: s.version, centreMerc: [mc.x, mc.y], metresPerMerc: 1 / mc.meterInMercatorCoordinateUnits(), radius: s.look.radius, maxHeight: FIELD_MAX_H, azimuth: s.azimuth, altitude: s.altitude, on: s.altitude > s.look.minAltitude };
}

/** Other casters than the buildings (W3's trees): a layer registers a function that lists them (lng / lat,
 *  height, crown radius); their crowns' shadows join the buildings' in the same union, on the ground only. */
const extraCasters = new WeakMap<MLMap, Map<string, () => RoundCaster[]>>();
export function registerShadowCasters(m: MLMap, key: string, list: (() => RoundCaster[]) | null) {
  const reg = extraCasters.get(m) ?? new Map<string, () => RoundCaster[]>();
  extraCasters.set(m, reg);
  if (list) reg.set(key, list); else reg.delete(key);
  const s = states.get(m);
  if (s) schedule(m, s);
}

/** The round casters' crowns drawn into the same path as the buildings (before its one fill). */
export function crownPaths(ctx: Pick<CanvasRenderingContext2D, 'moveTo' | 'lineTo' | 'closePath'>, size: number, centre: [number, number], casters: RoundCaster[], step: { dx: number; dy: number } | null, look: SunShadowsLook): number {
  if (!step) return 0;
  const ky = 111320, kx = ky * Math.cos((centre[1] * Math.PI) / 180), r = look.radius, px = size / (2 * r);
  let n = 0;
  for (const c of casters) {
    const x = (c.lng - centre[0]) * kx, y = (c.lat - centre[1]) * ky;
    if (Math.abs(x) > r + look.maxLength || Math.abs(y) > r + look.maxLength) continue;
    const pts = crownShadow(x, y, c, step, look.maxLength);
    if (!pts.length) continue;
    pts.forEach(([X0, Y0], i) => { const X = (X0 + r) * px, Y = (r - Y0) * px; if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); });
    ctx.closePath();
    n++;
  }
  return n;
}

function redraw(m: MLMap, s: State) {
  const src = m.getSource(SUN_SHADOWS_SOURCE) as CanvasSource | undefined;
  const layer = m.getLayer(BUILDINGS);
  if (!src) return;
  const sun = sunPlace(s.place, s.time);
  s.altitude = sun.altitude; s.azimuth = sun.azimuth;
  const features = shadowStep(sun.azimuth, sun.altitude, s.look) && layer ? m.querySourceFeatures(layer.source, { sourceLayer: 'buildings' }) : [];
  const casters = shadowStep(sun.azimuth, sun.altitude, s.look) ? [...(extraCasters.get(m)?.values() ?? [])].flatMap((f) => { try { return f(); } catch { return []; } }) : [];
  drawShadows(s.canvas.getContext('2d')!, s.canvas.width, s.centre, features as never, sun.azimuth, sun.altitude, s.look, casters);
  if (s.look.hourly) feather(s.canvas.getContext('2d')!, s.canvas.width, s.look.hourly.feather ?? 0.25);
  if (s.look.heightField) {
    // Half the ground canvas's resolution (3 m per px by default): the facades' shadows, not their edges.
    const fs = Math.max(256, Math.round(s.canvas.width / 2));
    if (!s.field) s.field = document.createElement('canvas');
    if (s.field.width !== fs) s.field.width = s.field.height = fs;
    drawHeightField(s.field.getContext('2d')! as never, fs, s.centre, features as never, sun.azimuth, sun.altitude, s.look);
  } else s.field = undefined;
  s.version++;
  hideHours(m, s);
  m.setLayoutProperty(SUN_SHADOWS_LAYER, 'visibility', sun.altitude > s.look.minAltitude ? 'visible' : 'none');
  // The canvas source uploads only while playing: one frame, then still.
  src.play(); m.triggerRepaint();
  m.once('render', () => src.pause());
}

// The day's shadows drawn once, then blended on the clock (core/sun-shadows.ts `hourly`)
const minuteOf = (t: string) => { const m = /T(\d{2}):(\d{2})/.exec(t); return m ? Number(m[1]) * 60 + Number(m[2]) : Number.NaN; };
function feather(ctx: CanvasRenderingContext2D, size: number, share: number) {
  const r = size / 2, g = ctx.createRadialGradient(r, r, r * (1 - share), r, r, r);
  g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalCompositeOperation = 'destination-in'; ctx.fillStyle = g; ctx.fillRect(0, 0, size, size); ctx.globalCompositeOperation = 'source-over';
}
function buildHours(m: MLMap, s: State, day: string) {
  const step = s.look.hourly!.stepMin, size = s.canvas.width, layer = m.getLayer(BUILDINGS);
  const features = layer ? m.querySourceFeatures(layer.source, { sourceLayer: 'buildings' }) : [];
  const casters = [...(extraCasters.get(m)?.values() ?? [])].flatMap((f) => { try { return f(); } catch { return []; } });
  const mins: number[] = [], frames: HTMLCanvasElement[] = [];
  for (let t = 4 * 60; t <= 22 * 60; t += step) {
    const sun = sunPlace(s.place, `${day}T${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`);
    if (sun.altitude <= s.look.minAltitude) continue;
    const c = document.createElement('canvas'); c.width = c.height = size;
    const ctx = c.getContext('2d')!;
    drawShadows(ctx, size, s.centre, features as never, sun.azimuth, sun.altitude, s.look, casters);
    feather(ctx, size, s.look.hourly!.feather ?? 0.25);
    mins.push(t); frames.push(c);
  }
  s.hours = { day, mins, frames };
  // Each hour its own canvas source, uploaded once (never played again), its layer hidden until the clock is near it;
  // the blend is two layers' opacity
  const corners = squareCorners(s.centre, s.look.radius);
  frames.forEach((c, i) => {
    const id = `${SUN_SHADOWS_SOURCE}-h${i}`;
    if (!m.getSource(id)) m.addSource(id, { type: 'canvas', canvas: c, coordinates: corners, animate: false });
    if (!m.getLayer(id)) m.addLayer({ id, type: 'raster', source: id, minzoom: s.look.minZoom, layout: { visibility: 'none' }, paint: { 'raster-opacity': 0, 'raster-opacity-transition': { duration: 0, delay: 0 }, 'raster-fade-duration': 0, 'raster-resampling': 'linear' } }, m.getLayer(SUN_SHADOWS_LAYER) ? SUN_SHADOWS_LAYER : undefined);
  });
}
function composeHours(m: MLMap, s: State) {
  if (!s.time) return;
  const day = s.time.slice(0, 10);
  if (!s.hours || s.hours.day !== day) buildHours(m, s, day);
  const h = s.hours!, b = hourBlend(h.mins, minuteOf(s.time));
  const sun = sunPlace(s.place, s.time), up = sun.altitude > s.look.minAltitude;
  // Touch the style only on a change, the opacity in steps of 0.05 (every setLayoutProperty / setPaintProperty is a
  // style change, 17 layers a frame were hundreds a second)
  const shown = (s as { shownHours?: Map<string, string> }).shownHours ?? new Map<string, string>();
  (s as { shownHours?: Map<string, string> }).shownHours = shown;
  const set = (id: string, vis: 'visible' | 'none', op: number) => {
    const key = `${vis}|${op}`;
    if (shown.get(id) === key) return;
    shown.set(id, key);
    m.setLayoutProperty(id, 'visibility', vis);
    if (vis === 'visible') m.setPaintProperty(id, 'raster-opacity', op);
  };
  if (m.getLayer(SUN_SHADOWS_LAYER)) set(SUN_SHADOWS_LAYER, 'none', 0);
  h.frames.forEach((_, i) => {
    const id = `${SUN_SHADOWS_SOURCE}-h${i}`;
    if (!m.getLayer(id)) return;
    const k = !b || !up ? 0 : i === b.a ? (b.a === b.b ? 1 : 1 - b.k) : i === b.b ? b.k : 0;
    const q = Math.round(k * 20) / 20;
    set(id, q > 0 ? 'visible' : 'none', Math.round(s.look.opacity * q * 100) / 100);
  });
}
/** Back to the one drawn canvas (a static step): the hours' layers hidden, kept for the next time-lapse. */
function hideHours(m: MLMap, s: State) {
  (s as { shownHours?: Map<string, string> }).shownHours?.clear();
  if (!s.hours) return;
  s.hours.frames.forEach((_, i) => { const id = `${SUN_SHADOWS_SOURCE}-h${i}`; if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', 'none'); });
}
/** The memory of the drawn day freed (a new place, a new look, the shadows off). */
function dropHours(s: State | undefined, m?: MLMap) {
  // The layers go, so their remembered state goes too; otherwise a rebuilt hour whose key matches
  // the old one stays hidden.
  (s as { shownHours?: Map<string, string> } | undefined)?.shownHours?.clear();
  if (!s?.hours) return;
  s.hours.frames.forEach((c, i) => {
    const id = `${SUN_SHADOWS_SOURCE}-h${i}`;
    if (m) { try { if (m.getLayer(id)) m.removeLayer(id); if (m.getSource(id)) m.removeSource(id); } catch { /* the style went away */ } }
    c.width = c.height = 0;
  });
  s.hours = undefined;
}

const pinned = new WeakMap<MLMap, boolean>();
function schedule(m: MLMap, s: State) {
  clearTimeout(s.timer);
  s.timer = setTimeout(() => { if (states.get(m) === s && m.getStyle()) redraw(m, s); }, 150);
}

/** The day's hours drawn again now, from the buildings loaded so far, and blended at the current clock: for a view
 *  whose building tiles came in after the hours were first drawn. False when the map has no hourly shadows. */
export function rebuildSunShadowHours(m: MLMap): boolean {
  const s = states.get(m);
  if (!s?.look.hourly) return false;
  dropHours(s, m);
  s.time = s.timeOf();
  if (s.time) composeHours(m, s);
  m.triggerRepaint();
  return true;
}

/** The Sun's altitude the shadows were last drawn for (the note), NaN with none. */
export const sunShadowsAltitude = (m: MLMap) => states.get(m)?.altitude ?? Number.NaN;

export function setSunShadows(m: MLMap, place: Place, theme: { fx?: unknown }, timeOf: () => string | undefined) {
  const look = sunShadowsLook(theme);
  const has = states.get(m);
  if (!look.enabled) {
    if (has) { clearTimeout(has.timer); dropHours(has, m); states.delete(m); }
    if (m.getLayer(SUN_SHADOWS_LAYER)) m.removeLayer(SUN_SHADOWS_LAYER);
    if (m.getSource(SUN_SHADOWS_SOURCE)) m.removeSource(SUN_SHADOWS_SOURCE);
    return;
  }
  // 4096 px at full quality, 2048 on a mid GPU, 1024 on a weak one (an export draws at level 0: full)
  const size = shadowSizeAt(tierQualityLevel(m), Math.round((2 * look.radius) / look.metresPerPx));
  // A story may pin the square (`fx.sunShadows.centre`): it never follows the camera, and its day, once drawn, is not
  // drawn again for each new tile
  const pin = (theme.fx as { sunShadows?: { centre?: [number, number] } } | undefined)?.sunShadows?.centre;
  const c = pin ? { lng: pin[0], lat: pin[1] } : m.getCenter();
  const timeOf0 = timeOf; timeOf = () => (exporting() ? clockNow.get(m) : undefined) ?? timeOf0();   // in an export, the map's clock (set per frame); in Play the app's
  const s: State = has && has.place.id === place.id && has.canvas.width === size ? { ...has, look, timeOf } : { place, look, timeOf, canvas: document.createElement('canvas'), centre: [c.lng, c.lat], altitude: Number.NaN, azimuth: Number.NaN, version: 0 };
  if (pin && (s.centre[0] !== pin[0] || s.centre[1] !== pin[1])) { if (s.hours) dropHours(s, m); s.centre = [pin[0], pin[1]]; }
  s.canvas.width = s.canvas.height = size;
  s.time = timeOf();
  if (has && has !== s) { clearTimeout(has.timer); dropHours(has, m); }
  if (s === has || (has && s.hours === has.hours && JSON.stringify(has.look) !== JSON.stringify(look))) dropHours(s, m);
  states.set(m, s);
  if (m.getLayer(SUN_SHADOWS_LAYER) && s !== has) m.removeLayer(SUN_SHADOWS_LAYER);
  if (m.getSource(SUN_SHADOWS_SOURCE) && s !== has) m.removeSource(SUN_SHADOWS_SOURCE);
  if (!m.getSource(SUN_SHADOWS_SOURCE)) m.addSource(SUN_SHADOWS_SOURCE, { type: 'canvas', canvas: s.canvas, coordinates: squareCorners(s.centre, look.radius), animate: false });
  if (!m.getLayer(SUN_SHADOWS_LAYER)) m.addLayer({ id: SUN_SHADOWS_LAYER, type: 'raster', source: SUN_SHADOWS_SOURCE, minzoom: look.minZoom, paint: { 'raster-opacity': look.opacity, 'raster-fade-duration': 0, 'raster-resampling': 'linear' } }, anchorOf(m));
  else m.setPaintProperty(SUN_SHADOWS_LAYER, 'raster-opacity', look.opacity);
  pinned.set(m, !!pin);
  if (!wiredMaps.has(m)) {
    wiredMaps.add(m);
    // The view left the square's middle third: a new square round the new centre.
    m.on('moveend', () => {
      const cur = states.get(m);
      if (!cur || pinned.get(m)) return;
      const p = m.getCenter(), ky = 111320, kx = ky * Math.cos((p.lat * Math.PI) / 180);
      if (Math.hypot((p.lng - cur.centre[0]) * kx, (p.lat - cur.centre[1]) * ky) > cur.look.radius / 3) {
        cur.centre = [p.lng, p.lat];
        dropHours(cur, m);   // the day drawn round the old centre
        (m.getSource(SUN_SHADOWS_SOURCE) as CanvasSource | undefined)?.setCoordinates(squareCorners(cur.centre, cur.look.radius));
        schedule(m, cur);
      }
    });
    m.on('sourcedata', (e) => { const cur = states.get(m); if (cur && pinned.get(m) && cur.hours) return; if (cur && e.sourceId === m.getLayer(BUILDINGS)?.source && e.isSourceLoaded) schedule(m, cur); });
    // The story's clock moved the Sun.
    // with `hourly`, the clock's moves blend the day drawn once (no debounce: the time-lapse runs every frame)
    // a clock that moves by minutes (a time-lapse) blends the day drawn once; a jump (a static step at its own hour) draws once, as before
    m.on('render', () => { const cur = states.get(m); if (cur?.look.still && cur.time !== undefined) return; if (cur && cur.timeOf() !== cur.time) { const before = cur.time; cur.time = cur.timeOf(); if (cur.look.hourly && before !== undefined && (cur.hours ? cur.hours.day === cur.time?.slice(0, 10) && Math.abs(minuteOf(cur.time ?? '') - minuteOf(before)) < 60 : Math.abs(minuteOf(cur.time ?? '') - minuteOf(before)) < 30)) composeHours(m, cur); else schedule(m, cur); } });
  }
  schedule(m, s);
}
