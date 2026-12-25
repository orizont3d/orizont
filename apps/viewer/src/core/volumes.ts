// The buildings' volumes drawn by our own shader, so effects that need the shader, first the aerial perspective,
// reach every building and not only the Three layers on top. The lighting is MapLibre's fill-extrusion formula, step
// for step, so turning the layer on changes nothing until an effect is asked for. Pure maths here;
// three/volumes-layer.ts holds the geometry and the GLSL, whose formulas these are the tested twins of.

import { SUNWARD, type SunwardLook } from './aerial-sun';

export type V3 = [number, number, number];

/** MapLibre's light position ([radial, azimuthal, polar] degrees, anchor 'map') as a vector in our local frame
 *  (x east, y north, z up). MapLibre builds it in tile space, where y grows southward, hence the flip; the radius stays
 *  in the vector as in the shader (it scales the diffuse term). */
export function lightVector([r, azimuthal, polar]: [number, number, number]): V3 {
  const a = ((azimuthal + 90) * Math.PI) / 180, p = (polar * Math.PI) / 180;
  return [r * Math.cos(a) * Math.sin(p), -(r * Math.sin(a) * Math.sin(p)), r * Math.cos(p)];
}

export interface Shading { intensity: number; lightColor: V3; verticalGradient: boolean }

/** The lit colour of a face (fill_extrusion.vertex.glsl): ambient, the diffuse term narrowed by the intensity and the
 *  colour's own brightness, the gradient down the walls, the light's colour with its complementary floor. `top` is 1
 *  at the top of a wall and 0 at its foot; `base` and `height` are the extrusion's own, metres. */
export function shade(color: V3, normal: V3, light: V3, s: Shading, top: number, base: number, height: number): V3 {
  const value = color[0] * 0.2126 + color[1] * 0.7152 + color[2] * 0.0722;
  const c = color.map((v) => v + 0.03) as V3;
  const dot = Math.min(1, Math.max(0, normal[0] * light[0] + normal[1] * light[1] + normal[2] * light[2]));
  let directional = (1 - s.intensity) + (Math.max(1 - value + s.intensity, 1) - (1 - s.intensity)) * dot;
  if (normal[2] === 0) {
    const g = s.verticalGradient ? 1 : 0;
    const lo = 0.7 + (0.98 - 0.7) * (1 - s.intensity);
    directional *= (1 - g) + g * Math.min(1, Math.max(lo, (top + Math.max(0, base)) * Math.sqrt(Math.max(0, height) / 150)));
  }
  return c.map((v, i) => Math.min(1, Math.max(0.3 * (1 - s.lightColor[i]), v * directional * s.lightColor[i]))) as V3;
}

/** With the haze toward the sun (core/aerial-sun.ts; `sun` 0 = off, the haze's colour as it was). */
export interface AerialLook extends Partial<SunwardLook> { enabled: boolean; /** Haze per km of path at ground level. */ density: number; /** Metres over which the haze thins by e. */ height: number; strength: number }
export const AERIAL: AerialLook = { enabled: false, density: 0.14, height: 1500, strength: 1, ...SUNWARD };

/** The mean haze density along a ray from height `za` to `zb` (metres) for a haze that thins exponentially with
 *  height (scale `h`): the integral in closed form, so no steps along the ray. */
export function aerialMean(za: number, zb: number, h: number): number {
  if (Math.abs(zb - za) < 1) return Math.exp(-Math.max(0, za) / h);
  return ((Math.exp(-Math.max(0, za) / h) - Math.exp(-Math.max(0, zb) / h)) * h) / (zb - za);
}

/** How much of the sky's colour a point `dist` metres away takes (0 none .. 1 all). */
export function aerialFog(dist: number, mean: number, look: AerialLook): number {
  const tau = (look.density / 1000) * dist * mean;
  return (1 - Math.exp(-tau * tau)) * look.strength;
}

/** The GLSL's haze toward the sun (three/aerial.ts aerialTint), step for step on the uniforms' own numbers:
 *  `base` cooled away from the sun, then warmed in a lobe round it; `base` itself with the look off (look[0] =
 *  0). `look` = [strength, lobe exponent, cool share, the sun's height weight], as uFogSunLook. */
export interface AerialTintUniforms { sun: V3; warm: V3; cool: V3; look: [number, number, number, number] }
export function aerialTint(base: V3, world: V3, eye: V3, u: AerialTintUniforms): V3 {
  if (u.look[0] <= 0) return base;
  const d: V3 = [world[0] - eye[0], world[1] - eye[1], world[2] - eye[2]];
  const l = Math.hypot(d[0], d[1], d[2]);
  const c = l > 1e-3 ? Math.min(1, Math.max(-1, (d[0] * u.sun[0] + d[1] * u.sun[1] + d[2] * u.sun[2]) / l)) : 0;
  const k = u.look[0] * u.look[3];
  const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const cooled = mix(base, u.cool, k * u.look[2] * Math.max(-c, 0));
  return mix(cooled, u.warm, k * Math.pow(Math.max(c, 0), u.look[1]));
}

/** The GLSL's `aerial(c, world)` whole: the colour `c` through the haze (aerialFog over aerialMean, as aerialMix does
 *  with the uniforms of applyAerial) toward the tinted fog colour. */
export function aerialThrough(c: V3, world: V3, eye: V3, look: AerialLook, fog: V3, tint: AerialTintUniforms): V3 {
  if (!look.enabled || look.strength <= 0) return c;
  const za = Math.max(eye[2], 0), zb = Math.max(world[2], 0), h = Math.max(1, look.height);
  const mean = Math.abs(zb - za) < 1 ? Math.exp(-za / h) : ((Math.exp(-za / h) - Math.exp(-zb / h)) * h) / (zb - za);
  const t = aerialFog(Math.hypot(world[0] - eye[0], world[1] - eye[1], world[2] - eye[2]), mean, look);
  const f = aerialTint(fog, world, eye, tint);
  return [c[0] + (f[0] - c[0]) * t, c[1] + (f[1] - c[1]) * t, c[2] + (f[2] - c[2]) * t];
}

export type Ring = [number, number][];

/** Signed area, positive counter-clockwise (x east, y north). */
export const ringArea = (r: Ring) => { let a = 0; for (let i = 0; i < r.length - 1; i++) a += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; return a / 2; };

/** A polygon's rings turned so every wall faces out of the building: the outer ring counter-clockwise, the holes
 *  clockwise, so the outside is always on the right of the direction of travel (the wall quads are wound for that). */
export function orientRings(poly: Ring[]): Ring[] {
  return poly.map((r, i) => { const ccw = ringArea(r) > 0; return (i === 0 ? ccw : !ccw) ? r : r.slice().reverse(); });
}
