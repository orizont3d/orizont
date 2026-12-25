// The wind as flowing streaks over the map: the hourly wind of ONE point (Open-Meteo archive, ERA5 reanalysis, level
// B) replayed faster than it blew. Everything here is pure: a streak is a function of the story time, the seed and
// the box it lives in, so two renders of a clip give the same frames (N7).
//
// What is data and what is drawn:
// - DATA: the speed and the direction of each hour. The field is spatially UNIFORM at every instant (one point has
//   no gradient): all streaks move by the same displacement D(t), the integral of the replayed wind.
// - DRAWN: where the streaks start (a jittered grid), how long they live, their fade, the box they wrap in, and the
//   small `drawnTurbulence` wobble (the curl of a few sines, divergence free). The wobble is never data and the note
//   says so (windFlowNote).
//
// Conventions:
// - direction = where the wind blows FROM, degrees clockwise from north (WMO); a wind from 270 moves the streaks east.
// - the scale: a wind of S km/h moves a streak by S x `travel` metres of map per second of story time, and draws it
//   S x `travel` x `trail` metres long (steady wind). Neither is a distance a smell or the air travels.
// - calm: an hour under `calmKmh` (2 km/h, the threshold of the day's analysis, pipeline smell_green.py) or without
//   a value moves nothing and draws nothing (null over wrong).
// - the season replay keeps the analysis' hours: the local hours `dayFrom`..`dayTo` (8..20), in order.

export type WindFlowMode = 'season' | 'dominant' | 'series' | 'arrows' | 'still';
/** Version 2: the comet trails of the cartographic wind maps, or the speed lines of a comic drawn in ink. */
export type WindFlowStyle = 'comet' | 'manga';

/** A place a smell is ASSUMED to come from (version 2): the wind picks its color up within `reach` and carries it
 *  `carry` metres of map along the particle's path. Geometry: inline (`at`, `line`, `polygon`, lng / lat), the
 *  features of one of the place's sources (`source` + `where`, every pair equal), or `ambient` (everywhere). */
export interface WindEmitter {
  /** The smell family: gives the color, the reach and the carry (core/wind-flow-tint.ts, the smell modules' numbers). */
  family?: 'flowers' | 'wood' | 'waste' | 'smog';
  /** A color instead of the family's. */
  color?: string;
  /** 0..1, how much of the tint a particle takes at the source. */
  strength?: number;
  /** Metres around the geometry within which a particle picks the tint up (the family's first sketch ring). */
  reach?: number;
  /** Metres of map a particle carries the tint before it is neutral ink again (the family's outermost sketch ring). */
  carry?: number;
  at?: [number, number] | [number, number][];
  line?: [number, number][];
  polygon?: [number, number][];
  ambient?: boolean;
  source?: string;
  where?: Record<string, string | number | boolean | null>;
  /** With `source`: only the features whose `months` hold this month (features without months pass). */
  month?: number;
}
/** manga, where a particle carries a tint. replace: the particle is drawn ONLY in the spot color (the ink stroke fades
 *  out as the tint rises and the colored one takes its place on the path, at the ink's width); beside: the ink stroke
 *  stays and the spot color is a second, parallel stroke. A comet is one stroke either way (its color is mixed). */
export type WindTintMode = 'replace' | 'beside';
export type WindFlowQuality = 'auto' | 'full' | 'balanced' | 'light' | 'minimal';

export interface WindFlowLook {
  enabled: boolean;
  /** season: the window's daytime hours replayed in order; dominant: only the window's dominant sector, steady (for
   *  stills); arrows: static arrows along the dominant direction (what reduced motion shows); still: no wind at all
   *  (fog): the particles hover and the tint gathers around its sources. */
  mode: WindFlowMode;
  /** The prepared series to load: data/<place>/wind-flow-<window>.json (pipeline/sources/wind_flow_hours.py). */
  window: string;
  /** Other windows fetched ahead (comma separated), so a later step finds them loaded. */
  preload: string;
  /** An explicit series instead of a file: [km/h, degrees FROM] per hour, replayed as given (no daytime filter). */
  series: [number | null, number | null][] | 'now' | null;   // 'now': the forecast's median wind now (manifest mm_now_wind_*), no number by hand
  /** Story seconds one day of the window lasts (its `dayFrom`..`dayTo` hours share them equally). */
  secondsPerDay: number;
  /** The story time (seconds) at which the replay's first hour starts; the replay loops when `loop`. */
  startAt: number;
  loop: boolean;
  /** The local hours replayed and the calm threshold: the day's analysis (8..20, 2 km/h). */
  dayFrom: number; dayTo: number; calmKmh: number;
  /** Streaks per square kilometre of the box (capped at WIND_FLOW_MAX in all). */
  density: number;
  /** Half the side of the box the streaks live in (m), around `center` (lng, lat; null = the place's center). */
  radius: number;
  center: [number, number] | null;
  /** The trail: seconds of story time a streak keeps behind its head. */
  trail: number;
  /** Metres of map per story second per km/h of wind (the documented scale above). */
  travel: number;
  /** Seconds a streak lives before it starts again elsewhere on its grid cell. */
  life: number;
  /** The streak's width at its head, in pixels at the box's center. */
  width: number;
  /** '' = the theme's neutral ink (text-secondary): the data colors of a map are exclusive. */
  color: string;
  opacity: number;
  /** 0..1: the DRAWN wobble (0 = straight, the data only). */
  drawnTurbulence: number;
  /** Under reduced motion: static arrows along the dominant direction, the streaks frozen, or nothing. */
  reducedMotion: 'arrows' | 'still' | 'hide';
  quality: WindFlowQuality;
  /** Metres over the ground at the box's center. */
  height: number;
  seed: number;
  minZoom: number;
  // ---- version 2 (core/wind-flow-particles.ts) ----
  /** comet: a bright head and a fading tail; manga: ink speed lines tapered at both ends, the tint a parallel stroke. */
  style: WindFlowStyle;
  /** The basemap under the lines: decides the ink, the halo and which variant of a data color a tint takes. */
  backdrop: 'light' | 'dark';
  /** view: the particles fill the whole viewport at any zoom, pitch and bearing; box: the version 1 layout (the box
   *  of `radius` around `center`, `density` per km², `travel` in metres). */
  coverage: 'view' | 'box';
  /** view: pixels between neighboring particles (constant per screen area at every zoom). */
  spacing: number;
  /** view: pixels per story second per km/h of wind. */
  speed: number;
  /** The most particles drawn at full quality (never above WIND_FLOW_MAX); the spacing grows to respect it. */
  maxParticles: number;
  /** Story seconds of moving average over the replayed hours (0 = every hour as it is). Only real hours enter it. */
  smooth: number;
  /** The halo around a comet (0 = none) and its color ('' = the backdrop's). */
  halo: number; haloColor: string;
  /** The head's dot, as a multiple of the width (0 = none). */
  headDot: number;
  /** manga: where the stroke is thickest, 0 = at the head .. 1 = at the tail. */
  taper: number;
  /** manga: 0..1, how much the strokes' LENGTH and WEIGHT vary (never their direction). */
  variation: number;
  /** manga: 0..1, how much the strokes gather in loose bundles. */
  bundles: number;
  /** The mark of a particle that barely moves (px): the air stands still, the particle stays. */
  minLength: number;
  /** The opacity kept in calm, as a share of the full one. */
  calmOpacity: number;
  /** The comet's color by the wind's speed on a FIXED scale, as stops [share of `rampMaxKmh`, color]; the carried tint
   *  is mixed over it. Only on the grid's field; empty = `color`. */
  ramp?: [number, string][]; rampMaxKmh?: number;
  /** The places a smell is assumed to come from; the wind carries their color. */
  emitters: WindEmitter[];
  /** Metres a tint is carried, for every emitter (0 = each family's own sketch size). */
  carry: number;
  /** 0..1 on every tint. */
  tintStrength: number;
  /** manga: what a tinted particle draws (replace = only the color; beside = the ink plus a parallel colored stroke). */
  tintMode: WindTintMode;
  /** How many times closer than the field the particles that carry a tint are seeded (1 = only the field's own;
   *  up to 4). They are drawn only while tinted, and only at the two upper quality tiers. */
  tintDensity: number;
  /** still: the DRAWN hover of a particle (px) and the story seconds over which the tint gathers. */
  stillDrift: number; accumulate: number;
  // ---- the field on a grid (core/wind-grid.ts, core/wind-flow-grid.ts) ----
  /** '' = the one point series above (the default). A name = the particles follow the gridded field of that set
   *  (data/wind-grid/<place>/<grid>/, pipeline/sources/wind_grid.py); a set that is missing draws nothing. */
  grid: string;
  /** The local hour (0-23) of the set that is held; -1 = its hours replayed in order over `gridSeconds`. */
  gridHour: number;
  /** Story seconds the set's whole day lasts when its hours are replayed. */
  gridSeconds: number;
}

export const WIND_FLOW: WindFlowLook = {
  enabled: false, mode: 'season', window: 'winter', preload: '', series: null, secondsPerDay: 0.1, startAt: 0, loop: true,
  dayFrom: 8, dayTo: 20, calmKmh: 2, density: 10, radius: 6000, center: null, trail: 0.3, travel: 300, life: 3, width: 2,
  color: '', opacity: 0.55, drawnTurbulence: 0, reducedMotion: 'arrows', quality: 'auto', height: 0, seed: 19, minZoom: 9,
  style: 'comet', backdrop: 'light', coverage: 'view', spacing: 40, speed: 14, maxParticles: 4000, smooth: 0.35, halo: 0.7, haloColor: '',
  headDot: 1.3, taper: 0.35, variation: 0.6, bundles: 0.8, minLength: 7, calmOpacity: 0.6, emitters: [], carry: 0, tintStrength: 1, tintMode: 'replace', tintDensity: 2.5,
  stillDrift: 3, accumulate: 4, grid: '', gridHour: 14, gridSeconds: 12,
};

/** What a style and a backdrop change in the defaults: applied only where the look still holds the default, so a
 *  value a story names is kept (resolveLook). */
export const WIND_FLOW_PRESETS: { style: Record<WindFlowStyle, Partial<WindFlowLook>>; backdrop: Record<'light' | 'dark', Partial<WindFlowLook>> } = {
  style: {
    comet: { width: 3, opacity: 0.85, trail: 0.6 },
    manga: { width: 3.2, opacity: 1, trail: 0.5, halo: 0, headDot: 0, spacing: 34, minLength: 10, color: '#161616' },
  },
  backdrop: { light: {}, dark: { halo: 0.6, opacity: 0.8 } },
};

/** The look a layer draws: the style's and the backdrop's presets laid over the defaults a story did not change.
 *  The version 1 parameters keep their meaning; `radius`, `center`, `density` and `travel` shape the layout only
 *  under `coverage: 'box'`. */
export function resolveLook(look: WindFlowLook): WindFlowLook {
  const out = { ...look } as Record<string, unknown>, base = WIND_FLOW as unknown as Record<string, unknown>;
  const style: WindFlowStyle = look.style === 'manga' ? 'manga' : 'comet', backdrop = look.backdrop === 'dark' ? 'dark' : 'light';
  for (const preset of [WIND_FLOW_PRESETS.backdrop[backdrop], WIND_FLOW_PRESETS.style[style]])
    for (const [k, v] of Object.entries(preset)) if (out[k] === base[k]) out[k] = v;
  out.style = style; out.backdrop = backdrop; out.coverage = look.coverage === 'box' ? 'box' : 'view';
  out.tintMode = look.tintMode === 'beside' ? 'beside' : 'replace';
  out.emitters = Array.isArray(look.emitters) ? look.emitters : [];
  return out as unknown as WindFlowLook;
}

/** The hard cap on streaks, whatever the density and the box. */
export const WIND_FLOW_MAX = 6000;

/** One hour of wind: km/h and degrees FROM; null = no value. `hour` = the local hour of the day, when known. */
export interface WindHour { kmh: number | null; from: number | null; hour?: number | null }

/** The prepared file (pipeline/sources/wind_flow_hours.py): every hour of the window in order, three parallel lists. */
export interface WindFlowFile {
  place?: string; window?: string; from?: string; to?: string;
  hour: number[]; kmh: (number | null)[]; dir: (number | null)[];
  source?: string; license?: string; extracted?: string;
}

const RAD = Math.PI / 180;
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** The file's hours of the local hours `dayFrom`..`dayTo` (inclusive), in order. A malformed file gives none. */
export function daytimeHours(file: WindFlowFile | null | undefined, dayFrom: number, dayTo: number): WindHour[] {
  if (!file || !Array.isArray(file.hour) || !Array.isArray(file.kmh) || !Array.isArray(file.dir)) return [];
  const out: WindHour[] = [];
  const n = Math.min(file.hour.length, file.kmh.length, file.dir.length);
  for (let i = 0; i < n; i++) {
    const h = file.hour[i];
    if (!finite(h) || h < dayFrom || h > dayTo) continue;
    out.push({ kmh: finite(file.kmh[i]) ? file.kmh[i] : null, from: finite(file.dir[i]) ? file.dir[i] : null, hour: h });
  }
  return out;
}

/** An explicit series ([km/h, degrees FROM] per hour) as hours. */
export function seriesHours(series: WindFlowLook['series']): WindHour[] {
  if (!Array.isArray(series)) return [];
  return series.map((s) => ({ kmh: Array.isArray(s) && finite(s[0]) ? s[0] : null, from: Array.isArray(s) && finite(s[1]) ? s[1] : null }));
}

export const isCalm = (h: WindHour, calmKmh: number) => !finite(h.kmh) || !finite(h.from) || h.kmh < calmKmh;

/** The drawn velocity of an hour, metres of map per story second, x east and y north: zero when calm. A wind FROM
 *  270 degrees gives (+speed, 0): it blows toward the east. */
export function drawnVelocity(h: WindHour, travel: number, calmKmh: number): [number, number] {
  if (isCalm(h, calmKmh)) return [0, 0];
  const to = ((h.from as number) + 180) * RAD, s = (h.kmh as number) * travel;
  return [Math.sin(to) * s, Math.cos(to) * s];
}

export const SECTORS_8 = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
/** The 45 degree compass sector a direction falls in, N first (sector 0 spans -22.5 to +22.5), as the analysis does. */
export const sector8 = (deg: number) => Math.floor(((((deg % 360) + 360) % 360) + 22.5) / 45) % 8;

export interface Dominant {
  /** The sector the wind comes from most often, its name and its center (degrees FROM). */
  sector: number; name: (typeof SECTORS_8)[number]; fromDeg: number;
  /** Its share (0..1) of the hours that are not calm, and those hours. */
  share: number; hours: number;
  /** The mean speed (km/h) of the hours in that sector. */
  meanKmh: number;
  /** The share of every sector, N first. */
  shares: number[];
}

/** The dominant sector of a series: null when no hour has a direction. Ties go to the first sector from north. */
export function dominantOf(hours: WindHour[], calmKmh: number): Dominant | null {
  const count = new Array<number>(8).fill(0), speed = new Array<number>(8).fill(0);
  let n = 0;
  for (const h of hours) {
    if (isCalm(h, calmKmh)) continue;
    const s = sector8(h.from as number);
    count[s]++; speed[s] += h.kmh as number; n++;
  }
  if (!n) return null;
  let top = 0;
  for (let i = 1; i < 8; i++) if (count[i] > count[top]) top = i;
  return { sector: top, name: SECTORS_8[top], fromDeg: top * 45, share: count[top] / n, hours: n, meanKmh: speed[top] / count[top], shares: count.map((c) => c / n) };
}

/** A series laid on the story clock: slot i lasts `dt` seconds from i x dt; `cumX / cumY` are the displacement (m)
 *  at each slot's start (n + 1 values). */
export interface Replay { n: number; dt: number; duration: number; loop: boolean; u: Float64Array; v: Float64Array; cumX: Float64Array; cumY: Float64Array; calm: Uint8Array }

export function buildReplay(hours: WindHour[], o: { dt: number; travel: number; calmKmh: number; loop?: boolean }): Replay {
  const n = hours.length, dt = Math.max(1e-4, o.dt);
  const u = new Float64Array(n), v = new Float64Array(n), cumX = new Float64Array(n + 1), cumY = new Float64Array(n + 1), calm = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const [a, b] = drawnVelocity(hours[i], o.travel, o.calmKmh);
    u[i] = a; v[i] = b; calm[i] = isCalm(hours[i], o.calmKmh) ? 1 : 0;
    cumX[i + 1] = cumX[i] + a * dt; cumY[i + 1] = cumY[i] + b * dt;
  }
  return { n, dt, duration: n * dt, loop: o.loop !== false, u, v, cumX, cumY, calm };
}

/** The replay a look asks for: the season's hours in order, or one steady slot of the dominant sector at its mean
 *  speed (dominant, arrows). Without a dominant sector the steady replay is empty: nothing is drawn. */
export function replayFor(look: Pick<WindFlowLook, 'mode' | 'secondsPerDay' | 'dayFrom' | 'dayTo' | 'travel' | 'calmKmh' | 'loop'>, hours: WindHour[]): Replay {
  if (look.mode === 'still') return buildReplay([{ kmh: null, from: null }], { dt: 1, travel: look.travel, calmKmh: look.calmKmh, loop: true });
  if (look.mode === 'season') {
    const perDay = Math.max(1, Math.round(look.dayTo - look.dayFrom + 1));
    return buildReplay(hours, { dt: look.secondsPerDay / perDay, travel: look.travel, calmKmh: look.calmKmh, loop: look.loop });
  }
  const d = dominantOf(hours, look.calmKmh);
  return buildReplay(d ? [{ kmh: d.meanKmh, from: d.fromDeg }] : [], { dt: 1, travel: look.travel, calmKmh: look.calmKmh, loop: true });
}

/** The slot (the hour of the series) the story time `t` falls in: 0, 1, 2 ... in order, again from 0 when it loops,
 *  the last one held when it does not; -1 for an empty replay or before the start of one that does not loop. */
export function hourIndexAt(r: Replay, t: number): number {
  if (!r.n) return -1;
  if (!r.loop) return t < 0 ? -1 : Math.min(r.n - 1, Math.floor(t / r.dt + 1e-9));
  const k = Math.floor(t / r.dt + 1e-9);
  return ((k % r.n) + r.n) % r.n;
}

/** The displacement (m) every streak has moved by at story time `t`: the integral of the replayed wind from 0,
 *  continuous over the loops (a loop adds the whole series' displacement); written into `out`. */
export function displacementAt(r: Replay, t: number, out: Float64Array | number[]): void {
  if (!r.n) { out[0] = 0; out[1] = 0; return; }
  let loops = 0, tt = t;
  if (r.loop) { loops = Math.floor(t / r.duration); tt = t - loops * r.duration; }
  else tt = Math.min(r.duration, Math.max(0, t));
  const i = Math.min(r.n - 1, Math.max(0, Math.floor(tt / r.dt)));
  const f = tt - i * r.dt;
  out[0] = loops * r.cumX[r.n] + r.cumX[i] + r.u[i] * f;
  out[1] = loops * r.cumY[r.n] + r.cumY[i] + r.v[i] * f;
}

/** A number in [0, 1) from three integers: the same everywhere, no state. */
export function hash01(a: number, b: number, c: number): number {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x7f4a7c15, 0x85ebca6b) ^ Math.imul((c | 0) + 0x165667b1, 0xc2b2ae35)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), h | 1);
  h ^= h + Math.imul(h ^ (h >>> 7), h | 61);
  return ((h ^ (h >>> 14)) >>> 0) / 4294967296;
}

/** The quality level (0 full .. 3 lowest) a look runs at: its own choice, or the map's level under 'auto'. */
export function levelOf(quality: WindFlowQuality, mapLevel: number): number {
  const fixed = { full: 0, balanced: 1, light: 2, minimal: 3 } as const;
  return quality === 'auto' ? Math.min(3, Math.max(0, Math.round(mapLevel))) : fixed[quality] ?? 0;
}

const TIER_COUNT = [1, 0.6, 0.35, 0.2], TIER_SEGMENTS = [10, 8, 5, 3];

/** The box, the grid and the streaks' shape at a quality level. */
export interface FlowField {
  replay: Replay; cols: number; rows: number;
  /** Half the box's side (m) and a grid cell's side (m). */
  half: number; cell: number;
  life: number; trail: number; segments: number; seed: number;
  /** The wobble's amplitude (m): DRAWN, zero at level 3 and at drawnTurbulence 0. */
  wobble: number;
  /** The drawn speed (m per story second) of a wind at the calm threshold: slower than this fades out. */
  calmSpeed: number;
}

export function fieldOf(look: Pick<WindFlowLook, 'density' | 'radius' | 'life' | 'trail' | 'seed' | 'drawnTurbulence' | 'travel' | 'calmKmh'>, replay: Replay, level = 0): FlowField {
  const lv = Math.min(3, Math.max(0, Math.round(level)));
  const half = Math.max(100, look.radius), km2 = (2 * half / 1000) ** 2;
  const count = Math.min(WIND_FLOW_MAX, Math.max(1, look.density * km2)) * TIER_COUNT[lv];
  const cols = Math.max(1, Math.floor(Math.sqrt(count))), cell = (2 * half) / cols;
  const wobble = lv >= 3 ? 0 : Math.min(1, Math.max(0, look.drawnTurbulence)) * cell * 0.6;
  return { replay, cols, rows: cols, half, cell, life: Math.max(0.2, look.life), trail: Math.max(0.01, look.trail), segments: TIER_SEGMENTS[lv], seed: look.seed | 0, wobble, calmSpeed: Math.max(1e-6, look.calmKmh * look.travel) };
}

export const streakCount = (f: FlowField) => f.cols * f.rows;

// The wobble: the curl of a stream function made of three sines, so it has no sources or sinks. Unit amplitude.
const WAVES: [number, number, number, number][] = [[1.0, 0.37, 0.5, 0.11], [-0.61, 1.31, 0.3, 0.17], [1.73, -1.12, 0.2, 0.23]];
function wobbleAt(f: FlowField, x: number, y: number, t: number, out: Float64Array | number[]): void {
  let ox = 0, oy = 0;
  const k0 = (2 * Math.PI) / (f.half * 0.7);
  for (let w = 0; w < WAVES.length; w++) {
    const [ax, ay, weight, hz] = WAVES[w], kx = ax * k0, ky = ay * k0, norm = Math.hypot(ax, ay);
    const c = Math.cos(kx * x + ky * y + 2 * Math.PI * (hz * t + hash01(f.seed, w, 77))) * weight;
    ox += (ay / norm) * c; oy -= (ax / norm) * c;
  }
  out[0] = ox * f.wobble; out[1] = oy * f.wobble;
}

const D0 = new Float64Array(2), D1 = new Float64Array(2), W = new Float64Array(2);
const smooth = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

/**
 * Streak `i` at story time `t`: its points from the head back (x east, y north, metres from the box's center) into
 * `out` (2 x (segments + 1) numbers), and its opacity 0..1 as the return value (0 = nothing to draw).
 * Pure: the same field, i and t give the same numbers. The head is always inside the box (it wraps around); the
 * trail keeps its shape across the wrap, so it may reach past the edge, where the streak is faded anyway.
 */
export function streakAt(f: FlowField, i: number, t: number, out: Float32Array | Float64Array | number[]): number {
  const r = f.replay, K = f.segments;
  if (!r.n || (!r.loop && (t < 0 || t > r.duration))) { for (let j = 0; j <= K; j++) { out[j * 2] = 0; out[j * 2 + 1] = 0; } return 0; }
  const phase = hash01(i, 1, f.seed) * f.life;
  const life = Math.floor((t + phase) / f.life), age = t + phase - life * f.life, born = t - age;
  const cx = i % f.cols, cy = Math.floor(i / f.cols) % f.rows;
  const sx = -f.half + (cx + hash01(i, life * 2 + 2, f.seed)) * f.cell, sy = -f.half + (cy + hash01(i, life * 2 + 3, f.seed)) * f.cell;
  displacementAt(r, born, D0);
  const window = Math.min(f.trail, age), step = f.trail / K, side = 2 * f.half;
  let shift = 0, shiftY = 0, length = 0, px = 0, py = 0;
  for (let j = 0; j <= K; j++) {
    const tj = Math.max(born, t - j * step);
    displacementAt(r, tj, D1);
    let x = sx + D1[0] - D0[0], y = sy + D1[1] - D0[1];
    if (j === 0) { shift = (((x + f.half) % side) + side) % side - f.half - x; shiftY = (((y + f.half) % side) + side) % side - f.half - y; }
    x += shift; y += shiftY;
    if (j > 0) length += Math.hypot(x - px, y - py);
    px = x; py = y;
    if (f.wobble > 0) { wobbleAt(f, x, y, tj, W); x += W[0]; y += W[1]; }
    out[j * 2] = x; out[j * 2 + 1] = y;
  }
  // Calm: the wind of the trail's window, as a share of a wind at the calm threshold. No motion, no streak.
  const moving = window > 1e-6 ? Math.min(1, length / (f.calmSpeed * window)) : 0;
  const a = age / f.life, envelope = smooth(0, 0.15, a) * (1 - smooth(0.75, 1, a));
  const hx = out[0], hy = out[1], edge = Math.min(f.half - Math.abs(hx), f.half - Math.abs(hy)) / (f.half * 0.12);
  return Math.max(0, Math.min(1, moving)) * envelope * Math.min(1, Math.max(0, edge));
}

/** A static arrow: its tail and its tip (m from the box's center). */
export interface Arrow { x0: number; y0: number; x1: number; y1: number }

/** The reduced motion picture: a sparse grid of arrows pointing where the dominant wind blows TO (a wind from 270
 *  degrees points east). Nothing moves; no dominant direction, no arrows. */
export function arrowsOf(half: number, fromDeg: number | null, perSide = 9): Arrow[] {
  if (fromDeg == null || !Number.isFinite(fromDeg)) return [];
  const n = Math.max(1, Math.min(15, Math.round(perSide))), cell = (2 * half) / n, len = cell * 0.55;
  const to = (fromDeg + 180) * RAD, dx = Math.sin(to), dy = Math.cos(to);
  const out: Arrow[] = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const x = -half + (c + 0.5) * cell, y = -half + (r + 0.5) * cell;
    out.push({ x0: x - (dx * len) / 2, y0: y - (dy * len) / 2, x1: x + (dx * len) / 2, y1: y + (dy * len) / 2 });
  }
  return out;
}

/** Metres of ground one pixel covers at the map's center (MapLibre's zoom, 512 px tiles). */
export const metersPerPixel = (lat: number, zoom: number) => (40075016.686 * Math.cos(lat * RAD)) / (512 * 2 ** zoom);

/** The file a window's series is read from, under the place's data. */
export const windFlowPath = (placeId: string, window: string) => `data/${placeId}/wind-flow-${window.replace(/[^a-z0-9-]/gi, '')}.json`;

/** The legend / how-to-read line: what is data and what is drawn. Without the wobble the second sentence is not said. */
export function windFlowNote(lang: 'en' | 'ro', drawnTurbulence = WIND_FLOW.drawnTurbulence): string {
  const swirl = drawnTurbulence > 0;
  return lang === 'ro'
    ? `Vânt: reanaliză orară într-un singur punct, redată accelerat.${swirl ? ' Vârtejul este desenat.' : ''}`
    : `Wind: hourly reanalysis at one point, replayed faster.${swirl ? ' The swirl is drawn.' : ''}`;
}

/** Version 2's line: the wind is data, the color an assumption. Shown wherever the tint is on. */
export function windTintNote(lang: 'en' | 'ro'): string {
  return lang === 'ro'
    ? 'Vânt: reanaliză orară într-un singur punct, redată accelerat. Culoarea arată de unde presupunem că vine un miros, nu o măsurătoare.'
    : 'Wind: hourly reanalysis at one point, replayed faster. Color shows where a smell is assumed to come from, not a measurement.';
}

export const SECTOR_WORDS = {
  en: ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'],
  ro: ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-vest', 'vest', 'nord-vest'],
} as const;

/** The dominant mode's line, for a still: the sector and its share of the daytime hours that are not calm. Empty
 *  without a dominant sector (nothing is said that was not counted). */
export function dominantNote(lang: 'en' | 'ro', d: Dominant | null): string {
  if (!d) return '';
  const pct = (Math.round(d.share * 1000) / 10).toFixed(1);
  return lang === 'ro'
    ? `Vântul bate dinspre ${SECTOR_WORDS.ro[d.sector]} în ${pct.replace('.', ',')} % din orele de zi (${d.hours} ore, fără cele de calm).`
    : `The wind blows from the ${SECTOR_WORDS.en[d.sector]} in ${pct}% of daytime hours (${d.hours} hours, calm ones left out).`;
}
