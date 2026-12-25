// The sea of sound as a cloud of particles: everything the layer draws that can be said without a GPU. Which cells of
// the 25 m noise grid hold particles and how many (every cell of the grid holds at least one: a cap thins the cells
// evenly, it never empties one), where each particle sits, what it shows at an hour, the night to day animation and
// the field that moves the particles.
//
// What is the estimate and what is decoration: a particle's colour, its height and how many particles a cell shows
// come from the cell's level (the road-class estimate, moved by the illustrative hourly profile of core/noise-waves.ts:
// not traffic counts, not a measurement). The drift and the breathing are decoration: a noise field written here (value
// noise on a hashed lattice, summed in octaves as fBm, its curl as a flow that neither gathers nor empties), wider and
// quicker where the level is higher. Nothing reads a random number or the wall clock: the same clip second gives the
// same particles, so an export repeats frame for frame. With reduced motion the field is off and the animation stands
// on its last (day) state.
import { hourShift } from './noise-waves';
import { cellDb, type NoiseGrid, type NoiseVolumeLook, type SoundAnim } from './noise-volume';

/** Under this level a cell shows no particle (the grid itself keeps the cells from 50 dB by day). */
export const SOUND_FLOOR_DB = 50;
/** The most particles the layer draws. Cluj-Napoca: 101,003 cells; uncapped the plan asks for about 294,000 particles,
 *  capped it gives each cell its one covering particle and shares the other ~59,000 by level. */
export const SOUND_PARTICLE_CAP = 160_000;
/** The show floor fades in over this many dB under the slider's lower end (no pop when a cell crosses it). */
export const FLOOR_FADE_DB = 1.5;
/** How wide (in share of the cell's fullest state) a stacked particle takes to fade in. */
export const RANK_FADE = 0.06;

/** The loudest shift of the hourly profile (the evening peak): the state a cell's particles are counted for. */
export const LOUDEST_SHIFT = (() => { let m = -99; for (let h = 0; h < 24; h += 0.25) m = Math.max(m, hourShift(h)); return m; })();

/** A road level at a local hour on the illustrative hourly profile: low from 23:00 to 03:00, high at 08:00. */
export const levelAt = (db: number, hour: number): number => db + hourShift(hour);
/** A cell's level at a local hour: its roads on the profile, rail and runways as they are, added as energies. */
export const cellLevelAt = (road: number, other: number, hour: number): number => cellDb(road, other, hourShift(hour));

/** fx.soundCity as an animation: `{ from: 23, to: 8, seconds: 10, look?: 'particles' }` (hours, how long the change
 *  takes, and the particle cloud instead of the volumetric one). */
export function readSoundAnim(over: unknown): SoundAnim | null {
  if (!over || typeof over !== 'object' || Array.isArray(over)) return null;
  const o = over as Record<string, unknown>;
  const { from, to } = o, seconds = o.seconds ?? 10;
  if (typeof from !== 'number' || typeof to !== 'number' || typeof seconds !== 'number' || ![from, to, seconds].every(Number.isFinite)) return null;
  // The volumetric cloud is the look unless a step asks for the
  // particles by name.
  return o.look === 'particles' ? { from, to, seconds: Math.max(0, seconds), look: 'particles' } : { from, to, seconds: Math.max(0, seconds) };
}

/** How far the animation is (0 = its first hour, 1 = its last) `elapsed` seconds in: eased, flat at both ends; with
 *  reduced motion it is the last state from the first frame. */
export function animProgress(elapsed: number, seconds: number, reduced = false): number {
  if (reduced || seconds <= 0) return 1;
  const k = Math.min(1, Math.max(0, elapsed / seconds));
  return k * k * k * (k * (k * 6 - 15) + 10);
}

/** The roads' dB shift the animation shows at a progress: a straight mix of the profile at its two hours (so the
 *  cloud grows steadily from the night's to the day's, it does not replay the hours between). */
export function animShift(anim: SoundAnim, k: number): number {
  const a = hourShift(anim.from), b = hourShift(anim.to), t = Math.min(1, Math.max(0, k));
  return a * (1 - t) + b * t;
}

// ---------------------------------------------------------------------------------------------------------------
// The plan: cells and counts.

/** A number in [0, 1) from two integers (a lattice hash; the shader's `sHash` is the same arithmetic on uints). */
export function latticeHash(i: number, j: number): number {
  let h = (Math.imul(i | 0, 73856093) ^ Math.imul(j | 0, 19349663)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export interface ParticlePlan {
  /** The grid indices of the cells that hold particles. */
  cells: Int32Array;
  /** Particles per cell (the same order as `cells`): 1 or more. */
  counts: Uint16Array;
  total: number;
  /** What the plan would hold with no cap. */
  wanted: number;
  /** The share of the stacked particles kept (1 = no cap at work). */
  scale: number;
}

/** Which cells hold particles and how many. Every cell that reaches the floor at the loudest hour holds one covering
 *  particle; above it `perDb` stacked particles per dB over the floor. Over the cap the stacked ones are thinned by one
 *  factor for all cells (the fraction left over is settled by the cell's hash, not dropped), the covering ones never:
 *  with more cells than the cap the plan goes over it rather than leave a cell empty. */
export function planParticles(g: NoiseGrid, look: Pick<NoiseVolumeLook, 'perDb'>, cap = SOUND_PARTICLE_CAP, floor = SOUND_FLOOR_DB): ParticlePlan {
  const cells: number[] = [], extra: number[] = [];
  let sum = 0, wanted = 0;
  for (let k = 0; k < g.count; k++) {
    const top = cellDb(g.road[k], g.other[k], LOUDEST_SHIFT);
    if (top < floor) continue;
    const e = Math.max(0, top - floor) * Math.max(0, look.perDb);
    cells.push(k); extra.push(e); sum += e; wanted += 1 + Math.min(23, Math.round(e));
  }
  const scale = wanted > cap && sum > 0 ? Math.max(0, cap - cells.length) / sum : 1;
  const counts = new Uint16Array(cells.length);
  let total = 0;
  for (let n = 0; n < cells.length; n++) {
    const k = cells[n];
    const more = scale < 1 ? Math.floor(extra[n] * scale + latticeHash(g.i[k], g.j[k])) : Math.round(extra[n]);
    counts[n] = 1 + Math.min(23, more);
    total += counts[n];
  }
  return { cells: Int32Array.from(cells), counts, total, wanted, scale: Math.min(1, scale) };
}

export interface ParticleBuffers {
  count: number;
  /** Per particle: metres east and north of the grid's origin. */
  x: Float32Array; y: Float32Array;
  /** Its cell's roads, its rail / runways, and the cell's level at the loudest hour (dB). */
  road: Float32Array; other: Float32Array; top: Float32Array;
  /** 0 for the cell's covering particle (shown whenever the cell is), else the share of the cell's fullest state from
   *  which this one shows. */
  rank: Float32Array;
  /** Where it floats in the cell's column, 0 (the ground) to 1 (the top). */
  u: Float32Array;
  seed: Float32Array;
  /** The grid index of its cell. */
  cell: Int32Array;
}

/** The particles of a plan. The covering particle sits near its cell's centre, low; the stacked ones are scattered a
 *  little past the cell and up the column. All from the cell's indices and the particle's number in it. */
export function buildParticles(g: NoiseGrid, plan: ParticlePlan): ParticleBuffers {
  const n = plan.total;
  const b: ParticleBuffers = { count: n, x: new Float32Array(n), y: new Float32Array(n), road: new Float32Array(n), other: new Float32Array(n), top: new Float32Array(n), rank: new Float32Array(n), u: new Float32Array(n), seed: new Float32Array(n), cell: new Int32Array(n) };
  let at = 0;
  for (let c = 0; c < plan.cells.length; c++) {
    const k = plan.cells[c], count = plan.counts[c], i = g.i[k], j = g.j[k];
    const top = cellDb(g.road[k], g.other[k], LOUDEST_SHIFT);
    for (let p = 0; p < count; p++, at++) {
      const h = (m: number) => latticeHash(i * 31 + p * 7919 + m, j * 17 + p * 104729 + m * 13);
      const spread = p === 0 ? 0.6 : 1.2;
      b.x[at] = (i + 0.5 + (h(1) - 0.5) * spread) * g.cell;
      b.y[at] = (j + 0.5 + (h(2) - 0.5) * spread) * g.cell;
      b.road[at] = g.road[k]; b.other[at] = g.other[k]; b.top[at] = top;
      b.rank[at] = p === 0 ? 0 : p / count;
      b.u[at] = p === 0 ? h(3) * 0.18 : 0.15 + 0.85 * h(3) ** 1.3;
      b.seed[at] = h(4);
      b.cell[at] = k;
    }
  }
  return b;
}

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** How much of a particle shows (0..1) at its cell's level `db`: nothing under the slider's range (fading in over the
 *  last FLOOR_FADE_DB under its lower end) or over it; the covering particle fully, a stacked one once the level holds
 *  its rank's share of the cell's fullest state. The shader's `vis` is the same. */
export function particleShown(rank: number, db: number, top: number, range: [number, number] = [SOUND_FLOOR_DB, 95], floor = SOUND_FLOOR_DB): number {
  if (db > range[1]) return 0;
  const base = smooth(range[0] - FLOOR_FADE_DB, range[0], db);
  if (rank <= 0) return base;
  const share = Math.min(1, Math.max(0, (db - floor) / Math.max(top - floor, 0.001)));
  return base * smooth(rank - RANK_FADE, rank + RANK_FADE, share);
}

/** The cells (grid indices) that show at least one particle in full at a roads' shift. */
export function coveredCells(b: ParticleBuffers, shift: number, range: [number, number] = [SOUND_FLOOR_DB, 95]): Set<number> {
  const out = new Set<number>();
  for (let n = 0; n < b.count; n++) {
    if (out.has(b.cell[n])) continue;
    if (particleShown(b.rank[n], cellDb(b.road[n], b.other[n], shift), b.top[n], range) >= 0.999) out.add(b.cell[n]);
  }
  return out;
}

/** The cells (grid indices) at or above `db` at a roads' shift: what must be covered. */
export function cellsAtOrAbove(g: NoiseGrid, shift: number, db = SOUND_FLOOR_DB): number[] {
  const out: number[] = [];
  for (let k = 0; k < g.count; k++) if (cellDb(g.road[k], g.other[k], shift) >= db) out.push(k);
  return out;
}

/** How many particles show (at half or more) at a roads' shift, and the metres they stand over the ground summed and
 *  on average (`perDb` m per dB over `base`, each at its share u). */
export function shownAt(b: ParticleBuffers, shift: number, look: Pick<NoiseVolumeLook, 'base' | 'metresPerDb'>, range: [number, number] = [SOUND_FLOOR_DB, 95]): { shown: number; rise: number; meanRise: number } {
  let shown = 0, rise = 0;
  for (let n = 0; n < b.count; n++) {
    const db = cellDb(b.road[n], b.other[n], shift);
    if (particleShown(b.rank[n], db, b.top[n], range) < 0.5) continue;
    shown++; rise += b.u[n] * Math.max(0, db - look.base) * look.metresPerDb;
  }
  return { shown, rise, meanRise: shown ? rise / shown : 0 };
}

// ---------------------------------------------------------------------------------------------------------------
// The draw order: far to near, so the alpha blending piles the near particles over the far ones.

/** The eight directions the particles are sorted for (the view's bearing rounded to 45 degrees). */
export const orderBucket = (bearing: number): number => ((Math.round(bearing / 45) % 8) + 8) % 8;

/** Keeps the bucket in use until the bearing is more than 30 degrees from its direction (no flicker between two). */
export function nextBucket(bearing: number, current: number | null): number {
  if (current === null) return orderBucket(bearing);
  const d = ((((bearing - current * 45) % 360) + 540) % 360) - 180;
  return Math.abs(d) > 30 ? orderBucket(bearing) : current;
}

/** The particles' indices from the farthest to the nearest for a camera looking along the bucket's bearing (0 = north,
 *  clockwise). A counting sort on 25 m bands: the same order on every run. */
export function drawOrder(b: ParticleBuffers, bucket: number, band = 25): Uint32Array {
  const a = (bucket * 45 * Math.PI) / 180, fx = Math.sin(a), fy = Math.cos(a);
  const key = new Int32Array(b.count);
  let lo = Infinity, hi = -Infinity;
  for (let n = 0; n < b.count; n++) { const d = Math.floor((b.x[n] * fx + b.y[n] * fy) / band); key[n] = d; if (d < lo) lo = d; if (d > hi) hi = d; }
  const order = new Uint32Array(b.count);
  if (!b.count) return order;
  const start = new Uint32Array(hi - lo + 2);
  for (let n = 0; n < b.count; n++) start[hi - key[n] + 1]++;
  for (let s = 1; s < start.length; s++) start[s] += start[s - 1];
  for (let n = 0; n < b.count; n++) order[start[hi - key[n]]++] = n;
  return order;
}

// ---------------------------------------------------------------------------------------------------------------
// The field that moves the particles. The GLSL below is the same arithmetic; `particleMotion` is its mirror, so the
// tests can say what the shader does.

/** The field's lattice (m): one cell of the slow noise. */
export const FIELD_SCALE = 180;
/** Lattice cells per second the slow octaves travel (each octave its own way, so the pattern changes, not slides). */
export const FIELD_SPEED = 0.45;

const quintic = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** Value noise in [0, 1): the lattice hash at the four corners, mixed with a quintic fade. */
export function valueNoise(x: number, y: number): number {
  const ix = Math.floor(x), iy = Math.floor(y), wx = quintic(x - ix), wy = quintic(y - iy);
  const a = latticeHash(ix, iy), b = latticeHash(ix + 1, iy), c = latticeHash(ix, iy + 1), d = latticeHash(ix + 1, iy + 1);
  return a + (b - a) * wx + (c + (d - c) * wx - (a + (b - a) * wx)) * wy;
}

/** Two octaves of value noise (fBm), each drifting its own way with `t`; in [0, 1). */
export function fbm(x: number, y: number, t: number): number {
  return (valueNoise(x + 0.31 * t, y + 0.17 * t) * 0.5 + valueNoise(x * 2.03 + 17.3 - 0.23 * t, y * 2.03 + 9.1 + 0.41 * t) * 0.25) / 0.75;
}

const CURL_EPS = 0.08;
/** The curl of the fBm taken as a stream function: a flow with no sources or sinks (finite differences). */
export function curl(x: number, y: number, t: number): [number, number] {
  const a = fbm(x, y, t);
  return [(fbm(x, y + CURL_EPS, t) - a) / CURL_EPS, (a - fbm(x + CURL_EPS, y, t)) / CURL_EPS];
}

/** 0 at the floor, 1 at 30 dB above it: how agitated a particle is. */
export const agitation = (db: number, floor = SOUND_FLOOR_DB) => Math.min(1, Math.max(0, (db - floor) / 30));

/** A particle's move at `seconds` on the clip clock: metres east and north, and the factor on its height (the
 *  breathing). `x`, `y` in metres (any fixed frame), `u` its place in the column, `db` its cell's level, `drift` 0 with
 *  reduced motion. Wider and with a quick small swirl added where louder. */
export function particleMotion(x: number, y: number, u: number, db: number, seconds: number, drift = 1): [number, number, number] {
  if (drift <= 0) return [0, 0, 1];
  const ag = agitation(db), t = seconds * FIELD_SPEED;
  const px = (x + u * 37) / FIELD_SCALE, py = (y - u * 23) / FIELD_SCALE;
  const slow = curl(px, py, t), quick = curl(px * 3.1 + 5.3, py * 3.1 + 2.9, t * 2.6);
  const amp = drift * (3 + 15 * ag);
  const breath = 1 + drift * (0.1 + 0.18 * ag) * (2 * valueNoise(px * 0.6 + 71.3 + t * 0.5, py * 0.6 + 13.7 - t * 0.35) - 1);
  return [amp * (slow[0] + 0.35 * ag * quick[0]), amp * (slow[1] + 0.35 * ag * quick[1]), breath];
}

/** The same field for the vertex shader (GLSL ES 3.00: the hash works on uints, as `latticeHash` does on int32). */
export const FIELD_GLSL = /* glsl */ `
float sHash(vec2 c) {
  uint h = (uint(int(c.x)) * 73856093u) ^ (uint(int(c.y)) * 19349663u);
  h = (h ^ (h >> 15)) * 2246822519u;
  h = (h ^ (h >> 13)) * 3266489917u;
  return float(h ^ (h >> 16)) / 4294967296.0;
}
float sNoise(vec2 p) {
  vec2 i = floor(p), f = p - i;
  vec2 w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = sHash(i), b = sHash(i + vec2(1.0, 0.0)), c = sHash(i + vec2(0.0, 1.0)), d = sHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, w.x), mix(c, d, w.x), w.y);
}
float sFbm(vec2 p, float t) {
  return (sNoise(p + vec2(0.31, 0.17) * t) * 0.5 + sNoise(p * 2.03 + vec2(17.3, 9.1) + vec2(-0.23, 0.41) * t) * 0.25) / 0.75;
}
vec2 sCurl(vec2 p, float t) {
  const float e = ${CURL_EPS};
  float a = sFbm(p, t);
  return vec2(sFbm(p + vec2(0.0, e), t) - a, a - sFbm(p + vec2(e, 0.0), t)) / e;
}
/** xy: metres east and north; z: the factor on the height. */
vec3 sMotion(vec2 at, float u, float db, float seconds, float drift) {
  if (drift <= 0.0) return vec3(0.0, 0.0, 1.0);
  float ag = clamp((db - ${SOUND_FLOOR_DB.toFixed(1)}) / 30.0, 0.0, 1.0), t = seconds * ${FIELD_SPEED};
  vec2 p = (at + u * vec2(37.0, -23.0)) / ${FIELD_SCALE.toFixed(1)};
  vec2 flow = sCurl(p, t) + 0.35 * ag * sCurl(p * 3.1 + vec2(5.3, 2.9), t * 2.6);
  float breath = 1.0 + drift * (0.1 + 0.18 * ag) * (2.0 * sNoise(p * 0.6 + vec2(71.3 + t * 0.5, 13.7 - t * 0.35)) - 1.0);
  return vec3(drift * (3.0 + 15.0 * ag) * flow, breath);
}`;
