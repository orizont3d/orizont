// The noise blanket: everything the layer draws that can be said without a GPU. Close to the streets it is a low
// coloured haze with small bright points in it; from above it is one surface that stands as high as the noise and
// undulates slowly. Which of the two shows is a function of the map's zoom alone (blanketMix), so a camera move
// crosses from one to the other with no cut.
//
// What is the estimate and what is decoration: the colour (the 5 dB bands of the clip's legend), where the blanket
// lies (the cells at or over the floor) and how high it stands come from the cell's level (the road-class estimate
// moved by the illustrative hourly profile: not traffic counts, not a measurement). The haze's shapes and drift, the
// surface's undulation and the points' twinkle are decoration. Nothing reads a random number or the wall clock: the
// same clip second gives the same frame. With reduced motion nothing moves and the points do not twinkle.
import { cellDb, type NoiseGrid } from './noise-volume';
import { OFFICIAL_RAMP } from './sound-legend';
import { latticeHash, LOUDEST_SHIFT, SOUND_FLOOR_DB } from './sound-particles';

// ---------------------------------------------------------------------------------------------------------------
// Haze or surface: the zoom decides.

/** At this zoom and closer only the haze shows; at WAVE_ZOOM and farther only the surface. */
export const FOG_ZOOM = 16.5;
export const WAVE_ZOOM = 15;

/** The share of the haze (with its points) and of the surface at a zoom: the surface alone up to zoom 15, the haze
 *  alone from 16.5, a smoothstep between them (flat at both ends, so nothing starts or stops abruptly). The two always
 *  add up to 1. */
export function blanketMix(zoom: number): { fog: number; wave: number } {
  const t = Math.min(1, Math.max(0, (zoom - WAVE_ZOOM) / (FOG_ZOOM - WAVE_ZOOM)));
  const fog = t * t * (3 - 2 * t);
  return { fog, wave: 1 - fog };
}

// ---------------------------------------------------------------------------------------------------------------
// The colour: stepped 5 dB bands, the clip legend's.

/** Under the first band (50 dB): a muted green, drawn at BAND_QUIET_ALPHA of the layer's opacity. */
export const BAND_QUIET = '#4bd1a0';
export const BAND_QUIET_ALPHA = 0.35;
/** The band colours in order: [under 50, 50-55, 55-60, 60-65, 65-70, 70-75, 75-80, 80 and over]. */
export const BLANKET_BANDS: string[] = [BAND_QUIET, ...OFFICIAL_RAMP.map(([, c]) => c)];
const BAND_FROM = OFFICIAL_RAMP[0][0], BAND_STEP = 5;

/** The band a level falls in: 0 under 50 dB, 1 for 50 up to 55, ... 7 from 80 up. A band holds its lower edge. */
export function bandIndex(db: number): number {
  return Math.min(BLANKET_BANDS.length - 1, Math.max(0, Math.floor((db - BAND_FROM) / BAND_STEP) + 1));
}
/** The colour of a level (one of the eight, never a mix) and the factor on its opacity. */
export const bandColour = (db: number): string => BLANKET_BANDS[bandIndex(db)];
export const bandAlpha = (db: number): number => (bandIndex(db) === 0 ? BAND_QUIET_ALPHA : 1);

/** The same for the shaders: `uBandRgb[8]` holds BLANKET_BANDS; `bBand(db)` gives the colour and the opacity factor.
 *  One array read, no loop. */
export const BAND_GLSL = /* glsl */ `
uniform vec3 uBandRgb[8];
vec4 bBand(float db) {
  int k = int(clamp(floor((db - ${BAND_FROM.toFixed(1)}) / ${BAND_STEP.toFixed(1)}) + 1.0, 0.0, 7.0));
  return vec4(uBandRgb[k], k == 0 ? ${BAND_QUIET_ALPHA} : 1.0);
}`;

// ---------------------------------------------------------------------------------------------------------------
// The haze: low over the ground.

/** The haze's top over the ground (m) at a level: 3 m at the floor, 25 m at 30 dB over it and above. */
export const FOG_LOW = 3, FOG_HIGH = 25;
export function fogTop(db: number, floor = SOUND_FLOOR_DB): number {
  return FOG_LOW + (FOG_HIGH - FOG_LOW) * Math.min(1, Math.max(0, (db - floor) / 30));
}

// ---------------------------------------------------------------------------------------------------------------
// The surface's undulation (decoration).

/** The most the surface moves up or down (m) at the loudest levels. */
export const SWELL_M = 4;
/** The undulation at a point (metres east and north) and clip second: two slow crossing waves, larger where louder,
 *  none where the surface lies on the ground or with reduced motion. The vertex shader does the same sums. */
export function waveSwell(x: number, y: number, db: number, base: number, seconds: number, reduced = false): number {
  if (reduced || db <= base) return 0;
  const lvl = Math.min(1, Math.max(0, (db - base) / 30));
  return SWELL_M * (0.3 + 0.7 * lvl) * (0.6 * Math.sin(0.011 * x + 0.013 * y + seconds * 0.5) + 0.4 * Math.sin(0.023 * x - 0.017 * y - seconds * 0.31));
}

// ---------------------------------------------------------------------------------------------------------------
// The sparkles: small bright points in the haze.

/** The most points the layer draws. */
export const SPARKLE_CAP = 40_000;
/** At most this many in one 25 m cell. */
export const SPARKLE_PER_CELL = 3;
/** A point's brightness with reduced motion (and the middle of its range otherwise). */
export const TWINKLE_STILL = 0.6;

/** A point's brightness (0.15 to 1) at a clip second: a slow pulse (one every 3 to 8 s, by the seed) starting at the
 *  seed's own phase, sharpened so the point is dim most of the time and bright briefly. The same seed and second
 *  give the same value; with reduced motion it is TWINKLE_STILL for every point at every second. */
export function twinkle(seed: number, seconds: number, reduced = false): number {
  if (reduced) return TWINKLE_STILL;
  const rate = 0.125 + 0.2 * ((seed * 7.31) % 1);
  const s = 0.5 + 0.5 * Math.sin(2 * Math.PI * (seed * 13.7 + rate * seconds));
  return 0.15 + 0.85 * s * s * s;
}
/** The same for the vertex shader (`still` > 0.5 = reduced motion). */
export const TWINKLE_GLSL = /* glsl */ `
float bTwinkle(float seed, float seconds, float still) {
  if (still > 0.5) return ${TWINKLE_STILL};
  float rate = 0.125 + 0.2 * fract(seed * 7.31);
  float s = 0.5 + 0.5 * sin(6.28318530718 * (seed * 13.7 + rate * seconds));
  return 0.15 + 0.85 * s * s * s;
}`;

/** A point's size on screen (CSS px): 4 at the floor, 8 at 30 dB over it, times `scale`. */
export const sparkleSize = (db: number, floor = SOUND_FLOOR_DB, scale = 1): number => (4 + 4 * Math.min(1, Math.max(0, (db - floor) / 30))) * scale;

export interface SparkleBuffers {
  count: number;
  /** Per point: metres east and north of the grid's origin. */
  x: Float32Array; y: Float32Array;
  /** Its cell's roads and its rail / runways (dB). */
  road: Float32Array; other: Float32Array;
  /** Where it sits in the haze's thickness, 0 (the ground) to 1 (the haze's top). */
  u: Float32Array;
  seed: Float32Array;
}

/** The points: more where louder (a cell at the floor holds one in about ten cells, a cell 30 dB over it up to
 *  SPARKLE_PER_CELL), thinned by one factor for all cells when the grid asks for more than the cap; which cells keep
 *  theirs is settled by the cell's hash. Never more than `cap`. */
export function planSparkles(g: NoiseGrid, cap = SPARKLE_CAP, floor = SOUND_FLOOR_DB): SparkleBuffers {
  const want = new Float32Array(g.count);
  let sum = 0;
  for (let k = 0; k < g.count; k++) {
    const top = cellDb(g.road[k], g.other[k], LOUDEST_SHIFT);
    if (top < floor) continue;
    const lvl = Math.min(1, (top - floor) / 30);
    want[k] = 0.1 + (SPARKLE_PER_CELL - 0.1) * lvl * lvl;
    sum += want[k];
  }
  // 2 % under the cap: the hash settles the fractions, so the total wanders a little around the sum.
  const scale = sum > cap * 0.98 ? (cap * 0.98) / sum : 1;
  const xs: number[] = [], ys: number[] = [], road: number[] = [], other: number[] = [], us: number[] = [], seeds: number[] = [];
  for (let k = 0; k < g.count && xs.length < cap; k++) {
    if (want[k] <= 0) continue;
    const i = g.i[k], j = g.j[k];
    const n = Math.min(SPARKLE_PER_CELL, Math.floor(want[k] * scale + latticeHash(i + 9173, j - 4421)));
    for (let p = 0; p < n && xs.length < cap; p++) {
      const h = (m: number) => latticeHash(i * 37 + p * 6007 + m, j * 23 + p * 15013 + m * 11);
      xs.push((i + h(1)) * g.cell); ys.push((j + h(2)) * g.cell);
      road.push(g.road[k]); other.push(g.other[k]); us.push(h(3)); seeds.push(h(4));
    }
  }
  return { count: xs.length, x: Float32Array.from(xs), y: Float32Array.from(ys), road: Float32Array.from(road), other: Float32Array.from(other), u: Float32Array.from(us), seed: Float32Array.from(seeds) };
}

/** Their size
 *  and brightness factor by zoom, 0.3 at zoom 13 and farther, full from zoom 16 (the close steps), linear between. */
export const sparkleZoomK = (zoom: number): number => Math.min(1, Math.max(0.3, 0.3 + ((zoom - 13) / 3) * 0.7));
