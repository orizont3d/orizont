// NOT LiDAR: each point is one 1.5 m pixel of the photo, lifted to a modeled height. Pure here: the look's defaults,
// the clip's values at a time (Play and the export alike: a function of the clip's time, no wall clock, no random
// number), and the same per-point lift the shader runs, for the tests.
//
// A step's fx.pixelCloud: enabled the cloud on this step (keep it on, with `opacity` 0 if needed, on every step: the
// layer is added once) lift [from, to] 0 = every pixel on the flat sheet, 1 = every pixel at its height recolor [from,
// to] 0 = the photo's colors, 1 = the colors of the height's source (SOURCE_COLORS) boxes [from, to] the opacity of
// the boxes of the tiles in view (the 3D Tiles' own tiling made visible) show [from, to] the cloud's presence square 1
// = on the whole step, the points drawn as the photo's square pixels, nearly touching (the raster seen as raster)
// seconds, delay the change runs over `seconds` from `delay` into the step (smoothstep); 0 s = the `to` values The
// rest is the set's (url, the point's size) and stays the same on every step.
import type { Story } from './stories';
import type { ColorMode, ClassName, PointLook } from '../three/tiles-gl/point-look';

export interface PixelCloudLook {
  enabled: boolean;
  /** The tileset, a path on the data host (data/<place>/tiles3d/<set>/tileset.json). */
  url: string;
  /** The point's side on the ground, meters (the photo's pixel); drawn a little smaller so the pixels stay apart. */
  spacing: number;
  /** The share of `spacing` drawn close up, and far away (0.6). */
  fill: number;
  fillFar: number;
  /** The smallest point, pixels at a 1080 px frame (the far view). */
  minPx: number;
  /** The tiles' screen-space error target, pixels at a 1080 px frame (the same choice in Play and in the export). */
  errorTarget: number;
  /** Per-point lift stagger: the share of the run over which the pixels leave one after the other. */
  stagger: number;
  opacity: number;
  lift: [number, number];
  recolor: [number, number];
  boxes: [number, number];
  show: [number, number];
  square: number;
  seconds: number;
  delay: number;
  /** The colors of the height's sources (the recolored step and its key: `of: pixelCloud.colors.<source>`). */
  colors: Record<(typeof SOURCES)[number], string>;
  /** Points drawn at most, coarse levels first then the nearer tiles. */
  budget: number;
  shape: 'circle' | 'square';
  size: 'adaptive' | 'meters' | 'fixed';
  maxPx: number;
  /** The color mode the recolor goes to (the photo's RGB, the height on a ramp, the class, the height's source). */
  colorMode: ColorMode;
  classes: Record<ClassName, boolean>;
  edl: { enabled: boolean; strength: number; radius: number; threshold?: number };
  heightRange: [number, number];
  /** RGB grading (Potree's gamma, brightness, contrast; a saturation of ours). */
  rgb: { gamma: number; brightness: number; contrast: number; saturation: number };
  /** The map's 3D relief under and around the cloud, from the same GLO-30 tiles as the cloud's ground
   *  (data/<place>/terrain.pmtiles), exaggeration 1, with a discreet hillshade; the cloud then stands at its true
   *  heights above sea level (the tiles layer's 'stretch'). */
  terrain: { enabled: boolean; url: string; hillshade: number };
  /** Only the cloud has volume: every other 3D layer of the map (extrusions, Three layers) hidden. */
  onlyCloud: boolean;
  /** The 3D Tiles style of the 'style' color mode, a path on the data host (data/<place>/particles-style.json); the
   *  recolor goes to its colors. */
  style: string;
}

/** The classes of the height's source (the 7th column of the cloud, `height_source` in the tiles' batch tables). */
export const SOURCES = ['ground_glo30', 'measured', 'levels', 'urban_atlas', 'globfp', 'unknown_9m', 'canopy_chm', 'mapillary_sfm', 'landmark_model', 'canopy_shell'] as const;
/** Their colors (Okabe-Ito, distinguishable with the common color-vision deficiencies): the rare measured heights the
 *  brightest; the ground a neutral gray, under the buildings' classes. */
export const SOURCE_COLORS: Record<(typeof SOURCES)[number], string> = {
  ground_glo30: '#6b6f76', measured: '#f0e442', levels: '#009e73', urban_atlas: '#56b4e9', globfp: '#cc79a7', unknown_9m: '#d55e00', canopy_chm: '#7fbf5f', mapillary_sfm: '#ffffff', landmark_model: '#e05fa0', canopy_shell: '#a6d96a',
};

export const PIXEL_CLOUD: PixelCloudLook = {
  enabled: false, url: '', spacing: 1.5, fill: 0.45, fillFar: 0.6, minPx: 1, errorTarget: 1, stagger: 0.6, opacity: 1,
  lift: [1, 1], recolor: [0, 0], boxes: [0, 0], show: [1, 1], square: 0, seconds: 0, delay: 0, colors: { ...SOURCE_COLORS },
  budget: 2_600_000, shape: 'circle', size: 'adaptive', maxPx: 32, colorMode: 'source',
  classes: { ground: true, building: true, facade: true, vegetation: true, facade_sfm: true, landmark: true }, edl: { enabled: true, strength: 1, radius: 1.4, threshold: 0.02 }, heightRange: [0, 60],
  rgb: { gamma: 1, brightness: 0, contrast: 1.1, saturation: 1.15 }, terrain: { enabled: false, url: '', hillshade: 0.35 }, onlyCloud: true, style: '',
};

/** The day's look as the tiles layer's point look (three/tiles-gl/point-look.ts). */
export function pointLookOf(l: PixelCloudLook, styleColors: string[] = []): Partial<PointLook> {
  return { budget: l.budget, shape: l.shape, size: l.size, sizeM: l.spacing, fill: l.fill, fillFar: l.fillFar, wallScale: 0.9, styleColors, minPx: l.minPx, maxPx: l.maxPx, colorMode: l.colorMode,
    colorMix: 0, heightRange: l.heightRange, sourceColors: SOURCES.map((k) => l.colors[k]), classes: { ...l.classes }, edl: { ...l.edl }, rgb: { ...l.rgb }, raise: l.terrain?.enabled ? 0.6 : 0, overMap: !!l.terrain?.enabled, opacity: l.opacity };
}

const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const pair = (v: unknown, d: [number, number]): [number, number] => (Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === 'number' && Number.isFinite(x)) ? [v[0], v[1]] : d);

/** A step's look over the defaults (a partial fx.particles). */
export function pixelCloudLook(fx: Partial<PixelCloudLook> | undefined): PixelCloudLook {
  const f = fx ?? {};
  return { ...PIXEL_CLOUD, ...f, lift: pair(f.lift, PIXEL_CLOUD.lift), recolor: pair(f.recolor, PIXEL_CLOUD.recolor), boxes: pair(f.boxes, PIXEL_CLOUD.boxes), show: pair(f.show, PIXEL_CLOUD.show), square: typeof f.square === 'number' ? f.square : 0, colors: { ...SOURCE_COLORS, ...(f.colors ?? {}) },
    classes: { ...PIXEL_CLOUD.classes, ...(f.classes ?? {}) }, edl: { ...PIXEL_CLOUD.edl, ...(f.edl ?? {}) }, heightRange: pair(f.heightRange, PIXEL_CLOUD.heightRange), rgb: { ...PIXEL_CLOUD.rgb, ...(f.rgb ?? {}) }, terrain: { ...PIXEL_CLOUD.terrain, ...(f.terrain ?? {}) } };
}

export interface PixelCloudNow { lift: number; recolor: number; boxes: number; show: number; square: number }

/** The look's values `s` seconds into its step. */
export function pixelCloudIn(look: PixelCloudLook, s: number): PixelCloudNow {
  const k = look.seconds > 0 ? smooth((s - look.delay) / look.seconds) : 1;
  const at = (p: [number, number]) => p[0] + (p[1] - p[0]) * k;
  return { lift: at(look.lift), recolor: at(look.recolor), boxes: at(look.boxes), show: at(look.show), square: look.square };
}

/** The values at `t` seconds into the clip; null on a step without the cloud. */
export function pixelCloudAt(s: Pick<Story, 'steps'>, t: number): PixelCloudNow | null {
  let start = 0;
  for (const st of s.steps) {
    if (t < start + st.duration || st === s.steps[s.steps.length - 1]) {
      const f = (st.fx as { pixelCloud?: Partial<PixelCloudLook> } | undefined)?.pixelCloud;
      return f?.enabled ? pixelCloudIn(pixelCloudLook(f), t - start) : null;
    }
    start += st.duration;
  }
  return null;
}

/** The lift of one point at the run's progress `p` (0..1): each point leaves at its own moment, a hash of where it
 *  stands (`seed` 0..1), over the last (1 - stagger) of the run. The shader runs the same formula. */
export function pointLift(p: number, seed: number, stagger: number): number {
  const st = Math.min(0.95, Math.max(0, stagger));
  return smooth((p - seed * st) / (1 - st));
}

/** The seed of a point (0..1) from the cell of the scene it stands in (`cell` meters): an integer hash (pcg2d, Jarzynski
 *  and Olano 2020), the same bits in the shader (GLSL 3, uint) and here, on any GPU: Play and the export agree. */
export function pointSeed(x: number, y: number, cell = 1.5): number {
  let vx = Math.floor(x / cell) >>> 0, vy = Math.floor(y / cell) >>> 0;
  vx = (Math.imul(vx, 1664525) + 1013904223) >>> 0; vy = (Math.imul(vy, 1664525) + 1013904223) >>> 0;
  vx = (vx + Math.imul(vy, 1664525)) >>> 0; vy = (vy + Math.imul(vx, 1664525)) >>> 0;
  vx = (vx ^ (vx >>> 16)) >>> 0; vy = (vy ^ (vy >>> 16)) >>> 0;
  vx = (vx + Math.imul(vy, 1664525)) >>> 0; vy = (vy + Math.imul(vx, 1664525)) >>> 0;
  vx = (vx ^ (vx >>> 16)) >>> 0; vy = (vy ^ (vy >>> 16)) >>> 0;
  return ((vx ^ vy) >>> 0) / 4294967296;
}

/** The same hash in GLSL 3 (the layer's vertex shader). */
export const SEED_GLSL = /* glsl */ `
float pointSeed(vec2 p, float cell) {
  uvec2 v = uvec2(ivec2(floor(p / cell)));
  v = v * 1664525u + 1013904223u;
  v.x += v.y * 1664525u; v.y += v.x * 1664525u;
  v = v ^ (v >> 16u);
  v.x += v.y * 1664525u; v.y += v.x * 1664525u;
  v = v ^ (v >> 16u);
  return float(v.x ^ v.y) / 4294967296.0;
}`;

let current: PixelCloudNow | null = null;
let listener: (() => void) | null = null;
export function setPixelCloud(v: PixelCloudNow | null) {
  if (v === current || (v && current && v.lift === current.lift && v.recolor === current.recolor && v.boxes === current.boxes && v.show === current.show && v.square === current.square)) return;
  current = v;
  listener?.();
}
export const pixelCloudNow = () => current;
export function onPixelCloud(fn: (() => void) | null) { listener = fn; }
