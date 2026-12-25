// God rays, crepuscular rays from the real Sun, after three.js's
// GodRaysShader (examples/jsm/shaders/GodRaysShader.js, r137, MIT; Sousa 2008, Crysis): a radial blur towards the Sun's
// place on screen, three passes of six taps each with a shrinking step (6 x 6 x 6 = 216 effective samples), added over
// the frame. The map has no depth offscreen, so the mask is the frame itself: the bright sky round the Sun, which the
// buildings and the trees already cut (dark against it). Pure numbers here; three/god-rays-layer.ts draws.

export interface GodRaysLook {
  enabled: boolean;
  /** How much of the rays is added (0..1). */
  intensity: number;
  /** The rays' tint (a warm low Sun). */
  color: string;
  /** Luminance over which the sky counts as light (0..1). */
  threshold: number;
  /** The mask's reach round the Sun (share of the frame's height). */
  radius: number;
  /** The targets' share of the drawing buffer (0.25 = a quarter). */
  resolution: number;
  /** The first pass's step (uv); the next ones divide it by 6, then 36. */
  length: number;
  /** The Sun itself in the mask, a bright core of this radius (share of the frame's height) wherever the
   *  frame there is not dark (the sky, the gaps between the leaves; a trunk or a crown blocks it), so the rays start
   *  from the Sun even when the sky round it is not bright; 0 = none (as before). */
  core: number;
  /** A warm glow round the Sun added over the frame (the air's forward scattering, the veiling glare),
   *  its strength; 0 = none (as before). */
  halo: number;
  /** Where the rays start: 'sky' = the bright sky round the Sun on frame (as before); 'lit' = the sunlit surfaces
   *  (pavements, roofs, the gaps between crowns), streaked towards the Sun's place on screen even when it is far off
   *  frame or high, the shafts a close, pitched camera sees in the air (the Sun above the frame). */
  source?: 'sky' | 'lit';
}

export const GOD_RAYS: GodRaysLook = { enabled: false, intensity: 0.55, color: '#ffc58a', threshold: 0.55, radius: 0.45, resolution: 0.25, length: 1, core: 0, halo: 0, source: 'sky' };

export function godRaysLook(theme?: { fx?: unknown }): GodRaysLook {
  const over = (theme?.fx as Record<string, unknown> | undefined)?.godRays;
  return over && typeof over === 'object' && !Array.isArray(over) ? { ...GOD_RAYS, ...(over as Partial<GodRaysLook>) } : { ...GOD_RAYS };
}

export const TAPS_PER_PASS = 6;
/** The three passes' steps (GodRaysShader's filterLen * TAPS^-1, ^-2, ^-3). */
export const passSteps = (length: number) => [1, 2, 3].map((k) => length * Math.pow(TAPS_PER_PASS, -k));

/** A point far along the Sun's ray from `centre` (mercator units, z up in mercator units): the Sun's place on screen
 *  once projected. `mpu` = mercator units per metre at the centre. Azimuth from north, clockwise. */
export function sunPointMerc(centre: [number, number], mpu: number, azimuth: number, altitude: number, distance = 100000): [number, number, number] {
  const az = (azimuth * Math.PI) / 180, al = (altitude * Math.PI) / 180, d = distance * mpu;
  return [centre[0] + Math.sin(az) * Math.cos(al) * d, centre[1] - Math.cos(az) * Math.cos(al) * d, Math.sin(al) * d];
}

/** The clip-space point (column-major 4 x 4 `m` times [x, y, z, 1]) as uv (0..1) and whether it is in front. */
export function toUv(m: ArrayLike<number>, p: [number, number, number]): { u: number; v: number; front: boolean } {
  const [x, y, z] = p;
  const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], cw = m[3] * x + m[7] * y + m[11] * z + m[15];
  if (!(cw > 1e-9)) return { u: 0.5, v: 0.5, front: false };
  return { u: (cx / cw) * 0.5 + 0.5, v: (cy / cw) * 0.5 + 0.5, front: true };
}

/** The rays' weight: the Sun above the horizon (0 under 0.5 degrees, full from 2), stronger low (fading 15..35
 *  degrees), in front of the camera and on or near the frame (gone half a frame outside). */
export function godRaysWeight(altitude: number, uv: { u: number; v: number; front: boolean }): number {
  if (!uv.front) return 0;
  const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const out = Math.max(Math.max(-uv.u, uv.u - 1, 0), Math.max(-uv.v, uv.v - 1, 0));
  return ss(0.5, 2, altitude) * (1 - ss(15, 35, altitude)) * (1 - ss(0, 0.5, out));
}

/** The mask's Sun core at a distance `d` (share of the frame's height) from the Sun over a frame of
 *  luminance `l`: full inside the core, fading out to 3 cores, gated by how bright the frame is there (dark = blocked).
 *  The GLSL twin is in three/god-rays-layer.ts MASK_FRAG. */
export function coreMask(d: number, l: number, core: number): number {
  if (!(core > 0)) return 0;
  const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  return (1 - ss(core, core * 3, d)) * ss(0.22, 0.5, l);
}

const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The rays' weight with the source 'lit': only the Sun up (0 under 0.5 degrees, full from 5), at any height and
 *  wherever it is on screen (the shafts come from the lit ground, not from the Sun's disc). */
export const litWeight = (altitude: number) => ss(0.5, 5, altitude);

/** The Sun's place on screen for the 'lit' source: the projected point even behind the camera (there, the antisolar
 *  point, where anticrepuscular rays converge); null when it is on the camera's plane. */
export function sunUvAny(m: ArrayLike<number>, p: [number, number, number]): { u: number; v: number } | null {
  const [x, y, z] = p;
  const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], cw = m[3] * x + m[7] * y + m[11] * z + m[15];
  if (Math.abs(cw) < 1e-9) return null;
  return { u: (cx / cw) * 0.5 + 0.5, v: (cy / cw) * 0.5 + 0.5 };
}

/** "Only the globe" for a screen effect: the inverse of the homography that maps the ground plane round the disc
 *  (in disc units: the centre 0, the rim at 1; `z` the ground's height, mercator units) to the clip space of the map's
 *  matrix `m` (column-major). Row-major 3 x 3; null if degenerate. A pixel's ndc (x, y, 1) times it gives (X, Y, W):
 *  W > 0 in front, (X / W, Y / W) the ground point under the pixel. */
export function discHomographyInverse(m: ArrayLike<number>, centre: [number, number], radius: number, z = 0): number[] | null {
  const [ox, oy] = centre, r = radius;
  const a = m[0] * r, b = m[4] * r, c = m[0] * ox + m[4] * oy + m[8] * z + m[12];
  const d = m[1] * r, e = m[5] * r, f = m[1] * ox + m[5] * oy + m[9] * z + m[13];
  const g = m[3] * r, h = m[7] * r, i = m[3] * ox + m[7] * oy + m[11] * z + m[15];
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-30) return null;
  const k = 1 / det;
  return [A * k, -(b * i - c * h) * k, (b * f - c * e) * k, B * k, (a * i - c * g) * k, -(a * f - c * d) * k, C * k, -(a * h - b * g) * k, (a * e - b * d) * k];
}

/** The disc's gate at a screen point (uv 0..1): 1 over the ground inside the disc, 0 outside it and above the horizon,
 *  a 3 % feather at the rim. The GLSL twin is in three/god-rays-layer.ts DISC_GLSL. */
export function discGateAt(hinv: ArrayLike<number>, u: number, v: number): number {
  const x = u * 2 - 1, y = v * 2 - 1;
  const X = hinv[0] * x + hinv[1] * y + hinv[2], Y = hinv[3] * x + hinv[4] * y + hinv[5], W = hinv[6] * x + hinv[7] * y + hinv[8];
  if (!(W > 0)) return 0;
  return 1 - ss(0.97, 1, Math.hypot(X / W, Y / W));
}

/** Evident in spring and summer (the summer warm), none in autumn (its rain and fog: rays and fog never together),
 *  weak in winter (overcast), the low clear Sun of a late November afternoon between; none on the globe. The steps'
 *  fx.godRays intensity and color, in place (fx.stateKeys). */
export const SEASON_RAYS: Record<'now' | 'spring' | 'summer' | 'autumn' | 'winter' | 'globe', { intensity: number; color: string }> = {
  now: { intensity: 0.25, color: '#ffc98a' },
  spring: { intensity: 0.4, color: '#fff2d8' },
  summer: { intensity: 0.5, color: '#ffd59a' },
  autumn: { intensity: 0, color: '#fff2d8' },
  winter: { intensity: 0.06, color: '#eef2ff' },
  globe: { intensity: 0, color: '#fff2d8' },
};
