// The sea of sound: the street noise spread over 25 m cells (pipeline/sources/noise_grid.py) as a translucent sea
// over the ground, drawn as voxels: its height is the dB alone (from the ground, nothing to do with the buildings),
// denser and pinker where it is loud; a histogram slider filters the cells by value; a ruler in the scene states the
// exaggeration. In time: four key states of the day (8, 13, 18, 23 h) from the hourly traffic model of the cars, the
// hours between them mixed linearly (monotone, equal to the state at its hour). An ESTIMATE (road classes, a typical
// hourly profile, not measured), said so.
import { hourShift } from './noise-waves';

/** `form`: 'fog' = coloured particles floating over the city, dense and high where loud; 'surface' = one continuous
 *  translucent sheet; 'columns' = voxel columns; both kept as options. 'blanket' = the noise blanket
 *  (core/sound-blanket.ts): a low haze with sparkles close up, an undulating banded surface from above, crossfaded by
 *  the zoom. */
export interface NoiseVolumeLook { enabled: boolean; form: 'cloud' | 'cloud-flat' | 'fog' | 'blanket' | 'surface' | 'columns'; base: number; metresPerDb: number; opacity: number; slice: number; perDb: number; size: number; softness: number;
  /** The volumetric cloud: metres per dB above 45 (80 dB = 350 m at 10),
   *  the density per metre, the ray's steps. */
  cloudPerDb: number; cloudDensity: number; cloudSteps: number;
  /** The most the cloud may cover anything behind it (0.55: the city shows through even the loudest streets). */
  cloudMaxAlpha: number;
  /** Nonlinear peaks: above `cloudPeakFrom` dB the cloud rises `cloudPeakX` times as steeply, so the
   *  loudest crossings stand as towers of cloud; said in the panel and the ruler. */
  cloudPeakFrom: number; cloudPeakX: number;
  /** The volumetric cloud: the density
   *  per metre of a full cell, the ray's steps, the steps and the step (m) of the march towards the light, how much the
   *  3D noise erodes the edges (0 = the plain columns), the noise's tile (m), the level from which a cell rises as a
   *  tower, the ambient and the lit shares of the colour, the Henyey-Greenstein g, the absorption, the powder term,
   *  the march at half resolution, an optional drift of the noise (m/s, 0 = still; never with reduced motion). */
  cumulusDensity: number; /** The blanket's sparkles, a factor on their 4 to 8 px. */ sparkleScale?: number; /** The sparkles as light on the haze only (no visible point), `sparkleGlowSize` times wider. */ sparkleGlow?: boolean; sparkleGlowSize?: number; /** The haze at every zoom (no surface); its top `fogPerDb` metres per dB above 50 (the relief's rule), grown over `riseSeconds` on the clip clock. */ fogOnly?: boolean; fogPerDb?: number; riseSeconds?: number; /** > 0 measures the cloud's opacity on the vertical column (the same apparent density near and far), this many times the column's optical depth; 0: along the ray, as before. */ cumulusColumn?: number; cumulusSteps: number; cumulusLightSteps: number; cumulusLightStep: number; cumulusErosion: number; cumulusNoiseScale: number; cumulusPeakDb: number;
  cumulusAmbient: number; cumulusGain: number; cumulusPhase: number; cumulusAbsorb: number; cumulusPowder: number; cumulusHalfRes: boolean; cumulusDrift: number;
  /** The cloud's night to day animation (the volumetric 'cloud' and the particle 'fog' forms, core/sound-particles.ts):
   *  set by a step's fx.soundCity `{ from, to, seconds, look? }`; none = the cloud follows the map's clock. */
  anim?: SoundAnim | null }
/** The roads' hour the cloud starts from, the hour it ends on, and how many seconds of the step the change takes;
 *  `look`: 'cloud' = the volumetric cloud, 'particles' = the particle cloud (kept as
 *  an option). */
export interface SoundAnim { from: number; to: number; seconds: number; look?: 'cloud' | 'particles' }
/** The cloud: soft sprites of `size` metres, `perDb` per dB above the floor in
 *  each 50 m block, a gaussian edge of `softness`, `opacity` each (they add up into a dense colour where loud). */
export const NOISE_VOLUME: NoiseVolumeLook = { enabled: false, form: 'cloud', cumulusColumn: 3, sparkleScale: 0.3, sparkleGlow: false, sparkleGlowSize: 6, fogOnly: false, fogPerDb: 0, riseSeconds: 0, cloudPerDb: 4.5, cloudDensity: 0.01, cloudSteps: 80, cloudMaxAlpha: 0.55, cloudPeakFrom: 70, cloudPeakX: 3.5,
  cumulusDensity: 0.03, cumulusSteps: 64, cumulusLightSteps: 5, cumulusLightStep: 12, cumulusErosion: 0.7, cumulusNoiseScale: 220, cumulusPeakDb: 72, cumulusAmbient: 0.35, cumulusGain: 1.1, cumulusPhase: 0.3, cumulusAbsorb: 1, cumulusPowder: 0.6, cumulusHalfRes: true, cumulusDrift: 0, base: 48, metresPerDb: 3, opacity: 0.2, slice: 8, perDb: 0.18, size: 64, softness: 3.2 };

/** The key hours of the day and their dB shift for the roads (the traffic model at that hour). */
export const KEY_HOURS = [8, 13, 18, 23] as const;
export const KEY_SHIFTS = KEY_HOURS.map((h) => hourShift(h));

/** The roads' dB shift at an hour: the key state at a key hour, a straight mix between the two around it (across
 *  midnight from 23 to 8). */
export function keyShift(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  const n = KEY_HOURS.length;
  for (let i = 0; i < n; i++) {
    const a = KEY_HOURS[i], b = KEY_HOURS[(i + 1) % n];
    const span = (b - a + 24) % 24, off = (h - a + 24) % 24;
    if (off <= span) return KEY_SHIFTS[i] + (KEY_SHIFTS[(i + 1) % n] - KEY_SHIFTS[i]) * (span ? off / span : 0);
  }
  return KEY_SHIFTS[0];
}

/** A cell's level: its roads moved by the hour's shift, plus rail and runways, added as energies. */
export function cellDb(road: number, other: number, shift: number): number {
  return 10 * Math.log10(10 ** ((road + shift) / 10) + 10 ** (other / 10));
}

/** The street noise layer's ramp (modules/zgomot), shared by the sea so one legend reads both:
 *  45 green, 55 yellow, 62 orange, 67 orange-red, 72 red, 80 magenta. */
export const VOLUME_STOPS: [number, string][] = [[45, '#4bd1a0'], [55, '#c9d94a'], [62, '#f2b134'], [67, '#f26b3a'], [72, '#e5484d'], [80, '#b4186b']];
export function volumeColour(db: number): [number, number, number] {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];
  const s = VOLUME_STOPS;
  if (db <= s[0][0]) return rgb(s[0][1]);
  for (let i = 1; i < s.length; i++) if (db <= s[i][0]) { const k = (db - s[i - 1][0]) / (s[i][0] - s[i - 1][0]), a = rgb(s[i - 1][1]), b = rgb(s[i][1]); return [0, 1, 2].map((j) => a[j] + (b[j] - a[j]) * k) as [number, number, number]; }
  return rgb(s[s.length - 1][1]);
}

/** The column's height over its roof (m). */
export const columnHeight = (db: number, look: Pick<NoiseVolumeLook, 'base' | 'metresPerDb'>) => Math.max(0, db - look.base) * look.metresPerDb;

export interface NoiseGrid { origin: [number, number]; kx: number; ky: number; cell: number; count: number; i: Int16Array; j: Int16Array; roof: Float32Array; road: Float32Array; other: Float32Array }
/** The header (noise-grid.json) and the int16 rows (noise-grid.bin) as arrays. */
export function readGrid(head: { origin: [number, number]; kx: number; ky: number; cell: number; count: number }, buf: ArrayBuffer): NoiseGrid {
  const v = new Int16Array(buf), n = Math.min(head.count, Math.floor(v.length / 5));
  const g: NoiseGrid = { ...head, count: n, i: new Int16Array(n), j: new Int16Array(n), roof: new Float32Array(n), road: new Float32Array(n), other: new Float32Array(n) };
  for (let k = 0; k < n; k++) { g.i[k] = v[k * 5]; g.j[k] = v[k * 5 + 1]; g.roof[k] = v[k * 5 + 2] / 10; g.road[k] = v[k * 5 + 3] / 10; g.other[k] = v[k * 5 + 4] / 10; }
  return g;
}

/** A cell's centre in lng / lat. */
export const cellCentre = (g: NoiseGrid, k: number): [number, number] => [g.origin[0] + ((g.i[k] + 0.5) * g.cell) / g.kx, g.origin[1] + ((g.j[k] + 0.5) * g.cell) / g.ky];

/** How many cells in each 2 dB bin from `from` to `to` at an hour's shift (the slider's histogram). */
export function histogram(g: NoiseGrid, shift: number, from = 50, to = 80, step = 2): number[] {
  const bins = new Array(Math.ceil((to - from) / step)).fill(0);
  for (let k = 0; k < g.count; k++) {
    const d = cellDb(g.road[k], g.other[k], shift);
    if (d < from) continue;
    bins[Math.min(bins.length - 1, Math.floor((d - from) / step))]++;
  }
  return bins;
}

/** The fog: how many particles a cell holds at its loudest key state, `perDb` per dB above the floor (none at or
 *  under it, at most 24). */
export const fogCount = (dbMax: number, look: Pick<NoiseVolumeLook, 'base' | 'perDb'>) => Math.min(24, Math.max(0, Math.round((dbMax - look.base) * look.perDb)));

/** The share of a cell's particles shown at the hour's level: as many as that level would hold (thinner at night). */
export const fogShare = (dbNow: number, dbMax: number, base: number) => (dbMax <= base ? 0 : Math.max(0, Math.min(1, (dbNow - base) / (dbMax - base))));

/** The cloud's height at a level: `cloudPerDb` m per dB above 45 up to `cloudPeakFrom`, `cloudPeakX` times that above it. */
export function cloudHeight(db: number, look: Pick<NoiseVolumeLook, 'cloudPerDb' | 'cloudPeakFrom' | 'cloudPeakX'>): number {
  const k = look.cloudPerDb, knee = look.cloudPeakFrom;
  if (db <= 45) return 0;
  return db <= knee ? (db - 45) * k : (knee - 45) * k + (db - knee) * k * look.cloudPeakX;
}

/** What the volumetric cloud takes from the estimate and what is decoration: the cover of a cell, 0 at 45 dB to 1 at
 *  65 dB, full from `peakDb` (a tower); the shapes inside are 3D noise. */
export function cloudCover(db: number, peakDb = NOISE_VOLUME.cumulusPeakDb): number {
  const t = Math.min(1, Math.max(0, (db - 45) / 20));
  return db >= peakDb ? 1 : t * t * (3 - 2 * t);
}

/** The factor on a march step's optical depth. With
 *  `column` > 0 a ray's depth is turned into the vertical column's (times |dir.z|, never under 0.15 so the horizon
 *  stays a haze, not a wall), times `column`; 0 keeps the depth along the ray. The shader does the same. */
export function columnFactor(dirZ: number, column: number): number {
  return column > 0 ? column * Math.max(Math.abs(dirZ), 0.15) : 1;
}
