// The noise estimate as a relief, one continuous surface over the 25 m cells of the noise grid
// (pipeline/sources/noise_grid.py, the cells the cloud uses). Its height is the estimated level alone: flat up to
// `floorDb`, then `height / (topDb - floorDb)` metres for each dB (a visual convention, said in the clip); its colour
// the estimate's 5 dB bands (core/sound-legend.ts ESTIMATE_BANDS), a line on every 5 dB. The cells are smoothed a
// little so it reads as a sea, not as spikes (a display choice: it lowers a peak and widens its foot by a cell or
// two, it never adds a level the model does not have), and a small swell runs over it (decoration, a few metres, on
// the clip's clock, still under reduced motion). Pure here: the rasters, the height, the swell and the timing;
// three/sound-relief-layer.ts draws it, map/sound-relief.ts puts it on the map, video-timeline.ts soundReliefAt
// drives it frame by frame.
import { cellDb, type NoiseGrid } from './noise-volume';
import { ESTIMATE_BANDS } from './sound-legend';

export const SOUND_RELIEF = {
  enabled: false,
  /** Seconds the flat map holds before the sea rises. */
  delay: 0.6,
  /** Seconds the rise takes (0 = standing at once). */
  seconds: 3,
  /** The surface's height at `topDb` (m). */
  height: 500,
  /** Up to this level the surface lies on the ground. */
  floorDb: 50,
  /** The level that stands `height` metres (louder cells stand taller, up to `capDb`). */
  topDb: 75,
  /** Levels above this are drawn as this (the railway's and the runway's cells reach 90 dB). */
  capDb: 85,
  /** Seconds into the step when the 5 dB lines fade in (0 = never). */
  linesAt: 3.4,
  /** Seconds the lines take to fade in. */
  linesFade: 0.8,
  opacity: 0.94,
  /** How many times the cells are smoothed (a 3 x 3 binomial each time; 0 = the raw cells). Each pass lowers a
   *  one-cell crest by about 5 dB (a 72 dB street between 62 dB flanks reads 67), so one pass by default. */
  blur: 1,
  /** The surface's band colours blended over this many dB (0 = the
   *  legend's sharp edges), and its sun shading softened (0 = as before, 1 = flat light). */
  softBands: 0,
  softLight: 0,
  /** The swell: its height at most (m; 0 = none), its length (m) and its period (s). */
  wave: 9,
  waveLength: 520,
  wavePeriod: 5,
  /** How it is drawn. 'haze': the same sheet as a soft veil in the haze's band colours, thin near the floor and denser
   *  on the crests, wisped by a slow noise, no sun on it, three sheets deep so it reads as a volume, a few fine grains
   *  on it. 'surface' = the shaded sheet with solid lines. 'particles' = a fog of fine grains filling the same shape. */
  form: 'haze' as 'haze' | 'surface' | 'particles',
  /** The haze: how dense it is (a factor on the opacity), how much the noise thins it (0 = even, 1 = torn), and the
   *  fine grains riding it, per 25 m cell at 56 dB (0 = none). Its 5 dB lines, if `linesAt` is over 0, are faint. */
  hazeDensity: 0.55,
  hazeNoise: 0.5,
  hazeSparkles: 0.3,
  /** Particles per 25 m cell at 56 dB (a loud cell holds up to three times as many, an edge cell a fifth); the whole
   *  cloud never more than PARTICLE_CAP. */
  particleDensity: 9,
  /** A particle's width on screen (CSS px): a grain of fog, not a ball. */
  particleSize: 2,
};
export type SoundReliefLook = typeof SOUND_RELIEF;

/** The look from a theme's (or a step's merged) fx.soundRelief over the defaults. */
export function soundReliefLook(theme?: { fx?: unknown }): SoundReliefLook {
  const over = (theme?.fx as Record<string, unknown> | undefined)?.soundRelief;
  return over && typeof over === 'object' && !Array.isArray(over) ? { ...SOUND_RELIEF, ...(over as Partial<SoundReliefLook>) } : { ...SOUND_RELIEF };
}

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };

/** The surface's height (m) at a level, fully risen: nothing at or under the floor, linear above it. The shader's formula. */
export function reliefHeight(db: number, look: Pick<SoundReliefLook, 'height' | 'floorDb' | 'topDb' | 'capDb'>): number {
  const d = Math.min(db, look.capDb);
  return d <= look.floorDb ? 0 : (look.height * (d - look.floorDb)) / Math.max(0.001, look.topDb - look.floorDb);
}

/** Metres for each dB above the floor (the convention the clip states). */
export const metresPerDb = (look: Pick<SoundReliefLook, 'height' | 'floorDb' | 'topDb'>) => look.height / Math.max(0.001, look.topDb - look.floorDb);

/** The band a level falls in (index into ESTIMATE_BANDS: 0 = under 50 dB, 6 = 75 dB and above) and its colour. */
export function reliefBand(db: number): number {
  let i = 0;
  for (let k = 1; k < ESTIMATE_BANDS.length; k++) if (db >= ESTIMATE_BANDS[k][0]) i = k;
  return i;
}
export const reliefColour = (db: number): string => ESTIMATE_BANDS[reliefBand(db)][1];

/** The swell's offset (m) at a local point (metres east / north) `t` seconds in, for a surface `h` metres high there:
 *  two crossing sines, at most `wave` metres, none on the flat ground (it grows in over the first 40 m of height).
 *  The shader's formula. */
export function swellAt(x: number, y: number, t: number, h: number, look: Pick<SoundReliefLook, 'wave' | 'waveLength' | 'wavePeriod'>): number {
  if (look.wave <= 0 || h <= 0) return 0;
  const k = (2 * Math.PI) / Math.max(1, look.waveLength), w = (2 * Math.PI) / Math.max(0.1, look.wavePeriod);
  const s = (Math.sin(k * (0.8 * x + 0.6 * y) + w * t) + 0.5 * Math.sin(1.7 * k * (0.6 * y - 0.8 * x) - 1.3 * w * t)) / 1.5;
  return look.wave * smooth(h / 40) * s;
}

export interface SoundReliefState {
  /** How far the sea has risen, 0 (flat) .. 1. */
  rise: number;
  /** The lines' opacity factor 0..1. */
  lines: number;
  /** The swell's clock (s): 0 and still under reduced motion. */
  time: number;
}

/** The relief `u` seconds into its step; with reduced motion the risen sea with its lines at once, the swell still. */
export function soundReliefState(u: number, look: SoundReliefLook, reduced = false): SoundReliefState {
  if (reduced) return { rise: 1, lines: look.linesAt > 0 ? 1 : 0, time: 0 };
  const k = look.seconds > 0 ? clamp((u - look.delay) / look.seconds) : u >= look.delay ? 1 : 0;
  const rise = k * k * k * (k * (6 * k - 15) + 10);
  const lines = look.linesAt > 0 ? smooth((u - look.linesAt) / Math.max(0.01, look.linesFade)) : 0;
  return { rise, lines, time: Math.max(0, u) };
}

/** The level drawn under any cell the grid does not hold (the pipeline keeps the cells from 50 dB up). */
export const QUIET_DB = 40;

/** The grid's size in cells (its header's, or the farthest cell held). */
export function gridSize(g: NoiseGrid & { cols?: number; rows?: number }): { cols: number; rows: number } {
  let cols = g.cols ?? 0, rows = g.rows ?? 0;
  if (!cols || !rows) for (let k = 0; k < g.count; k++) { cols = Math.max(cols, g.i[k] + 1); rows = Math.max(rows, g.j[k] + 1); }
  return { cols, rows };
}

/** The sparse cells as two full rasters (row by row, south to north): the roads' level and the rail's / runways'
 *  (the cells not held: quiet), each smoothed `passes` times by a 3 x 3 binomial; `held` marks the vertices a held
 *  cell touches after the smoothing (the others are not drawn). */
export function reliefRasters(g: NoiseGrid, cols: number, rows: number, passes: number): { road: Float32Array; other: Float32Array; held: Uint8Array } {
  const road = new Float32Array(cols * rows).fill(QUIET_DB), other = new Float32Array(cols * rows).fill(-99);
  let held = new Uint8Array(cols * rows);
  for (let k = 0; k < g.count; k++) {
    const x = g.i[k], y = g.j[k];
    if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
    const at = y * cols + x; road[at] = g.road[k]; other[at] = Math.max(-99, g.other[k]); held[at] = 1;
  }
  const w = [0.25, 0.5, 0.25], t = new Float32Array(cols * rows);
  const blur = (a: Float32Array) => {
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { let s = 0, ws = 0; for (let d = -1; d <= 1; d++) { const xx = x + d; if (xx < 0 || xx >= cols) continue; s += a[y * cols + xx] * w[d + 1]; ws += w[d + 1]; } t[y * cols + x] = s / ws; }
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { let s = 0, ws = 0; for (let d = -1; d <= 1; d++) { const yy = y + d; if (yy < 0 || yy >= rows) continue; s += t[yy * cols + x] * w[d + 1]; ws += w[d + 1]; } a[y * cols + x] = s / ws; }
  };
  for (let p = 0; p < Math.max(0, Math.round(passes)); p++) {
    blur(road); blur(other);
    const grown = new Uint8Array(held);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      if (!held[y * cols + x]) continue;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < cols && yy < rows) grown[yy * cols + xx] = 1; }
    }
    held = grown;
  }
  return { road, other, held };
}

/** A vertex's level at the roads' shift of the hour (the rail and the runways as they are): the shader's formula. */
export const vertexDb = (road: number, other: number, shift: number) => cellDb(road, other, shift);

/** The quads drawn: those with a held corner. Indices into the cols x rows vertices (two triangles each). */
export function reliefIndex(held: Uint8Array, cols: number, rows: number): Uint32Array {
  const idx: number[] = [];
  for (let y = 0; y < rows - 1; y++) for (let x = 0; x < cols - 1; x++) {
    const a = y * cols + x, b = a + 1, c = a + cols, d = c + 1;
    if (!(held[a] || held[b] || held[c] || held[d])) continue;
    idx.push(a, b, d, a, d, c);
  }
  return Uint32Array.from(idx);
}

/** The seconds the whole sequence takes (the rise and the lines; the swell goes on). */
export const soundReliefEnd = (look: SoundReliefLook) => Math.max(look.delay + look.seconds, look.linesAt > 0 ? look.linesAt + look.linesFade : 0);

/** What the relief is and is not (the panel, the step's text). */
export function soundReliefNote(lang: 'en' | 'ro', look: Pick<SoundReliefLook, 'height' | 'floorDb' | 'topDb'>): string {
  const m = Math.round(metresPerDb(look) * 10) / 10;
  return lang === 'ro'
    ? `Estimare după clasa drumului, nu măsurătoare: înălțimea = nivelul estimat, ${String(m).replace('.', ',')} m pentru fiecare dB peste ${look.floorDb} (convenție vizuală); celulele sunt netezite ușor, vălul e decorativ.`
    : `Road-class estimate, not a measurement: the height is the estimated level, ${m} m for each dB above ${look.floorDb} (a visual convention); the cells are lightly smoothed, the swell is decorative.`;
}

// ---------------------------------------------------------------------------------------------------------------
// The haze (form 'haze'): the sheet as a veil.

/** The haze's sheets: the body under the surface, the surface, a thin veil just over it. `scale` on the height,
 *  `lift` metres over that, `alpha` on the opacity. All three follow the same levels: the top one is the relief. */
export const HAZE_SHEETS: { scale: number; lift: number; alpha: number }[] = [{ scale: 0.55, lift: 0, alpha: 0.6 }, { scale: 1, lift: 0, alpha: 1 }, { scale: 1, lift: 7, alpha: 0.4 }];

/** How much haze a level holds, 0..1: none under 3 dB below the floor (the edges fade out where the level nears it),
 *  thin at the floor, full 20 dB over it. The shader's formula. */
export function hazeBody(db: number, floorDb: number): number {
  const edge = smooth((db - (floorDb - 3)) / 5);
  return edge * (0.25 + 0.75 * smooth((db - floorDb) / 20));
}

// ---------------------------------------------------------------------------------------------------------------
// The particles (form 'particles'): the same shape, drawn as a cloud of soft sprites.

/** The most particles drawn, whatever the density asked (the GPU's budget: one point of a pixel or two each, 24 bytes
 *  of vertex data, so 36 MB at the cap). */
export const PARTICLE_CAP = 1_500_000;
/** How far under its column's top the deepest particle floats, as a share of the height: the grains fill the column
 *  almost to the ground, most of them near the surface. */
export const PARTICLE_DEPTH = 0.9;
/** A particle within this many dB of a multiple of 5 may be a dot of that 5 dB line; this share of them are (sparse). */
export const LINE_DOT_DB = 0.15;
export const LINE_DOT_SHARE = 0.5;

/** How many particles a cell holds for a density: by its level on the day's mean (46 dB and under: a fifth, 56 dB:
 *  one, 76 dB and above: three), so the cloud is dense on the crests and thin at the edges. Before rounding. */
export const particlesPerCell = (db: number, density: number) => Math.max(0, density) * Math.min(3, Math.max(0.2, (db - 46) / 10));

/** A particle's height (m) in a column `h` metres high: rank 0 lies on the surface, the others under it down the
 *  column, most of them near the top. The shader's formula. */
export const particleZ = (h: number, rank: number) => h * (1 - PARTICLE_DEPTH * rank * rank);

/** The 5 dB line a level lies on (within LINE_DOT_DB), or null. The shader's test. */
export function lineDotDb(db: number): number | null {
  const near = Math.round(db / 5) * 5;
  return Math.abs(db - near) <= LINE_DOT_DB ? near : null;
}

/** The legend's bands as a soft ramp (the particles' colour): each band's colour, mixed into the next over 3 dB
 *  around the band's edge. 0..1 rgb. The shader's formula. */
export function reliefSoftColour(db: number): [number, number, number] {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  let c = rgb(ESTIMATE_BANDS[0][1]);
  for (let k = 1; k < ESTIMATE_BANDS.length; k++) { const t = smooth((db - ESTIMATE_BANDS[k][0] + 1.5) / 3), n = rgb(ESTIMATE_BANDS[k][1]); c = c.map((v, j) => v + (n[j] - v) * t); }
  return c as [number, number, number];
}

const mulberry = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export interface ReliefParticles {
  count: number;
  /** Metres east / north of the grid's origin. */
  x: Float32Array; y: Float32Array;
  /** The smoothed rasters read at the particle's own place (between the cells' centres: the height is continuous). */
  road: Float32Array; other: Float32Array;
  /** 0 = on the surface .. 1 = the deepest. */
  rank: Float32Array;
  /** 0..1, for the particle's own phase. */
  seed: Float32Array;
}

/** The cloud for a grid: in each held cell as many particles as its level asks (the fraction decided by the cell's own
 *  fixed draw), each moved up to three quarters of a cell from its cell's centre (so neither the grid nor the
 *  streets' lines show) and given the rasters' levels at that very place, at its own depth in the column. Over `cap`, every cell's count is scaled down alike. The same
 *  grid and density give the same cloud, particle for particle. */
export function reliefParticles(r: { road: Float32Array; other: Float32Array; held: Uint8Array }, cols: number, rows: number, cell: number, density: number, cap = PARTICLE_CAP): ReliefParticles {
  const want = new Float32Array(cols * rows);
  let sum = 0;
  for (let at = 0; at < want.length; at++) { if (!r.held[at]) continue; want[at] = particlesPerCell(cellDb(r.road[at], r.other[at], 0), density); sum += want[at]; }
  // (a hundredth under the cap: the counts are rounded by each cell's own draw)
  const scale = sum > 0.99 * cap ? (0.99 * cap) / sum : 1;
  const counts = new Uint16Array(cols * rows);
  let total = 0;
  for (let at = 0; at < want.length; at++) {
    if (!(want[at] > 0)) continue;
    const e = want[at] * scale, n = Math.min(120, Math.floor(e + mulberry(at * 2654435761)()));
    counts[at] = n; total += n;
  }
  const p: ReliefParticles = { count: total, x: new Float32Array(total), y: new Float32Array(total), road: new Float32Array(total), other: new Float32Array(total), rank: new Float32Array(total), seed: new Float32Array(total) };
  const read = (a: Float32Array, fx: number, fy: number) => {
    const x0 = Math.min(cols - 1, Math.max(0, Math.floor(fx))), y0 = Math.min(rows - 1, Math.max(0, Math.floor(fy))), x1 = Math.min(cols - 1, x0 + 1), y1 = Math.min(rows - 1, y0 + 1);
    const tx = clamp(fx - x0), ty = clamp(fy - y0);
    return (a[y0 * cols + x0] * (1 - tx) + a[y0 * cols + x1] * tx) * (1 - ty) + (a[y1 * cols + x0] * (1 - tx) + a[y1 * cols + x1] * tx) * ty;
  };
  let k = 0;
  for (let at = 0; at < counts.length; at++) {
    const n = counts[at];
    if (!n) continue;
    const rnd = mulberry(at * 40503 + 977), cx = at % cols, cy = Math.floor(at / cols);
    for (let j = 0; j < n; j++, k++) {
      // in raster units the cell's centre is (cx, cy); the particle within three quarters of a cell of it, in the grid
      const fx = Math.min(cols - 0.5, Math.max(-0.5, cx + 1.5 * (rnd() - 0.5))), fy = Math.min(rows - 0.5, Math.max(-0.5, cy + 1.5 * (rnd() - 0.5)));
      p.x[k] = (fx + 0.5) * cell; p.y[k] = (fy + 0.5) * cell;
      p.road[k] = read(r.road, fx, fy); p.other[k] = read(r.other, fx, fy);
      p.rank[k] = rnd(); p.seed[k] = rnd();
    }
  }
  return p;
}

let current: number | null = null;
let listener: ((u: number) => void) | null = null;
/** The seconds into the relief's step (null: no clip is driving it). */
export function setSoundRelief(u: number | null) { if (u === current) return; current = u; if (u !== null) listener?.(u); }
export const soundReliefNow = () => current;
export function onSoundRelief(fn: ((u: number) => void) | null) { listener = fn; }
