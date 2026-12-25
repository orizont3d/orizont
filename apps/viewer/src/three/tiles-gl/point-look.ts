// How a 3D Tiles point cloud is drawn in the map's context (tiles-gl-layer.ts `points`), the behaviors of Potree
// (potree.org, Markus Schuetz, BSD-2-Clause; the ideas, our code: see THIRD_PARTY.md) that matter for a clip:
//   - a point budget: the tiles drawn by priority (the coarse levels first, then the nearer tiles) until the budget;
//   - adaptive point size: a point as large as the spacing of the finest level drawn around it, in METERS, so the cloud
//     closes into a surface far away and opens into its points close up (never under `minPx`);
//   - round points (discs) or squares;
//   - color modes: the points' own RGB, the height on a ramp, the class (ASPRS codes), the source of the height;
//   - a filter on the classes (ground, building, facade, vegetation);
//   - Eye-Dome Lighting (edl.ts): the depth outlines that give the volume.
// Every value is a uniform set from the step's look or the clip's clock: deterministic, Play = export.
// The pure parts (budget, adaptive depth, class index) are tested in point-look.test.ts.
import * as THREE from 'three';
import { SEED_GLSL } from '../../core/pixel-cloud';

export type ColorMode = 'rgb' | 'height' | 'class' | 'source' | 'style';
export const COLOR_MODES: ColorMode[] = ['rgb', 'height', 'class', 'source', 'style'];
/** The style table's size: height_source 0..7 by the five classes (core/tiles-style.ts styleTable). */
export const STYLE_SOURCES = 10;

/** The classes the filter and the class colors know (LAS / ASPRS codes; 64 is ours: a generated facade). */
export const CLASS_CODES = { ground: 2, building: 6, facade: 64, vegetation: 5, facade_sfm: 65, landmark: 66 } as const;
export type ClassName = keyof typeof CLASS_CODES;
export const CLASS_ORDER: ClassName[] = ['ground', 'building', 'facade', 'vegetation', 'facade_sfm', 'landmark'];

export interface PointLook {
  /** Points drawn at most (the budget); the coarse levels first, then the nearer tiles. */
  budget: number;
  shape: 'circle' | 'square';
  /** 'adaptive': the spacing of the finest level drawn around the point; 'meters': `sizeM` always; 'fixed': `minPx`. */
  size: 'adaptive' | 'meters' | 'fixed';
  /** The finest spacing of the set (meters): the adaptive size never goes under it; the 'meters' size. */
  sizeM: number;
  /** The share of the size drawn close up (under 1: a gap between the points), and where a point is only a few pixels. */
  fill: number;
  fillFar: number;
  /** The walls' points (classes facade and facade SfM) this much larger. */
  wallScale: number;
  /** The smallest point, pixels at a 1080 px frame. */
  minPx: number;
  maxPx: number;
  colorMode: ColorMode;
  /** The mix from the points' RGB (0) to the color mode (1). */
  colorMix: number;
  /** The height ramp's ends (meters above the set's lowest point) and its colors, low to high. */
  heightRange: [number, number];
  ramp: string[];
  classColors: Record<ClassName, string>;
  /** The source colors, by the index in the tiles' `height_source`. */
  sourceColors: string[];
  /** A 3D Tiles style evaluated per (height_source, class) (core/tiles-style.ts styleTable): the 'style' mode's colors. */
  styleColors: string[];
  classes: Record<ClassName, boolean>;
  /** EDL: `threshold` (log2 of depth): a step under it is a surface seen at a grazing angle, not an edge. */
  edl: { enabled: boolean; strength: number; radius: number; threshold?: number };
  /** Meters every point is raised by (over a 3D relief: the relief's tiles at a coarser level never cover them). */
  raise: number;
  /** The cloud drawn over the map's 3D (the relief never cuts it); its own points still hide each other. */
  overMap: boolean;
  /** Potree's RGB settings: gamma, brightness, contrast, and a saturation of ours (1 = as stored). */
  rgb: { gamma: number; brightness: number; contrast: number; saturation: number };
  opacity: number;
}

export const POINT_LOOK: PointLook = {
  budget: 2_000_000, shape: 'circle', size: 'adaptive', sizeM: 1.5, fill: 1, minPx: 1.5, maxPx: 48,
  fillFar: 1, wallScale: 1, colorMode: 'rgb', colorMix: 0, heightRange: [0, 60], ramp: ['#2c1f5c', '#2a6f97', '#3fa66b', '#e7c94a', '#f4f1e6'],
  classColors: { ground: '#8a7f6b', building: '#e07a3f', facade: '#c9b48e', vegetation: '#4f9d4a', facade_sfm: '#f2f2f2', landmark: '#e05fa0' },
  sourceColors: ['#6b6f76', '#f0e442', '#009e73', '#56b4e9', '#cc79a7', '#d55e00', '#7fbf5f', '#ffffff', '#e05fa0'], styleColors: [],
  classes: { ground: true, building: true, facade: true, vegetation: true, facade_sfm: true, landmark: true },
  edl: { enabled: true, strength: 1, radius: 1.4 }, rgb: { gamma: 1, brightness: 0, contrast: 1, saturation: 1 }, raise: 0, overMap: false, opacity: 1,
};

/** A partial look over the defaults. */
export function pointLook(p: Partial<PointLook> | undefined): PointLook {
  const f = p ?? {};
  return { ...POINT_LOOK, ...f, classes: { ...POINT_LOOK.classes, ...(f.classes ?? {}) }, classColors: { ...POINT_LOOK.classColors, ...(f.classColors ?? {}) }, edl: { ...POINT_LOOK.edl, ...(f.edl ?? {}) }, rgb: { ...POINT_LOOK.rgb, ...(f.rgb ?? {}) } };
}

/** The index of a LAS class in CLASS_ORDER (unknown classes count as ground). */
export function classIndex(code: number): number {
  const i = CLASS_ORDER.findIndex((k) => CLASS_CODES[k] === code);
  return i < 0 ? 0 : i;
}

export interface BudgetItem<K> { key: K; depth: number; distance: number; points: number }
/** The tiles drawn under the budget: by level (coarse first), then by distance (near first), until the next would pass
 *  it. A coarse level is never dropped for a finer one (with additive refinement it is the cover under them). Pure. */
export function underBudget<K>(items: BudgetItem<K>[], budget: number): { keep: Set<K>; points: number } {
  const sorted = [...items].sort((a, b) => a.depth - b.depth || a.distance - b.distance);
  const keep = new Set<K>();
  let n = 0;
  for (const it of sorted) {
    if (n + it.points > budget && keep.size) break;
    keep.add(it.key);
    n += it.points;
  }
  return { keep, points: n };
}

/** The deepest drawn level at or under each tile (itself, its drawn children, their children): with additive
 *  refinement, the finest spacing drawn where the tile is. `parent` of a root is null. Pure. */
export function deepestBelow<T>(drawn: Iterable<T>, depthOf: (t: T) => number, parentOf: (t: T) => T | null): Map<T, number> {
  const out = new Map<T, number>();
  for (const t of drawn) {
    const d = depthOf(t);
    for (let p: T | null = t; p; p = parentOf(p)) {
      const was = out.get(p);
      if (was !== undefined && was >= d) break;
      out.set(p, d);
    }
  }
  return out;
}

/** The size (meters) of a point of a tile whose region is drawn down to `depth`: the root spacing halved per level,
 *  never under the set's finest spacing. */
export const adaptiveSize = (rootSpacing: number, depth: number, finest: number) => Math.max(finest, rootSpacing / 2 ** depth);

const VERT = /* glsl */ `
uniform float uLift; uniform float uStagger; uniform float uFlat; uniform float uCell; uniform float uRaise;
uniform float uK; uniform float uSizeM; uniform float uFill; uniform float uFillFar; uniform float uWallScale; uniform float uMinPx; uniform float uMaxPx; uniform float uFixed;
uniform int uMode; uniform float uMix;
uniform vec3 uSrc[10]; uniform vec3 uCls[6]; uniform vec3 uRamp[5]; uniform vec2 uRange;
uniform float uOn[6]; uniform vec4 uRgb; uniform vec3 uStyle[60];
in float aSrc; in float aCls; in float aAgl;
out vec3 vColor;
${SEED_GLSL}
int clsIndex(float c) { return c > 65.5 ? 5 : c > 64.5 ? 4 : c > 63.5 ? 2 : c > 5.5 ? 1 : c > 4.5 ? 3 : 0; }
// Potree's RGB gamma, brightness and contrast, then a saturation around the luma
vec3 grade(vec3 c) {
  c = pow(max(c, vec3(0.0)), vec3(1.0 / max(uRgb.x, 0.05)));
  c = (c - 0.5) * uRgb.z + 0.5 + uRgb.y;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return clamp(mix(vec3(l), c, uRgb.w), 0.0, 1.0);
}
vec3 ramp(float t) {
  float x = clamp(t, 0.0, 1.0) * 4.0; int i = int(min(floor(x), 3.0));
  return mix(uRamp[i], uRamp[i + 1], x - float(i));
}
void main() {
  int ci = clsIndex(aCls);
  if (uOn[ci] < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  vec4 w = modelMatrix * vec4(position, 1.0);
  // The points that are not the photo's own pixels (generated walls, SfM, landmarks, the crowns' under-shell: source
  // 9) are not drawn on the flat sheet; they come in with the rise, each at its own moment between a lift of 0.15 and
  // 0.6 (a hash of where it stands), so the flat photo shows only its pixels
  bool nonPhoto = ci == 2 || ci == 4 || ci == 5 || aSrc > 8.5;
  if (nonPhoto && uLift < 0.15 + 0.45 * pointSeed(position.xy * 7.0 + vec2(aSrc, aCls), 1.0)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  float st = clamp(uStagger, 0.0, 0.95);
  float k = smoothstep(0.0, 1.0, (uLift - pointSeed(w.xy, uCell) * st) / (1.0 - st));
  // from the ground under the point (its height above the ground model, when the set carries it) or a flat sheet
  float base0 = aAgl >= 0.0 ? w.z - aAgl * 0.5 : uFlat;
  w.z = mix(base0, w.z, k) + uRaise;
  gl_Position = projectionMatrix * viewMatrix * w;
  // the share of the spacing drawn: uFill close up, uFillFar where a point is only a few pixels
  float full = uSizeM * uK / max(gl_Position.w, 1e-6);
  float fillNow = mix(uFillFar, uFill, smoothstep(uMinPx * 3.0, uMinPx * 9.0, full));
  float px = uFixed > 0.5 ? uMinPx : full * fillNow;
  // the walls' points a little larger, the rest as they are
  if (ci == 2 || ci == 4) px *= uWallScale;
  gl_PointSize = clamp(px, uMinPx, uMaxPx);
  vec3 rgb = grade(color);
  vec3 c = rgb;
  if (uMode == 1) c = ramp((w.z - uFlat - uRange.x) / max(uRange.y - uRange.x, 1e-3));
  else if (uMode == 2) c = uCls[ci];
  else if (uMode == 3) c = uSrc[int(clamp(aSrc, 0.0, 9.0) + 0.5)];
  else if (uMode == 4) c = uStyle[int(clamp(aSrc, 0.0, 9.0) + 0.5) * 6 + ci];
  vColor = mix(rgb, c, uMix);
}`;
const FRAG = /* glsl */ `
uniform float uOpacity; uniform float uRound;
in vec3 vColor;
layout(location = 0) out highp vec4 outColor;
void main() {
  if (uRound > 0.5 && length(gl_PointCoord - 0.5) > 0.5) discard;
  outColor = vec4(vColor, uOpacity);
}`;

/** The one material every tile of a set shares; its per-tile size is set just before each tile is drawn. */
export function pointMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, vertexColors: true, transparent: true, depthTest: true, depthWrite: true,
    uniforms: {
      uLift: { value: 1 }, uStagger: { value: 0 }, uRaise: { value: 0 }, uFlat: { value: 0 }, uCell: { value: 1.5 }, uK: { value: 1 }, uSizeM: { value: 1.5 }, uFill: { value: 1 }, uFillFar: { value: 1 }, uWallScale: { value: 1 },
      uMinPx: { value: 1.5 }, uMaxPx: { value: 48 }, uFixed: { value: 0 }, uMode: { value: 0 }, uMix: { value: 0 },
      uSrc: { value: Array.from({ length: 10 }, () => new THREE.Color()) }, uCls: { value: Array.from({ length: 6 }, () => new THREE.Color()) }, uRgb: { value: new THREE.Vector4(1, 0, 1, 1) }, uStyle: { value: Array.from({ length: 60 }, () => new THREE.Color()) },
      uRamp: { value: Array.from({ length: 5 }, () => new THREE.Color()) }, uRange: { value: new THREE.Vector2(0, 60) },
      uOn: { value: [1, 1, 1, 1, 1, 1] }, uOpacity: { value: 1 }, uRound: { value: 1 },
    },
  });
}

/** The look's values into the material (not the per-frame camera size nor the per-tile size). */
export function applyPointLook(m: THREE.ShaderMaterial, look: PointLook, scale: number) {
  const u = m.uniforms;
  u.uMinPx.value = look.minPx * scale; u.uMaxPx.value = look.maxPx * scale; u.uFill.value = look.fill; u.uFillFar.value = look.fillFar; u.uWallScale.value = look.wallScale; u.uFixed.value = look.size === 'fixed' ? 1 : 0;
  u.uMode.value = Math.max(0, COLOR_MODES.indexOf(look.colorMode)); u.uMix.value = look.colorMode === 'rgb' ? 0 : look.colorMix;
  (u.uSrc.value as THREE.Color[]).forEach((c, i) => c.set(look.sourceColors[i] ?? '#888888'));
  (u.uStyle.value as THREE.Color[]).forEach((c, i) => c.set(look.styleColors[i] ?? '#ffffff'));
  (u.uCls.value as THREE.Color[]).forEach((c, i) => c.set(look.classColors[CLASS_ORDER[i]]));
  (u.uRamp.value as THREE.Color[]).forEach((c, i) => c.set(look.ramp[Math.min(i, look.ramp.length - 1)]));
  (u.uRange.value as THREE.Vector2).set(look.heightRange[0], look.heightRange[1]);
  u.uOn.value = CLASS_ORDER.map((k) => (look.classes[k] ? 1 : 0));
  u.uRaise.value = look.raise;
  (u.uRgb.value as THREE.Vector4).set(look.rgb.gamma, look.rgb.brightness, look.rgb.contrast, look.rgb.saturation);
  u.uOpacity.value = look.opacity; u.uRound.value = look.shape === 'circle' ? 1 : 0;
  m.visible = look.opacity > 0.001;
}
