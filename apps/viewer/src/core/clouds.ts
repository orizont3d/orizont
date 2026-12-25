// Clouds: a field of soft flat sprites at cloud height, seeded per 4 km cell so the same place and
// moment always give the same sky (the export is a pure function of time), drifting with the wind from the shared
// clock, and their shadows on the ground, cast along the sun. The maths lives here; the GL work in three/cloud-*.ts.

export interface Clouds {
  /** Lit from below at sunset by the real low sun (pink, then blue after it sets). */
  underlit: boolean;
  mode: 'off' | 'sprite';
  /** F22: soft puffs, or flat low-poly plates (the toy themes). */
  style?: 'puffs' | 'slabs';
  /** 'manual' = the values below; 'real' = the coverage, deck height and wind of the clock's hour from the place's
   *  Open-Meteo snapshot (core/real-clouds.ts), where there is one; the rest of the look stays the theme's.
   *  'auto' = the same as 'real' where the
   *  snapshot has the hour, else the theme's own sky (`sky` below), said illustrative in the sources (fx-sources.ts). */
  source: 'manual' | 'real' | 'auto';
  /** A named sky a theme or a step can ask for in one word (core/clouds.ts SKIES: coverage, opacity, size,
   *  puffs); the explicit values below still win when a step sets them after the word. '' = the values as written. */
  sky?: '' | 'clear' | 'fair' | 'scattered' | 'broken' | 'overcast';
  /** Share of the 4 km cells that carry a cloud, 0..1. */
  coverage: number;
  /** Metres above the sea of the cloud deck, and its depth (sprites are scattered through it). */
  altitude: number;
  thickness: number;
  /** Metres per second along the wind, and the wind's direction (degrees from north, clockwise, where it blows TO). */
  drift: number;
  wind: number;
  opacity: number;
  /** The clouds' colour ('' = white tinted by the sky), the strength of their shadows on the ground, 0..1. */
  color: string;
  shadows: number;
  /** Typical width of a cloud, metres. */
  size: number;
  /** Puffs per cloud and their volume as a share of the cloud's width (the look of @pmndrs clouds). */
  segments: number;
  puff: number;
  /** The clouds lit from behind, a silver (by day) or golden (low Sun) lining where the view
   *  looks towards the Sun, strongest on the puffs' thin edges; 0 = none (as before). */
  rim?: number;
  /** The lining's colour; '' = from the Sun's height (gold under 10 degrees, a warm white above). */
  rimColor?: string;
}
export const CLOUDS: Clouds = { mode: 'off', style: 'puffs', source: 'manual', coverage: 0.4, altitude: 1500, thickness: 600, drift: 3, wind: 250, opacity: 0.5, color: '', shadows: 0.4, size: 1200, segments: 10, puff: 0.28, underlit: false, rim: 0, rimColor: '' };

/** The named skies (the amounts of the WMO oktas, roughly: fair 1-2, scattered 3-4, broken 5-7, overcast 8). */
export const SKIES: Record<Exclude<NonNullable<Clouds['sky']>, ''>, Pick<Clouds, 'coverage' | 'opacity' | 'size' | 'segments' | 'thickness'>> = {
  clear: { coverage: 0.08, opacity: 0.35, size: 900, segments: 6, thickness: 300 },
  fair: { coverage: 0.3, opacity: 0.55, size: 1300, segments: 10, thickness: 500 },
  scattered: { coverage: 0.5, opacity: 0.6, size: 1500, segments: 12, thickness: 600 },
  broken: { coverage: 0.75, opacity: 0.7, size: 1900, segments: 14, thickness: 800 },
  overcast: { coverage: 1, opacity: 0.85, size: 2600, segments: 16, thickness: 1000 },
};
/** The look with its named sky applied under the values a theme wrote after it (the word first, the numbers win):
 *  `own` are the keys the theme or step set explicitly; without the list the word fills every amount. */
export function withSky(look: Clouds, own?: Set<string>): Clouds {
  if (!look.sky) return look;
  const sky = SKIES[look.sky], out = { ...look };
  for (const k of Object.keys(sky) as (keyof typeof sky)[]) if (!own?.has(k)) (out as Record<string, unknown>)[k] = sky[k];
  return out;
}

export const CELL_M = 4000;

/** A stable 0..1 number for an integer cell and a salt (the same cell always gives the same cloud). */
export function hash(i: number, j: number, salt = 0): number {
  let h = (i * 374761393 + j * 668265263 + salt * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export interface Cloud { x: number; y: number; alt: number; size: number; opacity: number; rotation: number; seed: number }

/** The clouds within `radius` metres of (cx, cy) (local metres) at time `t` seconds: one per cell that the coverage
 *  picks, drifted with the wind and wrapped inside its cell so the field never empties. */
export function cloudsAround(cx: number, cy: number, radius: number, t: number, p: Clouds): Cloud[] {
  if (p.mode === 'off' || p.coverage <= 0) return [];
  const out: Cloud[] = [];
  const w = (p.wind * Math.PI) / 180;
  const dx = Math.sin(w) * p.drift * t, dy = Math.cos(w) * p.drift * t;
  const i0 = Math.floor((cx - radius) / CELL_M), i1 = Math.floor((cx + radius) / CELL_M);
  const j0 = Math.floor((cy - radius) / CELL_M), j1 = Math.floor((cy + radius) / CELL_M);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    if (hash(i, j, 1) > p.coverage) continue;
    const wrap = (v: number) => ((v % CELL_M) + CELL_M) % CELL_M;
    const x = i * CELL_M + wrap(hash(i, j, 2) * CELL_M + dx), y = j * CELL_M + wrap(hash(i, j, 3) * CELL_M + dy);
    if (Math.hypot(x - cx, y - cy) > radius) continue;
    out.push({ x, y, alt: p.altitude + (hash(i, j, 4) - 0.5) * p.thickness, size: p.size * (0.6 + 0.8 * hash(i, j, 5)), opacity: p.opacity * (0.7 + 0.3 * hash(i, j, 6)), rotation: hash(i, j, 7) * Math.PI * 2, seed: hash(i, j, 8) });
  }
  return out;
}

/** Where a cloud at `alt` metres puts its shadow on the ground, along the sun (local metres); null with the sun down. */
export function shadowOffset(sunAzimuth: number, sunAltitude: number, alt: number): [number, number] | null {
  if (sunAltitude <= 2) return null;
  const az = (sunAzimuth * Math.PI) / 180, el = (sunAltitude * Math.PI) / 180;
  const d = alt / Math.tan(el);
  // The shadow falls away from the sun: opposite to the sun's azimuth.
  return [-Math.sin(az) * d, -Math.cos(az) * d];
}

/** The lining's colour for a solar altitude (degrees), unless the look names one: gold low, warm white high. */
export function rimColorFor(altitude: number, color = ''): string {
  if (color) return color;
  return altitude < 10 ? '#ffb866' : '#fff3df';
}

/** The lining's gain for a view at `cosToSun` (cosine between the view and the Sun) on a puff of opacity `alpha`:
 *  a lobe round the Sun (forward scattering), stronger on the thin edges. The GLSL twin is in three/cloud-layer.ts. */
export function rimGain(cosToSun: number, alpha: number, rim: number): number {
  const c = Math.max(0, cosToSun);
  return rim * (Math.pow(c, 6) * 0.8 + Math.pow(c, 2) * 0.2) * (0.35 + 0.65 * (1 - Math.min(1, Math.max(0, alpha))));
}
