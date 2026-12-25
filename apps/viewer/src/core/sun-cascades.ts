// The Sun's shadows on two cascades, after slop-newyork (MIT), js/lighting.js (his SunLight: two
// cascades of 2048 px, texel-snapped, a normal bias of 0.05 m, the near cascade a quarter of the far one). His cascades
// are fitted to a walking camera's frustum; a map's camera looks down at a point, so ours are two squares round the
// point the view looks at: the near one as wide as the view is far (so the frame's middle is sharp at any zoom), the
// far one four times that. The matrices here take a layer's local metres (x east, y north, z up) to the cascade's clip
// space; the layer that draws the casters and the shaders that read the maps use the same ones. Pure, tested.

export type V3 = readonly [number, number, number];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): [number, number, number] => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): [number, number, number] => { const n = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };

export interface Cascade {
  /** Local metres to clip space (x, y in -1..1 across the square, z -1 nearest the Sun, 1 farthest), column-major. */
  matrix: number[];
  /** Half the square's side (m), a texel's size on the ground (m), the depth range from the top to the bottom (m). */
  radius: number; texel: number; depth: number;
  centre: [number, number, number];
}

/** The two axes across the Sun's ray (unit): `right` level, `up` the other. `sun` points to the Sun. */
export function lightBasis(sun: V3): { right: [number, number, number]; up: [number, number, number] } {
  const l = unit(sun);
  const ref: V3 = Math.abs(l[2]) > 0.999 ? [0, 1, 0] : [0, 0, 1];
  const right = unit(cross(ref, l));
  return { right, up: unit(cross(l, right)) };
}

/** The cascades' half sides (m) for a view `eyeDistance` metres from the point it looks at: the near one three
 *  quarters of that distance (never under 60 m), the far one `ratio` times it (his near cascade ends at a quarter of
 *  the far one), capped at `maxRadius` (beyond it nothing casts: the casters are the buildings round the view). */
export function cascadeRadii(eyeDistance: number, ratio = 4, maxRadius = 3000): [number, number] {
  const near = Math.min(maxRadius / ratio, Math.max(60, 0.75 * eyeDistance));
  return [near, near * ratio];
}

/** One cascade round `focus`: an orthographic box along the Sun's ray, its centre snapped to whole texels (so the
 *  shadows' edges do not crawl as the view moves), reaching `reach` metres towards the Sun past the square (the
 *  casters that can still shade it) and 10 m under it. */
export function fitCascade(focus: V3, radius: number, sun: V3, size: number, reach: number): Cascade {
  const l = unit(sun), { right, up } = lightBasis(l);
  const texel = (2 * radius) / size;
  const snap = (v: number) => Math.round(v / texel) * texel;
  const cx = dot(focus, right), cy = dot(focus, up), cz = dot(focus, l);
  const sx = snap(cx), sy = snap(cy);
  const centre: [number, number, number] = [right[0] * sx + up[0] * sy + l[0] * cz, right[1] * sx + up[1] * sy + l[1] * cz, right[2] * sx + up[2] * sy + l[2] * cz];
  const top = radius + Math.max(0, reach) + 10, bottom = -radius - 10, depth = top - bottom;
  const tz = (2 * (top + cz)) / depth - 1;
  // column-major: rows are (right / R, -sx / R), (up / R, -sy / R), (-2 l / depth, tz), (0, 0, 0, 1)
  const matrix = [
    right[0] / radius, up[0] / radius, (-2 * l[0]) / depth, 0,
    right[1] / radius, up[1] / radius, (-2 * l[1]) / depth, 0,
    right[2] / radius, up[2] / radius, (-2 * l[2]) / depth, 0,
    -sx / radius, -sy / radius, tz, 1,
  ];
  return { matrix, radius, texel, depth, centre };
}

/** How far towards the Sun a caster can stand and still shade the square: a roof `maxHeight` m up along a ray of this
 *  elevation, capped at `maxLength` (the shadows' own cap). */
export function casterReach(sun: V3, maxHeight: number, maxLength: number): number {
  const l = unit(sun);
  return Math.min(maxLength, maxHeight / Math.max(l[2], 0.02));
}

/** A point in a cascade: its place in the map (u, v in 0..1) and its depth (0 nearest the Sun, 1 farthest). */
export function shadowCoord(c: Pick<Cascade, 'matrix'>, p: V3): [number, number, number] {
  const m = c.matrix;
  const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], z = m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14];
  return [x * 0.5 + 0.5, y * 0.5 + 0.5, z * 0.5 + 0.5];
}

/** The offsets a shader adds before it compares depths: along the surface's normal his 0.05 m plus a texel and a half
 *  of this cascade (ours are coarser than his 60 m near cascade), and a depth bias of 0.15 m plus half a texel as a
 *  share of the cascade's depth. */
export function cascadeBias(c: Pick<Cascade, 'texel' | 'depth'>, normalBias = 0.05): { normal: number; depth: number } {
  return { normal: normalBias + 1.5 * c.texel, depth: (0.15 + 0.5 * c.texel) / c.depth };
}

/** A depth (0..1, under 1) packed into four bytes' worth of channels and back (the shadow map is an RGBA8 target). */
export function packDepth(d: number): [number, number, number, number] {
  const f = (v: number) => v - Math.floor(v);
  const e = [f(d), f(d * 255), f(d * 65025), f(d * 16581375)];
  return [e[0] - e[1] / 255, e[1] - e[2] / 255, e[2] - e[3] / 255, e[3]];
}
export const unpackDepth = (v: readonly number[]) => v[0] + v[1] / 255 + v[2] / 65025 + v[3] / 16581375;

/** Is `point` in the shadow of a caster whose top is `casterTop` (both local metres)? The test's reference, by the
 *  ray itself: the point is shaded when the caster's top is on its way to the Sun, by depth in the cascade. */
export function shadedBy(c: Cascade, point: V3, casterTop: V3, normalBias = 0.05): boolean {
  const p = shadowCoord(c, point), q = shadowCoord(c, casterTop), texels = 1 / (2 * c.radius / c.texel);
  if (Math.abs(p[0] - q[0]) > texels || Math.abs(p[1] - q[1]) > texels) return false;
  return p[2] - cascadeBias(c, normalBias).depth > q[2];
}

/** The cascades a quality level (core/quality.ts; an export draws at 0) can afford. Level 0 = his two of 2048 px; level
 *  1 = one of 1024 px (round the view, as wide as the two together reach halfway); level 2 and up = none (the height
 *  field, as the themes have it: the weakest GPUs, AMD 610M as the reference). Pure. */
export interface CascadePlan { cascades: 1 | 2; size: number }
export function cascadePlan(level: number): CascadePlan | null {
  if (!(level >= 1)) return { cascades: 2, size: 2048 };
  if (level < 2) return { cascades: 1, size: 1024 };
  return null;
}

/** The radii the plan draws: two as cascadeRadii gives them, or one between the two (the near one's double), so a
 *  single map still covers the frame's middle and a good part of its distance. */
export function plannedRadii(radii: [number, number], plan: CascadePlan): number[] {
  return plan.cascades === 2 ? [radii[0], radii[1]] : [Math.min(radii[1], 2 * radii[0])];
}
