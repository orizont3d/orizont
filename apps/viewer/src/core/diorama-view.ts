// A diorama of any view: the square of ground around the view's centre, its buildings from the map, on a plinth
// with a cartouche label, optionally under a glass vitrine. Pure numbers here; three/diorama.ts builds it.
import type { Box } from '../three/diorama-grid';

/** fx.diorama.*: the model and its plinth. */
export const DIORAMA = {
  /** The view must be at least this zoom (a square of a few km at most). */
  minZoom: 14,
  /** The square's side at most, km. */
  maxKm: 2.5,
  buildings: true,
  /** The ground's colour where there is no orthophoto: a model's clay. */
  clay: '#d9d2c5',
  /** The blocks' colour and the colour of blocks of unknown height: '' = the white model's. */
  blockColor: '',
  blockUnknown: '',
  plinth: true,
  plinthColor: '#2b2622',
  /** The plinth's height, share of the square's side. */
  plinthHeight: 0.06,
  label: true,
  /** 'circle' = the model cut to the disc in the square, on a round plinth and under a round case. */
  shape: 'square' as 'square' | 'circle',
  /** The model in a photo studio, a pale sweep behind, a glossy floor that reflects it, two softboxes. */
  studio: false,
  /** The studio's floor and sweep, and how much the floor reflects (0 matte .. 1 mirror). */
  studioColor: '#ece9e4',
  reflect: 0.35,
  /** `studioEnv`: 'room' = three's RoomEnvironment (as before), 'softbox' = the studio's own softboxes baked as the
   *  environment (the reflections show the lights that light the model, no image file). `studioMood` 0..1: from the
   *  even set to a strong key with little fill (a scroll or a step sets it; neutral white at every mood).
   *  `studioShadow`: the cast shadow's soft edge, share of the model's side (0 = the sharp shadow). `reflectFalloff`:
   *  the floor mirrors near the model and turns matte from this many model sides on (0 = the even floor). */
  /** What the model's ground wears. 'imagery' = the orthophoto where the place has one, else the clay (as
   *  before); 'hypso' = the heights coloured by a hypsometric ramp stretched to the model's own lowest and highest
   *  ground (`textureRamp`: a scheme's name or comma colours as fx.hypso.ramp; empty = 'higher-lighter'), under the
   *  model's real light and shadows; 'none' = the clay even where there is a photo. */
  texture: 'imagery' as 'imagery' | 'hypso' | 'none',
  textureRamp: '',
  studioEnv: 'room' as 'room' | 'softbox',
  studioMood: 0,
  studioShadow: 0,
  reflectFalloff: 0,
  /** Black all round, a dark glossy floor, ONE tall side light as from a window, the real Sun turned down, and the
   *  model turning once in `showcaseOrbit` seconds. */
  showcase: false,
  showcaseOrbit: 20,
  /** The window light's colour. */
  showcaseLight: '#f4efe6',
  /** The vitrine shot's background. */
  showcaseBackground: '#000000',
  /** A few neutral 1.75 m figures at the model's centre, at true scale (seen when you come close). */
  figures: false,
  figuresColor: '',
  pixelShadow: 0,
  /** The basemap's water in the model as clear turquoise with soft caustics; only in the diorama (the map's water
   *  stays sober, MAP-QA). */
  clearWater: false,
  waterColor: '#2fb7b0',
  /** The sky of the moment baked as the model's ambient light and reflections (PMREM, three/sky-env.ts); outside the
   *  studio and the vitrine shot, which keep their own rooms. */
  skyLight: false,
  /** Slop-newyork item 12: the clear water as LEAN water instead (baked wave spectrum, no texture, no shimmer). */
  leanWater: false,
  /**  (after slop-newyork, MIT, the grass material's specular): the ground's own Fresnel instead of the
   *  default dielectric's (F0 0.04, F90 1), so the grass and the parks do not take the sky's blue at a grazing angle
   *  under the studio's room or the sky of the moment. Off = the material as it was. */
  groundSpecular: false,
  /** The ground's reflectance looking straight down and at the horizon (the default dielectric: 0.04 and 1). */
  groundF0: 0.025,
  groundF90: 0.3,
};
/** fx.vitrine.*: the glass case, off by default. */
export const VITRINE = {
  enabled: false,
  roughness: 0.04,
  ior: 1.45,
  /** The case's height over the highest ground, share of the side. */
  height: 0.45,
  frameColor: '#1b1b1b',
  frameWidth: 0.004,
};
export type DioramaLook = typeof DIORAMA;
export type VitrineLook = typeof VITRINE;

/** The square box around (lng, lat) with a side of `km` (clamped to maxKm), west, south, east, north. */
export function viewSquare(lng: number, lat: number, km: number, maxKm: number): Box {
  const side = Math.min(Math.max(0.2, km), maxKm);
  const dLat = side / 2 / 110.574, dLng = side / 2 / (111.32 * Math.cos((lat * Math.PI) / 180));
  return [lng - dLng, lat - dLat, lng + dLng, lat + dLat];
}

/** The side of the box, km (east-west, at its centre). */
export function sideKm(box: Box): number {
  return (box[2] - box[0]) * 111.32 * Math.cos((((box[1] + box[3]) / 2) * Math.PI) / 180);
}

export interface Footprint { ring: [number, number][]; h: number | null; id: string }

/** The footprints whose first corner is inside the box, one per id and piece, at most `max` (nearest the centre first). */
export function footprintsIn(box: Box, list: Footprint[], max = 6000): Footprint[] {
  const cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2;
  const seen = new Set<string>();
  const inside = list.filter((f) => {
    const p = f.ring[0];
    if (!p || p[0] < box[0] || p[0] > box[2] || p[1] < box[1] || p[1] > box[3]) return false;
    const key = `${f.id}@${p[0].toFixed(6)},${p[1].toFixed(6)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return inside.sort((a, b) => Math.hypot(a.ring[0][0] - cx, a.ring[0][1] - cy) - Math.hypot(b.ring[0][0] - cx, b.ring[0][1] - cy)).slice(0, max);
}

/** The cartouche's lines on the plinth: title, the centre's coordinates, the side and the model's scale, the moment,
 *  the sources. `modelM` is the model's side in metres if printed (the scale assumes it). */
export function labelLines(o: { title: string; box: Box; when: string; sources: string[]; lang: 'ro' | 'en'; modelM?: number }): string[] {
  const cy = (o.box[1] + o.box[3]) / 2, cx = (o.box[0] + o.box[2]) / 2;
  const km = sideKm(o.box);
  const coord = `${Math.abs(cy).toFixed(4)}° ${cy >= 0 ? 'N' : 'S'}, ${Math.abs(cx).toFixed(4)}° ${cx >= 0 ? 'E' : 'W'}`;
  const scale = o.modelM ? `1 : ${Math.round((km * 1000) / o.modelM).toLocaleString(o.lang === 'ro' ? 'ro-RO' : 'en-GB')}` : null;
  const side = `${km.toFixed(km < 1 ? 2 : 1)} km${scale ? ` · ${o.lang === 'ro' ? 'la' : 'at'} ${scale}` : ''}`;
  return [o.title, coord, side, o.when, ...(o.sources.length ? [o.sources.join(' · ')] : [])];
}

/** three's physical material clamps the index of refraction to this range. */
const IOR_MAX = 2.333;

/** The physical material's settings for a dielectric with reflectance `f0` looking straight at it and `f90` at
 *  a grazing angle. In three (r186, lights_physical_fragment) F90 = specularIntensity and
 *  F0 = ((ior - 1) / (ior + 1))^2 * specularIntensity, so the index follows from the ratio; `f0` in the result is the
 *  one really reached once the index is clamped. The default dielectric (0.04, 1) gives ior 1.5 and intensity 1. */
export function groundSpecular(f0: number, f90: number): { specularIntensity: number; ior: number; f0: number } {
  const specularIntensity = Math.min(1, Math.max(0, Number.isFinite(f90) ? f90 : 1));
  if (specularIntensity === 0) return { specularIntensity: 0, ior: 1, f0: 0 };
  const want = Math.min(specularIntensity, Math.max(0, Number.isFinite(f0) ? f0 : 0.04));
  const r = Math.sqrt(want / specularIntensity);
  const ior = Math.min(IOR_MAX, r >= 1 ? IOR_MAX : (1 + r) / (1 - r));
  const k = (ior - 1) / (ior + 1);
  return { specularIntensity, ior, f0: k * k * specularIntensity };
}

/** Schlick's Fresnel between f0 and f90, as three's F_Schlick: the share of the room reflected at `cosTheta`
 *  (1 = looking straight down, 0 = at the horizon). */
export const schlick = (f0: number, f90: number, cosTheta: number): number => f0 + (f90 - f0) * Math.pow(1 - Math.min(1, Math.max(0, cosTheta)), 5);

/** OrbitControls' autoRotateSpeed for one turn in `seconds` (2 = one turn in 30 s). */
export const orbitSpeed = (seconds: number): number => (seconds > 0 ? 60 / seconds : 0);

/** A ring (local metres, x east, y north) clipped to the model's square (half sides hx, hy): Sutherland-Hodgman, so
 *  a river polygon much larger than the model stops at its walls. */
export function clipToSquare(ring: [number, number][], hx: number, hy: number): [number, number][] {
  const edges: [(p: [number, number]) => boolean, (a: [number, number], b: [number, number]) => [number, number]][] = [
    [(p) => p[0] >= -hx, (a, b) => { const t = (-hx - a[0]) / (b[0] - a[0]); return [-hx, a[1] + t * (b[1] - a[1])]; }],
    [(p) => p[0] <= hx, (a, b) => { const t = (hx - a[0]) / (b[0] - a[0]); return [hx, a[1] + t * (b[1] - a[1])]; }],
    [(p) => p[1] >= -hy, (a, b) => { const t = (-hy - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), -hy]; }],
    [(p) => p[1] <= hy, (a, b) => { const t = (hy - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), hy]; }],
  ];
  let out = ring;
  for (const [inside, cut] of edges) {
    const src = out; out = [];
    for (let i = 0; i < src.length; i++) {
      const a = src[i], b = src[(i + 1) % src.length];
      if (inside(b)) { if (!inside(a)) out.push(cut(a, b)); out.push(b); } else if (inside(a)) out.push(cut(a, b));
    }
    if (!out.length) break;
  }
  return out;
}
