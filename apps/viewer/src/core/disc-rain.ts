// Rain inside the disc: world-space streaks in the cylinder over the glass dome's disc (core/disc-clip.ts), up to
// `height` metres, falling on the clip's clock (core/anim-clock.ts), with small splashes on the ground, and the
// ground of the disc drawn wet (darker, glossy, puddles). Not the screen-space precip (three/precip-layer.ts),
// which falls over the whole frame and so outside the globe. Illustrative, not the weather. The amounts are states
// (rain, wet 0..1): the layer is added once, a step at 0 draws nothing. Pure maths here (the shader's twin,
// tested); three/disc-rain-layer.ts draws it.

export const DISC_RAIN = {
  enabled: false,
  /** How much of the rain falls, 0..1 (a share of `count`): 0 = none drawn. */
  rain: 0,
  /** Drops in the cylinder at rain 1. */
  count: 9000,
  /** The cylinder's height above the ground, metres. */
  height: 120,
  /** Fall speed, m/s (real rain falls at 4 to 9). */
  speed: 9,
  /** Horizontal drift, m/s east and north. */
  wind: [1.2, -0.6] as [number, number],
  /** The streak's length, metres (the drop's motion over a frame, stretched to read on screen). */
  length: 2.6,
  /** The streak's width, pixels. */
  width: 1.3,
  opacity: 0.6,
  color: '#dce6ee',
  /** The splashes on the ground, 0..1 (0 = none). */
  splash: 0.7,
  /** How wet the ground of the disc is, 0..1 (0 = not drawn). */
  wet: 0,
  /** What the wet film darkens towards. */
  wetColor: '#1e2328',
  /** How much of the sky the wet ground mirrors at a grazing view (Fresnel), 0..1.5. */
  gloss: 0.8,
  /** The sky the wet ground mirrors. */
  skyColor: '#c9d3dc',
};
export type DiscRainLook = typeof DISC_RAIN;

/** The look of fx.discRain over the defaults (any missing field from DISC_RAIN). */
export function discRainOf(fx: Record<string, unknown> | undefined): DiscRainLook {
  const r = (fx?.discRain ?? {}) as Partial<DiscRainLook>;
  return { ...DISC_RAIN, ...r, wind: Array.isArray(r.wind) && r.wind.length === 2 ? [Number(r.wind[0]) || 0, Number(r.wind[1]) || 0] : DISC_RAIN.wind };
}

/** Instances drawn for a look: the share `rain` of `count` (none while off). */
export function dropsDrawn(l: Pick<DiscRainLook, 'enabled' | 'rain' | 'count'>): number {
  if (!l.enabled) return 0;
  return Math.round(Math.max(0, Math.min(1, l.rain)) * Math.max(0, Math.min(40000, l.count)));
}

/** A hash in 0..1 of a drop and a key (the shader's twin: fract(sin(dot) x 43758.5453)). */
export function hash(i: number, k: number): number {
  const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/** Drop `i`'s three fixed seeds in 0..1 (an attribute of the layer, made once on the CPU). */
export const seedsOf = (i: number): [number, number, number] => [hash(i, 1), hash(i, 2), hash(i, 3)];

/** A seed re-hashed for a fall's number (the shader's h2): small arguments, so the GPU's sin stays exact enough. */
export function rehash(seed: number, cycle: number): number {
  const s = Math.sin(seed * 100 * 12.9898 + cycle * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/** Where a drop is at `t` seconds, metres east / north of the disc's centre and up from the ground, with its fall's
 *  phase (0 at the top, 1 on the ground) and number. Each fall lands somewhere new in the disc (its number in the
 *  hash), uniform over the area (r = R sqrt(u)); the wind drifts it while it falls. The shader's twin. */
export function dropAt(seed: [number, number, number], t: number, l: Pick<DiscRainLook, 'height' | 'speed' | 'wind'>, radius: number): { x: number; y: number; z: number; phase: number; cycle: number } {
  const fallT = l.height / Math.max(0.1, l.speed); // seconds per fall
  const s = seed[2] + t / fallT;
  const cycle = Math.floor(s), phase = s - cycle;
  const r = radius * Math.sqrt(rehash(seed[0], cycle)), a = 2 * Math.PI * rehash(seed[1], cycle);
  const age = phase * fallT;
  return { x: r * Math.cos(a) + l.wind[0] * age, y: r * Math.sin(a) + l.wind[1] * age, z: l.height * (1 - phase), phase, cycle };
}

/** Inside the disc's cylinder (radius, from the ground to `height`)? The rule "nothing outside the disc". */
export function inCylinder(x: number, y: number, z: number, radius: number, height: number): boolean {
  return x * x + y * y <= radius * radius && z >= 0 && z <= height;
}

/** A splash's size (metres) and strength (0..1) at `phase` of the next fall: it grows and fades over the first 12%. */
export function splashAt(phase: number): { size: number; alpha: number } {
  const k = phase / 0.12;
  if (k < 0 || k >= 1) return { size: 0, alpha: 0 };
  return { size: 0.3 + 0.9 * k, alpha: (1 - k) * (1 - k) };
}

/** The share of the sky mirrored by water looking at `cosView` (|cos| from the vertical): Schlick, F0 0.02. */
export function fresnel(cosView: number): number {
  const c = Math.max(0, Math.min(1, Math.abs(cosView)));
  return 0.02 + 0.98 * Math.pow(1 - c, 5);
}
