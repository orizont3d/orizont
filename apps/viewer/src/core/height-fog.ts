// Height fog: fog that pools in the valley and thins with height, as a stack of translucent horizontal
// slices between a base and a top. Each slice's opacity is the fog it stands for (exponential in height, so the bottom
// slices are the thickest), and the depth test lets anything taller than a slice stand out of it. The same slices go
// on the map (a custom layer, depth-tested against the map's buildings and terrain) and in the diorama. Pure maths here.

export interface HeightFog {
  enabled: boolean;
  /** Metres above the sea of the fog's floor; -1 = the lowest ground in view (the valley floor). */
  base: number;
  /** Metres from the floor to where the fog is gone. */
  thickness: number;
  /** Fog per metre at the floor (1/m): 0.004 over 250 m of thickness covers about 60% of the valley floor. */
  density: number;
  /** How fast it thins with height: 0 even, 2 most of it in the lower half, 4 a thin sheet on the floor. */
  falloff: number;
  slices: number;
  /** The fog's colour: '' = the sky palette's fog colour for the hour. */
  color: string;
  /** Only when the real weather reports fog at the clock's hour (WMO code 45 / 48, visibility < 1 km). */
  whenReal?: boolean;
  /** The city's light scattered in the fog's lower slices ('' = none): the slices glow in this colour
   *  as well as veil (an emission, not a light), most at the floor, gone by the top; `color` stays the colour above. */
  glow?: string;
  /** How much the floor slice glows, 0..1 (0 = off); it thins with height `glowFalloff` times faster than the fog. */
  glowGain?: number;
  glowFalloff?: number;
  /** Each slice's fog by the length of the view's path through its layer (dz / |cos| of the
   *  angle from the vertical), so the far ground, seen at a grazing angle, melts into the air: aerial perspective by
   *  distance and height. false = each slice as thick seen from anywhere (as before). */
  aerial?: boolean;
  /** The fog lit from behind by the Sun (forward scattering, after Quick_Grass sky.glsl CalculateFog,
   *  MIT): brighter looking towards the Sun, by `sunGlow` (0 = none) in `sunGlowColor` ('' = a warm sunlight), the
   *  lobe's sharpness `sunGlowPower` (higher = tighter round the Sun). Not W4's `glow` (the city's light at night). */
  sunGlow?: number;
  sunGlowColor?: string;
  sunGlowPower?: number;
  /** Metres round the camera kept clear (the data in front stays sharp); 0 = none. */
  clearNear?: number;
  /** The low air in another tone ('' = none): the slices go from `groundColor` at the floor to
   *  `color` above, as exp(-groundFalloff x h / thickness). Drawn, not a measured profile of anything. */
  groundColor?: string;
  groundFalloff?: number;
}

export const HEIGHT_FOG: HeightFog = { enabled: false, base: -1, thickness: 250, density: 0.004, falloff: 2, slices: 10, color: '', whenReal: false, glow: '', glowGain: 0, glowFalloff: 3, aerial: false, sunGlow: 0, sunGlowColor: '', sunGlowPower: 6, clearNear: 0, groundColor: '', groundFalloff: 3 };

/** The height (above the base) and the opacity of each slice, bottom first. Opacities add up (through transmittance)
 *  to the fog of the whole column: product of (1 - a_i) = exp(-density x the weighted thickness). */
export function fogSlices(f: Pick<HeightFog, 'thickness' | 'density' | 'falloff' | 'slices'>): { height: number; alpha: number }[] {
  const n = Math.max(1, Math.round(f.slices));
  const dz = f.thickness / n;
  const out: { height: number; alpha: number }[] = [];
  for (let i = 0; i < n; i++) {
    const height = dz * (i + 0.5);
    const weight = Math.exp(-f.falloff * (height / f.thickness));
    out.push({ height, alpha: Math.min(0.95, 1 - Math.exp(-f.density * dz * weight)) });
  }
  return out;
}

/** The share (0..1) of `groundColor` in the slice at `height` metres above the floor; 0 without one. */
export function groundTint(f: Pick<HeightFog, 'thickness' | 'groundColor' | 'groundFalloff'>, height: number): number {
  if (!f.groundColor) return 0;
  return Math.min(1, Math.exp(-Math.max(0, f.groundFalloff ?? 3) * Math.max(0, height) / Math.max(1, f.thickness)));
}

/** The fog's floor from ground samples: the 10th percentile (the valley floor, not a single pit). */
export function autoBase(samples: number[]): number {
  const s = samples.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (!s.length) return 0;
  return s[Math.min(s.length - 1, Math.floor(s.length * 0.1))];
}

/** How much of a light at `z` metres above the base shows through the fog above it (1 = all), for the lit windows,
 *  lamps and cars inside the fog. */
export function fogTransmittance(f: Pick<HeightFog, 'thickness' | 'density' | 'falloff'>, z: number): number {
  if (z >= f.thickness) return 1;
  // Integral of density x exp(-falloff h / thickness) from max(z, 0) to thickness.
  const k = f.falloff / f.thickness;
  const from = Math.max(0, z);
  const column = k > 0 ? (f.density / k) * (Math.exp(-k * from) - Math.exp(-k * f.thickness)) : f.density * (f.thickness - from);
  return Math.exp(-column);
}

/** How much a slice at `height` metres above the floor glows with the city's light (0..1): the gain at the
 *  floor, thinning as exp(-glowFalloff x h / thickness). 0 without a glow colour. Lit from below, illustrative: the
 *  street light is a model (the lamps and the traffic), the fog's colour is not measured. */
export function fogGlow(f: Pick<HeightFog, 'thickness' | 'glow' | 'glowGain' | 'glowFalloff'>, height: number): number {
  if (!f.glow || !(f.glowGain ?? 0)) return 0;
  return Math.min(1, Math.max(0, f.glowGain ?? 0)) * Math.exp(-(f.glowFalloff ?? 3) * Math.max(0, height) / Math.max(1, f.thickness));
}

/** The slice's opacity seen along a view whose direction's vertical share is `mu` (|cos| of the angle from the
 *  vertical): 1 - (1 - alpha)^(1 / mu), the slice's optical depth over the path through its layer; mu floored at 0.03
 *  (a 33x longer path at the horizon), capped at 0.95 as the slices are. The GLSL twin is in three/fog-slices.ts. */
export function aerialAlpha(alpha: number, mu: number): number {
  const m = Math.max(0.03, Math.min(1, Math.abs(mu)));
  return Math.min(0.95, 1 - Math.pow(1 - Math.min(0.95, alpha), 1 / m));
}

/** The forward-scattering gain looking at `cosToSun` (the cosine between the view and the Sun's direction):
 *  glow x (0.65 pow(c, power) + 0.35 pow(c, power / 4)), a tight lobe round the Sun over a broad one. */
export function sunGlow(cosToSun: number, glow: number, power: number): number {
  const c = Math.max(0, cosToSun);
  return glow * (0.65 * Math.pow(c, power) + 0.35 * Math.pow(c, Math.max(1, power / 4)));
}
