// The rivers round the place with lights moving DOWNSTREAM along them, and the basin of the place's river as a thin
// dashed outline that fades out before the step ends.
//
// The data (pipeline/sources/rivers_context.py): OpenStreetMap waterways as drawn, upstream first, each with `d_end`,
// the metres its water still runs after the line's end; the basin outline derived from the Copernicus DEM (modelled).
// The pulses are DECORATIVE: they show the direction a line is mapped in, never a measured flow (riverPulsesNotes).
// Reduced motion: the lines stand still, without pulses, and the outline shows whole (no fade).
import type { Lang } from './types';

export const RIVER_PULSES = {
  enabled: false,
  /** The lines: their colour, the pulses' colour (the light at a pulse's peak), the opacity of the whole. */
  color: '#3f9fe0',
  pulseColor: '#d9f1ff',
  opacity: 0.95,
  /** Line widths, px: the place's river and what reaches it (`main`), the other rivers, canals, streams. */
  widthMain: 2.6,
  widthRiver: 1.8,
  widthCanal: 1.4,
  widthStream: 0.9,
  /** Streams drawn only where they reach the place's river (the tributaries); false = every mapped stream. */
  tributariesOnly: true,
  /** The pulses: metres between two on a line, their speed (m/s on the clip's clock; a story's speed, not the water's),
   *  how much of the pulse colour a peak takes (0-1). */
  spacing: 6000,
  speed: 2600,
  pulse: 0.8,
  /** Seconds the lines take to come in at the step's start. */
  fadeIn: 0.8,
  /** The basin outline: on / off, its colour, width (px), dash and gap (metres on the ground, so the dashes stand
   *  still while the camera moves), the seconds it takes to come in, and its fade out: from `basinOutAt` seconds into
   *  the step over `basinOutSeconds` (basinOutAt 0 = it stays to the step's end). */
  basin: true,
  basinColor: '#e8f4ff',
  basinWidth: 1.4,
  basinDash: 1400,
  basinGap: 1000,
  basinIn: 1.2,
  basinOutAt: 0,
  basinOutSeconds: 1.6,
};
export type RiverPulsesLook = typeof RIVER_PULSES;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const smooth = (x: number) => { const c = clamp01(x); return c * c * (3 - 2 * c); };
/** 0 before a, up to 1 between b and c, back to 0 at d. */
export const window4 = (t: number, a: number, b: number, c: number, d: number) => (t < c ? (b > a ? smooth((t - a) / (b - a)) : 1) : d > c ? smooth((d - t) / (d - c)) : 0);

/** The lines' opacity `t` seconds into the step (0-1, times the look's own): coming in over `fadeIn`; whole when still. */
export function riversAlpha(t: number, look: Pick<RiverPulsesLook, 'fadeIn'>, reduced = false): number {
  return reduced || look.fadeIn <= 0 ? 1 : smooth(t / look.fadeIn);
}

/** The basin outline's opacity `t` seconds into the step: in over `basinIn`, whole, then out from `basinOutAt` over
 *  `basinOutSeconds` (smooth both ways, never a pop); 0 when the look has no basin; whole when still. */
export function basinAlpha(t: number, look: Pick<RiverPulsesLook, 'basin' | 'basinIn' | 'basinOutAt' | 'basinOutSeconds'>, reduced = false): number {
  if (!look.basin) return 0;
  if (reduced) return 1;
  if (look.basinOutAt <= 0) return look.basinIn > 0 ? smooth(t / look.basinIn) : 1;
  return window4(t, 0, look.basinIn, look.basinOutAt, look.basinOutAt + Math.max(0, look.basinOutSeconds));
}

/** The pulse's strength (0-1) at a point `d` metres from where its water leaves the data, `t` seconds in: one pulse
 *  every `spacing` metres, moving towards a smaller `d` (downstream) at `speed`; the same formula runs in the shader.
 *  None when still (reduced motion) or without a spacing. */
export function pulseAt(d: number, t: number, look: Pick<RiverPulsesLook, 'spacing' | 'speed'>, reduced = false): number {
  if (reduced || look.spacing <= 0) return 0;
  const ph = (d + t * look.speed) / look.spacing, f = ph - Math.floor(ph);
  const up = smooth((f - 0.78) / (0.97 - 0.78)), down = 1 - smooth((f - 0.97) / (1 - 0.97));
  return up * down;
}

/** Where the pulse that stands at `d0` at t = 0 stands at `t` (metres still to run): it only ever gets smaller. */
export const pulseTravel = (d0: number, t: number, look: Pick<RiverPulsesLook, 'speed'>) => d0 - t * look.speed;

/** The look's clock at `t` seconds into a clip: the seconds since the start of the step that turns the look on (of
 *  the first of them, when steps in a row keep it on: the lines do not come in twice); null on a step without it. */
export function riverClockAt(s: { steps: { duration: number; fx?: unknown }[] }, t: number): number | null {
  const on = (st: { fx?: unknown }) => !!(st.fx as { riverPulses?: { enabled?: boolean } } | undefined)?.riverPulses?.enabled;
  let start = 0, run: number | null = null;
  for (let i = 0; i < s.steps.length; i++) {
    const st = s.steps[i];
    run = on(st) ? run ?? start : null;
    if (t < start + st.duration || i === s.steps.length - 1) return run === null ? null : Math.max(0, t - run);
    start += st.duration;
  }
  return null;
}

let clipClock: number | null = null;
/** The clip (Play, the export) hands the look its clock on every frame (riverClockAt), null when it ends; outside a
 *  clip the layer runs on its own (the seconds since it was added). */
export function setRiverClock(t: number | null) { clipClock = t; }
export const riverClock = () => clipClock;

export type RiverKind = 'rau' | 'canal' | 'parau';
export interface RiverLine { coords: number[][]; kind: RiverKind; main: boolean; dEnd: number }
export interface RiversData { lines: RiverLine[]; basin: number[][] | null; basinKm2: number | null; river: string | null }

interface Feature { geometry?: { type?: string; coordinates?: unknown } | null; properties?: Record<string, unknown> | null }

/** The pipeline's rivers-context.geojson as the layer reads it: the lines as drawn (never reversed), the basin's
 *  ring (null without one: no outline is drawn), its area (null when not said). Anything else is left out. */
export function readRivers(fc: { features?: Feature[] } | null | undefined): RiversData {
  const out: RiversData = { lines: [], basin: null, basinKm2: null, river: null };
  const intakeFirst = (fc?.features ?? []).some((f) => f.geometry?.type === 'Polygon' && f.properties?.kind === 'basin' && f.properties?.closure === 'intake');
  for (const f of fc?.features ?? []) {
    const g = f.geometry, p = f.properties ?? {};
    if (g?.type === 'LineString' && (p.kind === 'rau' || p.kind === 'canal' || p.kind === 'parau')) {
      const coords = g.coordinates as number[][];
      if (Array.isArray(coords) && coords.length > 1) out.lines.push({ coords, kind: p.kind, main: p.main === 1 || p.main === true, dEnd: typeof p.d_end === 'number' && Number.isFinite(p.d_end) ? p.d_end : 0 });
    } else if (g?.type === 'Polygon' && p.kind === 'basin' && (p.closure === 'intake' || !intakeFirst)) {
      const ring = (g.coordinates as number[][][])?.[0];
      if (Array.isArray(ring) && ring.length > 3) { out.basin = ring; out.basinKm2 = typeof p.km2 === 'number' && Number.isFinite(p.km2) ? p.km2 : null; out.river = typeof p.river === 'string' ? p.river : null; }
    }
  }
  // The canal's own basin, closed at its intake, wins over the city's exit one.
  return out;
}

/** The lines the look draws: every river and canal, the streams that reach the place's river (or all of them). */
export const shownLines = (lines: RiverLine[], look: Pick<RiverPulsesLook, 'tributariesOnly'>) => lines.filter((l) => l.kind !== 'parau' || l.main || !look.tributariesOnly);

/** A line's width in px. */
export function widthOf(l: Pick<RiverLine, 'kind' | 'main'>, look: Pick<RiverPulsesLook, 'widthMain' | 'widthRiver' | 'widthCanal' | 'widthStream'>): number {
  return l.kind === 'parau' ? look.widthStream : l.kind === 'canal' ? look.widthCanal : l.main ? look.widthMain : look.widthRiver;
}

/** The ribbons' buffers: 4 vertices and 2 triangles a segment. `position` the segment's end in local metres with its
 *  height (x, y, z); `side` the segment's unit normal in the ground plane; `across` -1 / +1; `d` the phase distance
 *  (rivers: the metres still to run, kept small: each segment starts at its distance modulo the spacing and falls by
 *  its own length, so a pulse crosses segments and confluences without a seam and the shader's fract stays exact;
 *  basin: the metres along the outline); `width` px; `basin` 0 / 1. */
export interface Ribbons { position: Float32Array; /** The same point on MapLibre's unit globe (x = sin lng cos lat, y = sin lat, z = cos lng cos lat), for the globe projection. */ sphere: Float32Array; side: Float32Array; across: Float32Array; d: Float32Array; width: Float32Array; basin: Float32Array; index: Uint32Array; segments: number }

/** The buffers for the shown lines and the basin's ring. `toLocal`: lng / lat to the layer's local metres (x east, y
 *  north); a third coordinate is the height in metres (0 without one). Segments of no length are left out. */
export function buildRibbons(data: RiversData, look: RiverPulsesLook, toLocal: (lng: number, lat: number) => [number, number]): Ribbons {
  const lines = shownLines(data.lines, look);
  const ring = look.basin && data.basin ? data.basin : null;
  let max = 0;
  for (const l of lines) max += l.coords.length - 1;
  if (ring) max += ring.length - 1;
  const position = new Float32Array(max * 12), sphere = new Float32Array(max * 12), side = new Float32Array(max * 8), across = new Float32Array(max * 4), d = new Float32Array(max * 4), width = new Float32Array(max * 4), basin = new Float32Array(max * 4), index = new Uint32Array(max * 6);
  let s = 0;
  const spacing = look.spacing > 0 ? look.spacing : 1;
  const RAD = Math.PI / 180;
  const add = (a: number[], b: number[], ax: number, ay: number, bx: number, by: number, da: number, db: number, w: number, isBasin: number) => {
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
    if (!(len > 0)) return;
    const nx = -dy / len, ny = dx / len, v = s * 4, az = a[2] ?? 0, bz = b[2] ?? 0;
    for (let k = 0; k < 4; k++) {
      const end = k >> 1, o = v + k, ll = end ? b : a, l = ll[0] * RAD, f = ll[1] * RAD;
      position[o * 3] = end ? bx : ax; position[o * 3 + 1] = end ? by : ay; position[o * 3 + 2] = end ? bz : az;
      sphere[o * 3] = Math.sin(l) * Math.cos(f); sphere[o * 3 + 1] = Math.sin(f); sphere[o * 3 + 2] = Math.cos(l) * Math.cos(f);
      side[o * 2] = nx; side[o * 2 + 1] = ny;
      across[o] = k & 1 ? 1 : -1; d[o] = end ? db : da; width[o] = w; basin[o] = isBasin;
    }
    index.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], s * 6);
    s++;
  };
  for (const l of lines) {
    const pts = l.coords.map((c) => toLocal(c[0], c[1]));
    let total = 0;
    for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    let left = l.dEnd + total;                                // metres still to run at the segment's start
    const w = widthOf(l, look);
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const da = left % spacing;
      add(l.coords[i - 1], l.coords[i], a[0], a[1], b[0], b[1], da, da - len, w, 0);
      left -= len;
    }
  }
  if (ring) {
    let along = 0;
    for (let i = 1; i < ring.length; i++) {
      const [ax, ay] = toLocal(ring[i - 1][0], ring[i - 1][1]), [bx, by] = toLocal(ring[i][0], ring[i][1]);
      const len = Math.hypot(bx - ax, by - ay);
      add(ring[i - 1], ring[i], ax, ay, bx, by, along, along + len, look.basinWidth, 1);
      along += len;
    }
  }
  return s === max ? { position, sphere, side, across, d, width, basin, index, segments: s }
    : { position: position.subarray(0, s * 12), sphere: sphere.subarray(0, s * 12), side: side.subarray(0, s * 8), across: across.subarray(0, s * 4), d: d.subarray(0, s * 4), width: width.subarray(0, s * 4), basin: basin.subarray(0, s * 4), index: index.subarray(0, s * 6), segments: s };
}

/** Ground metres a pixel covers at a zoom and latitude (MapLibre's 512 px world): the ribbons' px widths in metres. */
export const metresPerPixel = (zoom: number, lat: number) => (40075016.686 * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** zoom);

/** What the look must say wherever it shows (the legend's lines, a story's howToRead): the pulses are decorative, the
 *  basin is modelled; the basin's line only when there is an outline, its area only when the data has it. */
export function riverPulsesNotes(lang: Lang, data?: Pick<RiversData, 'basin' | 'basinKm2'> | null, look: Pick<RiverPulsesLook, 'basin'> = RIVER_PULSES): string[] {
  const out = [lang === 'ro'
    ? 'Râurile sunt din OpenStreetMap, desenate în sensul curgerii. Pulsurile de lumină sunt decorative: arată sensul, nu un debit măsurat'
    : 'The rivers are from OpenStreetMap, drawn in the direction of flow. The pulses of light are decorative: they show the direction, not a measured flow'];
  if (look.basin && (!data || data.basin)) {
    const km2 = data?.basinKm2;
    out.push(lang === 'ro'
      ? `Linia punctată e conturul bazinului${km2 != null ? `, circa ${km2} km²` : ''}: modelat din Copernicus DEM GLO-30, aproximativ`
      : `The dashed line is the basin outline${km2 != null ? `, about ${km2} km²` : ''}: modelled from the Copernicus DEM GLO-30, approximate`);
  }
  return out;
}
