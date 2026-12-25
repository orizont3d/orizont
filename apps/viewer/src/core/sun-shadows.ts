// The buildings' shadows on the ground from the real Sun. The app already lights the walls by the real Sun
// (map/atmosphere.ts applyLight) and lays the trees' short shadows away from it (core/cones.ts shadowOf, reused
// here); what it lacked is the cast shadow. Each footprint is swept along the shadow's direction by height /
// tan(altitude): the footprint, its copy at the roof's shadow and one quad per wall, all wound the same way, so one
// non-zero fill gives their union and overlapping shadows darken once. Flat ground at each building's foot, no
// terrain shading, no trees; only measured or floor-derived heights cast (an unknown height casts nothing: null over
// wrong). At or under `minAltitude` there are none.
import { shadowOf } from './cones';
import type { Lang } from './types';

export interface SunShadowsLook {
  enabled: boolean;
  /** The shadows' darkness over the ground (one darkening, wherever they overlap) and their colour. */
  opacity: number; color: string;
  /** The trees' shadows in their own tone (a cooler one of the same family), the buildings' in `color`; where both
   *  fall, the building's (the same precedence as the pipeline's day profile). Absent = one tone. */
  treeColor?: string;
  /** Under this solar altitude (degrees) no shadows: long and diffuse at sunrise, none at night. */
  minAltitude: number;
  /** Their reach is capped (m) so a low Sun does not lay a building across the city. */
  maxLength: number;
  /** The square drawn round the map's centre (m, half side) and its resolution (m per pixel). */
  radius: number; metresPerPx: number;
  /** Cast also from the buildings whose height is unknown (taken as 9 m, said in the note). */
  unknownHeights: boolean;
  minZoom: number;
  /** A soft penumbra (canvas blur, px of the shadow canvas; 0 = hard edges). */
  softness: number;
  /** Also the shadow height field (core/sun-shadows.ts SUN_SHADOW_GLSL) for the shader-drawn facades / roofs. */
  heightField: boolean;
  /** The trees (W3's ez-trees layers) cast too, their crowns as ellipses along the ray. */
  trees: boolean;
  /** Sun flecks in the crowns' shadows, 0..1 (the share of light through the leaves; 0 = solid crowns). */
  dapple: number;
  /** The day's shadows drawn ONCE, every `stepMin` minutes, the first time the clock moves (a time-lapse step), then
   *  only blended between the two nearest (no shadow drawn per frame). The square is the look's radius round the view,
   *  its edge feathered over the outer `feather` share. */
  hourly?: { stepMin: number; feather?: number };
  /** TEMPORARY: the shadows drawn once and kept still while the clock runs. */
  still?: boolean;
}

export const SUN_SHADOWS: SunShadowsLook = { enabled: false, opacity: 0.38, color: '#141a2a', minAltitude: 2, maxLength: 400, radius: 1500, metresPerPx: 1.5, unknownHeights: false, minZoom: 13, softness: 0, heightField: false, trees: false, dapple: 0 };

export function sunShadowsLook(theme?: { fx?: unknown }): SunShadowsLook {
  const over = (theme?.fx as Record<string, unknown> | undefined)?.sunShadows;
  return over && typeof over === 'object' && !Array.isArray(over) ? { ...SUN_SHADOWS, ...(over as Partial<SunShadowsLook>) } : { ...SUN_SHADOWS };
}

/** The shadow of one metre of height (metres east / north), away from the Sun; null when the Sun is too low. */
export function shadowStep(azimuth: number, altitude: number, look: Pick<SunShadowsLook, 'minAltitude'>): { dx: number; dy: number } | null {
  if (!(altitude > look.minAltitude)) return null;
  const { dx, dy } = shadowOf(azimuth, altitude, 1 / Math.tan((altitude * Math.PI) / 180));
  return { dx, dy };
}

/** The height a building casts from (m), or null: measured ('m') or from the floors ('l'); unknown only if asked. */
export function castHeight(props: Record<string, unknown> | null | undefined, look: Pick<SunShadowsLook, 'unknownHeights'>): number | null {
  const h = Number(props?.h), src = props?.h_src;
  if ((src === 'm' || src === 'l') && Number.isFinite(h) && h > 0) return h;
  if (look.unknownHeights) return Number.isFinite(h) && h > 0 && src !== 'suspect' ? h : 9;
  return null;
}

type Pt = [number, number];
const area = (p: Pt[]) => { let a = 0; for (let i = 0; i < p.length; i++) { const [x0, y0] = p[i], [x1, y1] = p[(i + 1) % p.length]; a += x0 * y1 - x1 * y0; } return a / 2; };
/** The same polygon wound counter-clockwise (positive area). */
export const ccw = (p: Pt[]): Pt[] => (area(p) < 0 ? [...p].reverse() : p);

/** The pieces of one building's shadow (local metres): the footprint, the roof's shadow and one quad per wall, all
 *  counter-clockwise, so a non-zero fill of them all is their union. Its reach capped at `maxLength`. */
export function shadowPieces(ring: Pt[], height: number, step: { dx: number; dy: number }, maxLength: number): Pt[][] {
  const pts = ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.slice(0, -1) : ring;
  if (pts.length < 3 || !(height > 0)) return [];
  let ox = step.dx * height, oy = step.dy * height;
  const len = Math.hypot(ox, oy);
  if (len > maxLength) { ox *= maxLength / len; oy *= maxLength / len; }
  const moved = pts.map(([x, y]) => [x + ox, y + oy] as Pt);
  const out: Pt[][] = [ccw(pts), ccw(moved)];
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    const q: Pt[] = [pts[i], pts[j], moved[j], moved[i]];
    if (Math.abs(area(q)) > 1e-6) out.push(ccw(q));
  }
  return out;
}

/** What the shadows are and are not (the panel / the clip's credit line). */
export function sunShadowsNote(lang: Lang, altitude: number, look: Pick<SunShadowsLook, 'minAltitude' | 'unknownHeights'>): string {
  const ro = lang === 'ro';
  if (!(altitude > look.minAltitude)) return ro ? `Fără umbre: Soarele e la ${altitude.toFixed(1)} grade (sub ${look.minAltitude}).` : `No shadows: the Sun is at ${altitude.toFixed(1)} degrees (under ${look.minAltitude}).`;
  const h = look.unknownHeights ? (ro ? 'înălțimile necunoscute luate 9 m' : 'unknown heights taken as 9 m') : (ro ? 'doar clădirile cu înălțime măsurată sau din etaje' : 'only buildings with a measured or floor-derived height');
  return ro ? `Umbrele din poziția reală a Soarelui (${altitude.toFixed(1)} grade): pe teren plat, fără copaci, ${h}.` : `Shadows from the real Sun (${altitude.toFixed(1)} degrees): on flat ground, no trees, ${h}.`;
}

/** The shadow height field's bands for one building. A point (x, y) on the ground is under the
 *  building's shadow ray at the height h (1 - t), where t is the least share of the shadow's offset that brings it back
 *  into the footprint; drawn as `bands` slabs (footprint swept from t_k to t_k+1, value h (1 - t_k+1), the lower bound,
 *  so a lit facade is never darkened by the slab above it) plus the footprint itself at h, max-composited. A point at
 *  height z is in shadow where z < the field. Returns [pieces, height] per slab. */
export function heightBands(ring: Pt[], height: number, step: { dx: number; dy: number }, maxLength: number, bands: number): { pieces: Pt[][]; value: number }[] {
  const pts = ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.slice(0, -1) : ring;
  if (pts.length < 3 || !(height > 0) || bands < 1) return [];
  let ox = step.dx * height, oy = step.dy * height;
  const len = Math.hypot(ox, oy);
  // Capped reach: the ray still falls from h to 0 over the capped length (a gentler slope, said in the note).
  if (len > maxLength) { ox *= maxLength / len; oy *= maxLength / len; }
  const out: { pieces: Pt[][]; value: number }[] = [{ pieces: [ccw(pts)], value: height }];
  for (let k = 0; k < bands; k++) {
    const a = k / bands, b = (k + 1) / bands;
    const from = pts.map(([x, y]) => [x + ox * a, y + oy * a] as Pt), to = pts.map(([x, y]) => [x + ox * b, y + oy * b] as Pt);
    const pieces: Pt[][] = [ccw(from), ccw(to)];
    for (let i = 0; i < pts.length; i++) {
      const j = (i + 1) % pts.length;
      const q: Pt[] = [from[i], from[j], to[j], to[i]];
      if (Math.abs(area(q)) > 1e-6) pieces.push(ccw(q));
    }
    out.push({ pieces, value: height * (1 - b) });
  }
  return out;
}

/** The GLSL a shader-drawn building layer includes to receive the shadows (W1's facades / roofs). Uniforms from
 *  map/sun-shadows.ts sunShadowField(m): the field canvas as a texture (flipY true, linear, clamp), its centre in
 *  MapLibre mercator units, metres per mercator unit there, its half side (m), the height its red channel's 1.0 means.
 *  `merc` = the fragment's mercator x / y, `z` = its height above the ground (m), `nrm` = its normal (east, north, up).
 *  Returns 1 lit, 0 in shadow; a lit wall is sampled 0.75 m outside itself, so its own building does not shade it. */
export const SUN_SHADOW_GLSL = /* glsl */ `
uniform sampler2D uSunField; uniform vec2 uSunFieldCentre; uniform float uSunFieldMpu; uniform float uSunFieldRadius; uniform float uSunFieldMaxH; uniform float uSunFieldOn;
float sunShadow(vec2 merc, float z, vec3 nrm) {
  if (uSunFieldOn < 0.5) return 1.0;
  vec2 en = (merc - uSunFieldCentre) * vec2(1.0, -1.0) * uSunFieldMpu + nrm.xy * 0.75;
  vec2 uv = (en + uSunFieldRadius) / (2.0 * uSunFieldRadius);
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 1.0;
  float h = texture(uSunField, uv).r * uSunFieldMaxH;
  return smoothstep(-0.6, 0.6, z + 0.5 - h);
}`;

/** A round caster that is not a building (a tree's crown): its foot, its top (m) and its crown's radius (m). */
export interface RoundCaster { lng: number; lat: number; height: number; radius: number }

/** A crown's shadow on flat ground (local metres): the crown as a sphere of `radius` whose centre stands at
 *  height - radius, its shadow an ellipse along the ray (radius across, radius / sin(altitude) along), centred where
 *  the centre's ray meets the ground; `n` points, counter-clockwise; none when the Sun is too low (step null). */
export function crownShadow(x: number, y: number, c: Pick<RoundCaster, 'height' | 'radius'>, step: { dx: number; dy: number } | null, maxLength: number, n = 16): Pt[] {
  if (!step || !(c.height > 0) || !(c.radius > 0)) return [];
  const hc = Math.max(c.radius, c.height - c.radius);
  let ox = step.dx * hc, oy = step.dy * hc;
  const len = Math.hypot(ox, oy);
  if (len > maxLength) { ox *= maxLength / len; oy *= maxLength / len; }
  const k = Math.hypot(step.dx, step.dy), sinAlt = 1 / Math.sqrt(1 + k * k);
  const ux = k > 1e-9 ? step.dx / k : 1, uy = k > 1e-9 ? step.dy / k : 0;
  const along = Math.min(c.radius / sinAlt, maxLength / 2), across = c.radius;
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2, a = Math.cos(t) * along, b = Math.sin(t) * across;
    pts.push([x + ox + ux * a - uy * b, y + oy + uy * a + ux * b]);
  }
  return ccw(pts);
}

/** The sun flecks in one crown's shadow (local metres): small ellipses, images of the Sun through the gaps
 *  between the leaves, elongated along the ray like the shadow; their number by `dapple`, placed by a hash of the
 *  crown's place (the same every frame). */
export function sunFlecks(x: number, y: number, c: Pick<RoundCaster, 'height' | 'radius'>, step: { dx: number; dy: number } | null, maxLength: number, dapple: number, n = 10): Pt[][] {
  if (!step || !(dapple > 0) || !(c.radius > 0)) return [];
  const k = Math.hypot(step.dx, step.dy), sinAlt = 1 / Math.sqrt(1 + k * k);
  const ux = k > 1e-9 ? step.dx / k : 1, uy = k > 1e-9 ? step.dy / k : 0;
  const hc = Math.max(c.radius, c.height - c.radius);
  let ox = step.dx * hc, oy = step.dy * hc;
  const len = Math.hypot(ox, oy);
  if (len > maxLength) { ox *= maxLength / len; oy *= maxLength / len; }
  const along = Math.min(c.radius / sinAlt, maxLength / 2), across = c.radius;
  const count = Math.round(Math.min(1, dapple) * 14);
  const out: Pt[][] = [];
  const h = (i: number, s: number) => { const v = Math.sin(x * 12.9898 + y * 78.233 + i * 37.719 + s * 4.581) * 43758.5453; return v - Math.floor(v); };
  for (let i = 0; i < count; i++) {
    // Inside the crown's ellipse (0.8 of it), a fleck 0.06-0.14 of the crown across.
    const t = h(i, 1) * Math.PI * 2, r = Math.sqrt(h(i, 2)) * 0.8, fr = c.radius * (0.06 + 0.08 * h(i, 3));
    const cx = x + ox + ux * Math.cos(t) * r * along - uy * Math.sin(t) * r * across, cy = y + oy + uy * Math.cos(t) * r * along + ux * Math.sin(t) * r * across;
    const pts: Pt[] = [];
    for (let j = 0; j < n; j++) { const a = (j / n) * Math.PI * 2, A = Math.cos(a) * fr / sinAlt, B = Math.sin(a) * fr; pts.push([cx + ux * A - uy * B, cy + uy * A + ux * B]); }
    out.push(ccw(pts));
  }
  return out;
}

/** The two drawn moments round minute `t` of the day and the share of the second (0 = all the first). `mins`
 *  sorted ascending; before the first or after the last, that one alone. */
export function hourBlend(mins: number[], t: number): { a: number; b: number; k: number } | null {
  if (!mins.length) return null;
  if (t <= mins[0]) return { a: 0, b: 0, k: 0 };
  const last = mins.length - 1;
  if (t >= mins[last]) return { a: last, b: last, k: 0 };
  let i = 0;
  while (mins[i + 1] < t) i++;
  return { a: i, b: i + 1, k: (t - mins[i]) / (mins[i + 1] - mins[i]) };
}
