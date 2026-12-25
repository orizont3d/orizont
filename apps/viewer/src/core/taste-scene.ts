// None of it is data: the table, the plate, the wall with its window and the tray are a scene and an illustration;
// the leaves and the grains never read anything from here (a level, unshaded leaf stays exactly its key color,
// core/taste-relief.test.ts).
//  - the look of the scene's own surfaces: the ACES filmic curve, applied inside their shaders only;
//  - the room's light from an HDRI (reflections and a low ambient): two small prefiltered maps made here on the CPU
//    (no render target, no PMREM pass in MapLibre's context), turned so its brightest side is where the key light is;
//  - the window: a wall behind the table with an opening of three panes; the daylight through it is the key light, and
//    the shade of the wall, the mullions and the transom falls on the table by plain geometry (a ray from the table
//    toward the key light, met with the wall's plane). The panes are sized so no bar's shade crosses the plate;
//  - the tray: a drawn section (ink hatching, equal layers) with the ingredients as paper tags, timed by the step.
// Pure: no map, no clock, no random.
/** The unit vector toward the key light (core/taste-relief.ts keyDirection, kept apart so that file can read this one). */
const keyDirection = (azimuth: number, elevation: number): [number, number, number] => { const a = (azimuth * Math.PI) / 180, e = (elevation * Math.PI) / 180; return [Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), Math.sin(e)]; };

const clamp01 = (x: number) => Math.min(1, Math.max(0, Number.isFinite(x) ? x : 0));
const smooth = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
const sstep = (a: number, b: number, x: number) => smooth((x - a) / Math.max(1e-9, b - a));

// ------------------------------------------------------------------------------------------------------------ ACES

/** The ACES filmic curve (the fit of Stephen Hill used by Three.js ACESFilmicToneMapping, the same constants as the
 *  layer's GLSL): linear in, linear display out (0..1). Only the table, the plate and the wall go through it. */
export function acesFilmic(c: readonly [number, number, number], exposure = 1): [number, number, number] {
  const k = exposure / 0.6, r = c[0] * k, g = c[1] * k, b = c[2] * k;
  const i = [0.59719 * r + 0.35458 * g + 0.04823 * b, 0.076 * r + 0.90834 * g + 0.01566 * b, 0.0284 * r + 0.13383 * g + 0.83777 * b];
  const fit = (v: number) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081);
  const [x, y, z] = i.map(fit);
  return [clamp01(1.60475 * x - 0.53108 * y - 0.07367 * z), clamp01(-0.10208 * x + 1.10813 * y - 0.00605 * z), clamp01(-0.00327 * x - 0.07276 * y + 1.07602 * z)];
}
/** The exposure before the neutral curve: the room was lit for ACES (which lifts the middle); this keeps the cloth as bright. */
export const NEUTRAL_GAIN = 1.25;
/** The Khronos PBR Neutral tone mapping (linear in, linear display out): the identity under 0.76 less a small toe, a
 *  soft shoulder to white over it with a slight desaturation; the hues are kept (ACES bends them toward orange). */
export function pbrNeutral(c: readonly [number, number, number], gain = NEUTRAL_GAIN): [number, number, number] {
  let v = c.map((x) => Math.max(0, x) * gain);
  const low = Math.min(...v), lift = low < 0.08 ? low - 6.25 * low * low : 0.04;
  v = v.map((x) => x - lift);
  const peak = Math.max(...v);
  if (peak < 0.76) return v as [number, number, number];
  const room = 0.24, top = 1 - (room * room) / (peak + room - 0.76), g = 1 - 1 / (0.15 * (peak - top) + 1);
  return v.map((x) => { const y = (x * top) / peak; return y + (top - y) * g; }) as [number, number, number];
}
export const ACES_GLSL = /* glsl */ `
vec3 acesFit(vec3 v) { return (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081); }
vec3 acesFilmic(vec3 c) {
  c *= 1.0 / 0.6;
  c = vec3(dot(vec3(0.59719, 0.35458, 0.04823), c), dot(vec3(0.076, 0.90834, 0.01566), c), dot(vec3(0.0284, 0.13383, 0.83777), c));
  c = acesFit(c);
  return clamp(vec3(dot(vec3(1.60475, -0.53108, -0.07367), c), dot(vec3(-0.10208, 1.10813, -0.00605), c), dot(vec3(-0.00327, -0.07276, 1.07602), c)), 0.0, 1.0);
}
/** The Khronos PBR Neutral curve (core/taste-scene.ts pbrNeutral, the same constants), after NEUTRAL_GAIN. */
vec3 pbrNeutral(vec3 c) {
  c *= ${NEUTRAL_GAIN.toFixed(2)};
  float low = min(c.r, min(c.g, c.b)), lift = low < 0.08 ? low - 6.25 * low * low : 0.04;
  c -= lift;
  float peak = max(c.r, max(c.g, c.b));
  if (peak < 0.76) return c;
  float room = 0.24, top = 1.0 - room * room / (peak + room - 0.76);
  c *= top / peak;
  return mix(c, vec3(top), 1.0 - 1.0 / (0.15 * (peak - top) + 1.0));
}
/** The room's own surfaces: mode 1 the ACES curve, 2 the neutral one (it keeps the hues). */
vec3 decorTone(vec3 c, float mode) { return mode > 1.5 ? pbrNeutral(c) : acesFilmic(c); }
`;

// ------------------------------------------------------------------------------------------------------------- env

/** An equirectangular map, RGBA floats, row 0 at the zenith, column 0 at azimuth 0. */
export interface EnvMap { w: number; h: number; data: Float32Array }
export interface EnvLevels {
  /** The reflections: the panorama averaged down (256 x 128 at most), its lamps capped. */
  gloss: EnvMap;
  /** The ambient and the rough reflections: each direction's wide lobe (32 x 16). */
  rough: EnvMap;
  /** Where the room is brightest around the horizon in the rough map (u 0..1 around, v 0..1 from the zenith): the window's side. */
  peakU: number;
  peakV: number;
  /** What brings the upper half's mean light to 1 (already applied to both maps). */
  gain: number;
}
const lum = (d: ArrayLike<number>, i: number) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
function boxDown(src: ArrayLike<number>, w: number, h: number, ow: number, oh: number, cap: number): EnvMap {
  const data = new Float32Array(ow * oh * 4), fx = w / ow, fy = h / oh;
  for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
    const x0 = Math.floor(x * fx), x1 = Math.max(x0 + 1, Math.floor((x + 1) * fx)), y0 = Math.floor(y * fy), y1 = Math.max(y0 + 1, Math.floor((y + 1) * fy));
    let r = 0, g = 0, b = 0, n = 0;
    for (let yy = y0; yy < y1 && yy < h; yy++) for (let xx = x0; xx < x1 && xx < w; xx++) {
      const i = (yy * w + xx) * 4, cr = src[i], cg = src[i + 1], cb = src[i + 2];
      if (Number.isFinite(cr) && Number.isFinite(cg) && Number.isFinite(cb)) { r += Math.min(cap, Math.max(0, cr)); g += Math.min(cap, Math.max(0, cg)); b += Math.min(cap, Math.max(0, cb)); n++; }
    }
    const o = (y * ow + x) * 4, k = n ? 1 / n : 0;
    data[o] = r * k; data[o + 1] = g * k; data[o + 2] = b * k; data[o + 3] = 1;
  }
  return { w: ow, h: oh, data };
}
/** The unit direction of a map's texel center (x east, y north, z up). */
export function envDir(u: number, v: number): [number, number, number] {
  const az = 2 * Math.PI * u, th = Math.PI * v, s = Math.sin(th);
  return [s * Math.sin(az), s * Math.cos(az), Math.cos(th)];
}
/** The two levels of a panorama (RGBA floats, `w` x `h`, the first row at the top), on the CPU. Null when it is not a
 *  2:1 panorama with light in it. */
export function envLevels(src: ArrayLike<number>, w: number, h: number): EnvLevels | null {
  if (!(w >= 8 && h >= 4) || src.length < w * h * 4) return null;
  const gw = Math.min(256, w), gh = Math.min(128, h);
  const gloss = boxDown(src, w, h, gw, gh, 64), small = boxDown(gloss.data, gw, gh, Math.min(64, gw), Math.min(32, gh), 64);
  const rw = 32, rh = 16, rough: EnvMap = { w: rw, h: rh, data: new Float32Array(rw * rh * 4) };
  const dirs: [number, number, number][] = [], solid: number[] = [];
  for (let y = 0; y < small.h; y++) for (let x = 0; x < small.w; x++) { dirs.push(envDir((x + 0.5) / small.w, (y + 0.5) / small.h)); solid.push(Math.sin((Math.PI * (y + 0.5)) / small.h)); }
  let best = -1, peakU = 0, peakV = 0.5, mean = 0, meanW = 0;
  for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) {
    const n = envDir((x + 0.5) / rw, (y + 0.5) / rh);
    let r = 0, g = 0, b = 0, ws = 0;
    for (let k = 0; k < dirs.length; k++) {
      const d = dirs[k], c = n[0] * d[0] + n[1] * d[1] + n[2] * d[2];
      if (c <= 0) continue;
      const c2 = c * c, wk = c2 * c2 * c2 * solid[k];
      r += wk * small.data[k * 4]; g += wk * small.data[k * 4 + 1]; b += wk * small.data[k * 4 + 2]; ws += wk;
    }
    const o = (y * rw + x) * 4, inv = ws > 0 ? 1 / ws : 0;
    rough.data[o] = r * inv; rough.data[o + 1] = g * inv; rough.data[o + 2] = b * inv; rough.data[o + 3] = 1;
    const l = lum(rough.data, o), sw = Math.sin((Math.PI * (y + 0.5)) / rh);
    // the window's side: the brightest of the band around the horizon (a ceiling lamp is not a side)
    if (l > best && y >= rh / 4 && y < (rh * 5) / 8) { best = l; peakU = (x + 0.5) / rw; peakV = (y + 0.5) / rh; }
    if (y < rh / 2) { mean += l * sw; meanW += sw; }
  }
  mean = meanW > 0 ? mean / meanW : 0;
  if (!(mean > 1e-6)) return null;
  const gain = 1 / mean;
  for (const m of [gloss, rough]) for (let i = 0; i < m.data.length; i += 4) { m.data[i] *= gain; m.data[i + 1] *= gain; m.data[i + 2] *= gain; }
  return { gloss, rough, peakU, peakV, gain };
}
/** The turn (in u) that puts the room's brightest side at the key light's azimuth (degrees clockwise from north): the
 *  shader samples at u = azimuth / 360 + turn. */
export const envTurn = (peakU: number, keyAzimuth: number) => (((peakU - keyAzimuth / 360) % 1) + 1) % 1;
/** A direction's place in a map turned by `turn`, as the shader computes it. */
export function envUv(d: readonly [number, number, number], turn: number): [number, number] {
  const u = Math.atan2(d[0], d[1]) / (2 * Math.PI) + turn;
  return [u - Math.floor(u), Math.acos(Math.min(1, Math.max(-1, d[2]))) / Math.PI];
}
export const ENV_GLSL = /* glsl */ `
uniform sampler2D uEnvGloss; uniform sampler2D uEnvRough; uniform float uEnvOn; uniform float uEnvTurn; uniform float uEnvGain;
vec2 envUv(vec3 d) { return vec2(fract(atan(d.x, d.y + 1e-6) / 6.2831853 + uEnvTurn), acos(clamp(d.z, -1.0, 1.0)) / 3.14159265); }
/** The room around a direction: sharp (0) to rough (1). With no map: an even room. */
vec3 envAt(vec3 d, float rough) {
  if (uEnvOn < 0.5) return vec3(0.9);
  vec2 uv = envUv(normalize(d));
  return mix(texture2D(uEnvGloss, uv).rgb, texture2D(uEnvRough, uv).rgb, rough) * uEnvGain;
}
`;

// ---------------------------------------------------------------------------------------------------------- window

/** The wall and its window in the plate's frame: `f` the unit vector from the plate toward the wall (x east, y north),
 *  `u` the one along the wall to the right; lengths in metres. */
export interface WindowGeom {
  f: [number, number];
  u: [number, number];
  /** The wall's distance from the plate's center. */
  wallAt: number;
  /** Per metre of distance from the wall, how far along the wall and how high the way to the key light meets it. */
  shift: number;
  slope: number;
  /** The middle pane's center along the wall, a pane's width (center to center of two mullions), the three panes' ends. */
  center: number;
  pane: number;
  left: number;
  right: number;
  /** The sill, the transom and the top of the opening (heights over the table), the bars' width, the wall's height and thickness. */
  sill: number;
  transom: number;
  top: number;
  bar: number;
  height: number;
  thick: number;
  /** The penumbra at the wall (m). */
  soft: number;
  /** The transoms' spacing in height (m): one every `rows` from `transom` up and down; 0 = the one transom. */
  rows: number;
}
/** The window for a plate of radius `plateR`, a wall `wallAt` radii away toward `wallBearing` (degrees clockwise from
 *  north) and the key light. The middle pane is as wide as the plate with its rim needs, so the mullions' shade passes
 *  on both sides of it, and the transom is as high as puts its shade in front of the plate. A key light that does not
 *  come from the wall's side is taken as coming through it at a grazing angle (never from the room). */
export function windowGeom(look: { plateR: number; wallAt: number; wallBearing: number; keyAzimuth: number; keyElevation: number }, room?: Pick<RoomLook, 'windowSeen' | 'light'>): WindowGeom {
  if (room && !room.windowSeen) return lightGeom(look, room.light);
  const R = look.plateR, b = (look.wallBearing * Math.PI) / 180, f: [number, number] = [Math.sin(b), Math.cos(b)], u: [number, number] = [Math.cos(b), -Math.sin(b)];
  const k = keyDirection(look.keyAzimuth, look.keyElevation), kf = Math.max(0.25, k[0] * f[0] + k[1] * f[1]), ku = k[0] * u[0] + k[1] * u[1];
  const shift = Math.max(-1.5, Math.min(1.5, ku / kf)), slope = k[2] / kf, wallAt = look.wallAt * R, bar = 0.09 * R, rim = 1.17 * R;
  const center = shift * wallAt, pane = 2 * (rim * Math.hypot(1, shift) + 1.5 * bar);
  const sill = Math.min(0.12 * R, 0.6 * slope * Math.max(0.05 * R, wallAt - rim)), transom = slope * (wallAt + rim + 0.3 * R), top = transom + Math.max(0.9 * R, 0.25 * transom);
  return { f, u, wallAt, shift, slope, center, pane, left: center - 1.5 * pane, right: center + 1.5 * pane, sill, transom, top, bar, height: top + 0.6 * R, thick: 0.12 * R, soft: 0.012 * R, rows: 0 };
}
/** The window that is never in the frame: a tall window of `panes` panes off the far side of the table, its mullions
 *  one pane apart and a transom every `row` of height, so its frame's shade lies across the table and the plate's rim
 *  as soft bars. The plate's center is in the middle of a pane and of a row; the light reaches the whole table in
 *  front of the wall. Drawn, not data. */
function lightGeom(look: { plateR: number; wallBearing: number; keyAzimuth: number; keyElevation: number }, v: RoomLook['light']): WindowGeom {
  const R = look.plateR, b = (look.wallBearing * Math.PI) / 180, f: [number, number] = [Math.sin(b), Math.cos(b)], u: [number, number] = [Math.cos(b), -Math.sin(b)];
  const k = keyDirection(look.keyAzimuth, look.keyElevation), kf = Math.max(0.25, k[0] * f[0] + k[1] * f[1]), ku = k[0] * u[0] + k[1] * u[1];
  const shift = Math.max(-1.5, Math.min(1.5, ku / kf)), slope = k[2] / kf, wallAt = v.wallAt * R, pane = v.pane * R, rows = v.row * R;
  const center = shift * wallAt, half = 0.5 * v.panes * pane, transom = slope * wallAt + 0.5 * rows, top = transom + Math.ceil((slope * 14 * R) / rows) * rows;
  return { f, u, wallAt, shift, slope, center, pane, left: center - half, right: center + half, sill: 0, transom, top, bar: v.bar * R, height: top + 0.6 * R, thick: 0.12 * R, soft: v.soft * R, rows };
}
/** A length folded into one period around 0 (the GLSL's mod(v + p / 2, p) - p / 2). */
const fold = (v: number, p: number) => v - p * Math.floor(v / p + 0.5);
/** The daylight on the table at a point (metres from the plate's center, x east, y north): 1 in a pane's light, 0 in
 *  the shade of the wall or a bar. The same numbers as the layer's GLSL (windowLight). */
export function windowLight(g: WindowGeom, x: number, y: number, z = 0): number {
  const sw = g.wallAt - (x * g.f[0] + y * g.f[1]);
  if (sw <= 0) return 0;
  // (a point `z` m over the table: its way to the light meets the wall that much higher, at the same place along it)
  const lat = x * g.u[0] + y * g.u[1] + g.shift * sw, hh = g.slope * sw + z, soft = g.soft + 0.02 * sw, hs = soft * Math.max(0.3, g.slope);
  const inside = sstep(-soft, soft, lat - g.left) * (1 - sstep(-soft, soft, lat - g.right)) * sstep(-hs, hs, hh - g.sill) * (1 - sstep(-hs, hs, hh - g.top));
  const barAt = (d: number, s: number) => 1 - sstep(0.5 * g.bar - s, 0.5 * g.bar + s, Math.abs(d));
  // a mullion every pane (the opening's two ends are the outermost), the one transom or one every `rows`
  const bars = Math.max(barAt(fold(lat - g.center - 0.5 * g.pane, g.pane), soft), barAt(g.rows > 0 ? fold(hh - g.transom, g.rows) : hh - g.transom, hs));
  return inside * (1 - bars);
}
export const WINDOW_GLSL = /* glsl */ `
uniform vec4 uWinA; uniform vec4 uWinB; uniform vec4 uWinC; uniform vec4 uWinD;
/** core/taste-scene.ts windowLight: q from the plate's center (m). uWinA f.xy, wallAt, shift; uWinB slope, center, pane, bar; uWinC sill, transom, top, soft; uWinD left, right, rows. */
float winFold(float v, float p) { return v - p * floor(v / p + 0.5); }
float winBar(float d, float s) { return 1.0 - smoothstep(0.5 * uWinB.w - s, 0.5 * uWinB.w + s, abs(d)); }
/** The light that reaches q along a way that meets the wall shift m along it and slope m up per metre of distance; k widens the penumbra. */
float windowThrough(vec2 q, float shift, float slope, float k) {
  float sw = uWinA.z - dot(q, uWinA.xy);
  if (sw <= 0.0) return 0.0;
  float lat = dot(q, vec2(uWinA.y, -uWinA.x)) + shift * sw, hh = slope * sw, soft = k * (uWinC.w + 0.02 * sw), hs = soft * max(0.3, slope);
  float inside = smoothstep(-soft, soft, lat - uWinD.x) * (1.0 - smoothstep(-soft, soft, lat - uWinD.y)) * smoothstep(-hs, hs, hh - uWinC.x) * (1.0 - smoothstep(-hs, hs, hh - uWinC.z));
  float bars = max(winBar(winFold(lat - uWinB.y - 0.5 * uWinB.z, uWinB.z), soft), winBar(uWinD.z > 0.0 ? winFold(hh - uWinC.y, uWinD.z) : hh - uWinC.y, hs));
  return inside * (1.0 - bars);
}
float windowLight(vec2 q) { return windowThrough(q, uWinA.w, uWinB.x, 1.0); }
/** The same light at a point z m over the table (core/taste-scene.ts windowLight with z): ONE window for everything
 *  that stands in the scene, so the frame's shade crosses the table, the plate, the menu, the leaves, the flag and the
 *  beads as one pattern, each at its own height. */
float windowAt(vec2 q, float z) {
  float sw = uWinA.z - dot(q, uWinA.xy);
  if (sw <= 0.0) return 0.0;
  float lat = dot(q, vec2(uWinA.y, -uWinA.x)) + uWinA.w * sw, hh = uWinB.x * sw + z, soft = uWinC.w + 0.02 * sw, hs = soft * max(0.3, uWinB.x);
  float inside = smoothstep(-soft, soft, lat - uWinD.x) * (1.0 - smoothstep(-soft, soft, lat - uWinD.y)) * smoothstep(-hs, hs, hh - uWinC.x) * (1.0 - smoothstep(-hs, hs, hh - uWinC.z));
  float bars = max(winBar(winFold(lat - uWinB.y - 0.5 * uWinB.z, uWinB.z), soft), winBar(uWinD.z > 0.0 ? winFold(hh - uWinC.y, uWinD.z) : hh - uWinC.y, hs));
  return inside * (1.0 - bars);
}
`;

/** One box of the wall or the frame: along the wall (a0..a1), from the wall's room face into it (d0..d1), up (z0..z1);
 *  kind 0 the plaster, 1 the frame's wood, 2 the daylight behind the opening. */
export interface WallBox { a0: number; a1: number; d0: number; d1: number; z0: number; z1: number; kind: 0 | 1 | 2 }
/** The wall as boxes around the opening, the frame (two mullions, the transom, the sill board) and the daylight. */
export function wallBoxes(g: WindowGeom): WallBox[] {
  const far = 12 * g.wallAt, t = g.thick, b = g.bar, fr = 0.45 * t;
  const boxes: WallBox[] = [
    { a0: -far, a1: g.left, d0: 0, d1: t, z0: 0, z1: g.height, kind: 0 }, { a0: g.right, a1: far, d0: 0, d1: t, z0: 0, z1: g.height, kind: 0 },
    { a0: g.left, a1: g.right, d0: 0, d1: t, z0: 0, z1: g.sill, kind: 0 }, { a0: g.left, a1: g.right, d0: 0, d1: t, z0: g.top, z1: g.height, kind: 0 },
    // the sill board, a little into the room; the mullions and the transom set back in the opening
    { a0: g.left - b, a1: g.right + b, d0: -0.6 * t, d1: t, z0: g.sill - 0.35 * b, z1: g.sill, kind: 1 },
    { a0: g.left, a1: g.right, d0: fr, d1: fr + 0.5 * b, z0: g.transom - 0.5 * b, z1: g.transom + 0.5 * b, kind: 1 },
    { a0: g.left, a1: g.right, d0: t, d1: t + 1, z0: g.sill, z1: g.top, kind: 2 },
  ];
  for (const m of [g.center - 0.5 * g.pane, g.center + 0.5 * g.pane]) boxes.push({ a0: m - 0.5 * b, a1: m + 0.5 * b, d0: fr, d1: fr + 0.5 * b, z0: g.sill, z1: g.top, kind: 1 });
  return boxes;
}

// ------------------------------------------------------------------------------------------------------------ room

/** `fx.tasteRelief.scene`: the room around the plate. All of it drawn. Lengths in plate radii (the map disc's radius,
 *  `plateR`). */
export const TASTE_ROOM = {
  /** The table: its half width along the wall, how far its front edge is from the plate's center (the wall is its back
   *  edge), its thickness, and how far under it the floor lies. */
  tableHalf: 5.6,
  tableFront: 3.1,
  tableThick: 0.22,
  floorDrop: 5,
  /** The plate's ceramic rim: from the map disc's edge (1) out to `rimOut`, its lip `rimLip` high. */
  rimOut: 1.3,
  rimLip: 0.075,
  /** The room (the wall, the window, the rim, the table's edges) shows from this share of the table's closing in
   *  (`plateIn`) on: the wall never stands on the open map. */
  roomAt: 0.55,
  /** How much of a sunset the light through the window is on the room's surfaces (0 the studio's key, 1 a low orange sun). */
  sunset: 0.4,
  /** The wall's whole height: it fills the frame over the window at any camera. */
  wallHeight: 18,
  /** The landscape behind the window (core/window-view.ts WINDOW_VIEW), read by map/taste-relief.ts. */
  view: {} as Record<string, unknown>,
  /** The window is NOT seen, only its light. Off: no wall, no window, no landscape, no table edge, no floor; the
   *  table's top fills the frame at any camera and the window's frame lies on it as soft bars of shade (`light`). On:
   *  the round-7 room (the wall with its window and the baked landscape, the table's edges, the floor). */
  windowSeen: false,
  /** The unseen window (plate radii): its distance past the plate, a pane's width, how many panes, a row's height
   *  (one transom per row), the bars' width and the penumbra at the wall. */
  light: { wallAt: 4.6, pane: 1.5, panes: 6, row: 0.9, bar: 0.12, soft: 0.03 },
  /** The table's wood: a plank's width (plate radii), its color, how glossy the oil is (0..1), and how far from the
   *  plate the table falls into the room's dusk (plate radii). */
  wood: { plank: 0.82, color: '#9C6B42', gloss: 0.55, dusk: 7 },
  /** A white linen tablecloth over the table (a very fine weave, soft discreet folds, no pattern), its color a little
   *  under the cards' paper so it never reads as a card. Off: the oiled wood (and the napkin on it). `folds` 0..1. */
  cloth: { enabled: true, color: '#E9E4D8', folds: 1 },
  /** A linen napkin lying on the bare wood (on the tablecloth only with `onCloth`; `cutlery`: a white knife and fork drawn on it): its center [right, toward the window] and size [width, depth] in plate radii,
   *  its turn (degrees counterclockwise seen from above), for a wide frame and for a tall one. */
  napkin: { enabled: true, wide: [-1.72, -1.02] as [number, number], tall: [-1.25, -1.9] as [number, number], size: [1.25, 1.25] as [number, number], turn: 11, color: '#E7E0D0', onCloth: false, cutlery: false },
  /** North, as an inscription in the glaze of the plate's rim (an N and a fine arrow at the disc's geographic north). */
  north: { enabled: true, ink: '#2B3A42', size: 0.075 },
  /** The plate's scale, as an inscription in the glaze of the rim like north (round 10, rigor): one line along the
   *  rim, centered at `at` degrees of the table's frame (-90 = the side toward the viewer), its letters `size` plate
   *  radii high. The words are plateScaleText: the number is twice the map disc's radius, never typed. */
  scale: { enabled: false, at: -90, size: 0.058, ink: '#2B3A42' },
  /** The menu card beside the plate (three/menu-card.ts): its center [right, toward the window], its width (the page
   *  is 1024 x 1448) in plate radii and its turn (degrees counterclockwise seen from above; negative leans it to the
   *  right), for a wide frame and for a tall one. `standing`: printed whole from the step's first frame; off: the
   *  card's own reveal on the step's seconds (`timing`: revealAt, dishesAt, stagger, fade). */
  menu: { enabled: true, wide: [2.62, 0.08] as [number, number], tall: [2.7, -0.2] as [number, number], tower: [2.7, -0.2] as [number, number], width: 2, turn: -8, standing: true, timing: {} as Record<string, number> },
};
export type RoomLook = typeof TASTE_ROOM;
/** The room of a step (`fx.tasteRelief.scene`) over the defaults, every value inside its range. */
export function roomLook(v: unknown): RoomLook {
  const o = { ...TASTE_ROOM, ...((v && typeof v === 'object' ? v : {}) as Partial<RoomLook>) };
  const num = (x: unknown, lo: number, hi: number, d: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d);
  const D = TASTE_ROOM, part = <T extends object>(x: unknown) => (x && typeof x === 'object' ? x : {}) as Partial<Record<keyof T, unknown>>;
  const li = part<RoomLook['light']>(o.light), wo = part<RoomLook['wood']>(o.wood), na = part<RoomLook['napkin']>(o.napkin), no = part<RoomLook['north']>(o.north), me = part<RoomLook['menu']>(o.menu), cl = part<RoomLook['cloth']>(o.cloth), sc = part<RoomLook['scale']>(o.scale);
  const hex = (x: unknown, d: string) => (typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x) ? x : d);
  const pair = (x: unknown, d: [number, number]): [number, number] => (Array.isArray(x) && x.length === 2 ? [num(x[0], -12, 12, d[0]), num(x[1], -12, 12, d[1])] : [...d]);
  return {
    tableHalf: num(o.tableHalf, 2, 30, TASTE_ROOM.tableHalf), tableFront: num(o.tableFront, 1.5, 30, TASTE_ROOM.tableFront), tableThick: num(o.tableThick, 0.05, 1, TASTE_ROOM.tableThick), floorDrop: num(o.floorDrop, 1, 12, TASTE_ROOM.floorDrop),
    rimOut: num(o.rimOut, 1.08, 1.5, TASTE_ROOM.rimOut), rimLip: num(o.rimLip, 0.02, 0.2, TASTE_ROOM.rimLip), roomAt: num(o.roomAt, 0.5, 0.95, TASTE_ROOM.roomAt), sunset: num(o.sunset, 0, 1, TASTE_ROOM.sunset),
    wallHeight: num(o.wallHeight, 6, 60, TASTE_ROOM.wallHeight), view: o.view && typeof o.view === 'object' ? o.view : {},
    windowSeen: o.windowSeen === true,
    light: { wallAt: num(li.wallAt, 2.5, 12, D.light.wallAt), pane: num(li.pane, 0.4, 6, D.light.pane), panes: Math.round(num(li.panes, 1, 12, D.light.panes)), row: num(li.row, 0.15, 6, D.light.row), bar: num(li.bar, 0.02, 0.5, D.light.bar), soft: num(li.soft, 0.005, 0.3, D.light.soft) },
    wood: { plank: num(wo.plank, 0.2, 4, D.wood.plank), color: hex(wo.color, D.wood.color), gloss: num(wo.gloss, 0, 1, D.wood.gloss), dusk: num(wo.dusk, 3, 40, D.wood.dusk) },
    cloth: { enabled: cl.enabled !== false, color: hex(cl.color, D.cloth.color), folds: num(cl.folds, 0, 1, D.cloth.folds) },
    napkin: { enabled: na.enabled !== false, wide: pair(na.wide, D.napkin.wide), tall: pair(na.tall, D.napkin.tall), size: [num(Array.isArray(na.size) ? na.size[0] : undefined, 0.3, 4, D.napkin.size[0]), num(Array.isArray(na.size) ? na.size[1] : undefined, 0.3, 4, D.napkin.size[1])], turn: num(na.turn, -180, 180, D.napkin.turn), color: hex(na.color, D.napkin.color), onCloth: na.onCloth === true, cutlery: na.cutlery === true },
    north: { enabled: no.enabled !== false, ink: hex(no.ink, D.north.ink), size: num(no.size, 0.03, 0.12, D.north.size) },
    scale: { enabled: sc.enabled === true, at: num(sc.at, -180, 180, D.scale.at), size: num(sc.size, 0.03, 0.12, D.scale.size), ink: hex(sc.ink, D.scale.ink) },
    menu: { enabled: me.enabled !== false, wide: pair(me.wide, D.menu.wide), tall: pair(me.tall, D.menu.tall), tower: pair(me.tower, D.menu.tower), width: num(me.width, 0.5, 6, D.menu.width), turn: num(me.turn, -180, 180, D.menu.turn), standing: me.standing !== false,
      timing: Object.fromEntries(Object.entries(me.timing && typeof me.timing === 'object' ? me.timing : {}).filter(([k, x]) => ['revealAt', 'dishesAt', 'stagger', 'fade'].includes(k) && typeof x === 'number' && Number.isFinite(x))) as Record<string, number> },
  };
}
/** The scale's words on the rim: the map disc's diameter in km to one decimal (2 x `plateR` m), each language with its
 *  own decimal mark. */
export function plateScaleText(plateR: number, lang: 'en' | 'ro'): string {
  const km = ((2 * plateR) / 1000).toFixed(1);
  return lang === 'ro' ? `Farfuria are ${km.replace('.', ',')} km în diametru.` : `The plate is ${km} km across.`;
}
/** The radius of the rim's broad middle, where north and the scale are inscribed (plate radii). */
export const rimInkRadius = (room: Pick<RoomLook, 'rimOut'>) => 1 + 0.6 * (room.rimOut - 1);
/** The rim's upper surface height at a radius (plate radii, both), from its profile. */
export function rimHeightAt(room: Pick<RoomLook, 'rimOut' | 'rimLip'>, r: number): number {
  const { pts, top } = rimShape(room);
  for (let i = 1; i < top; i++) if (r <= pts[i][0]) { const [r0, z0] = pts[i - 1], [r1, z1] = pts[i]; return z0 + ((z1 - z0) * (r - r0)) / Math.max(1e-9, r1 - r0); }
  return pts[top - 1][1];
}
/** How much of the room shows (0..1) at a share `plate` of the table's closing in: nothing before `roomAt`, all at 1. */
export const roomShows = (room: Pick<RoomLook, 'roomAt'>, plate: number) => sstep(room.roomAt, 1, plate);
/** The radius (m) of the open map around the plate's center at a share `plate` of the closing in: wide at first, the
 *  disc's own at the end. Outside it the base map is not seen at all. */
export const irisRadius = (plateR: number, plate: number) => plateR * (1 + 7 * (1 - clamp01(plate)) * (1 - clamp01(plate)));
/** The key light's tint on the room's surfaces: the studio's own key, toward a low orange sun. Never on a leaf. */
export const sunTint = (key: readonly [number, number, number], sunset: number): [number, number, number] => [key[0] + (1.22 - key[0]) * sunset, key[1] + (0.84 - key[1]) * sunset, key[2] + (0.56 - key[2]) * sunset];

/** The table's own frame, for whatever is put on it. Coordinates [a, d, z] in PLATE RADII: `a` to the right along the
 *  wall (as the camera in front of the table sees it), `d` from the plate's center toward the wall, `z` up; the table's
 *  top is z = 0, the plate's center [0, 0]. In the layer's metres (x east, y north) a point is
 *  origin + R * (a * u + d * f). */
export interface TableFrame {
  /** The plate radius in metres: one unit of the frame. */
  R: number;
  u: [number, number];
  f: [number, number];
  /** The table's rectangle: a in [-halfW, halfW], d in [-front, back] (back = the sill board's room edge). */
  halfW: number;
  front: number;
  back: number;
  /** The plate with its rim: a circle of this radius around [0, 0] that nothing else stands on. */
  plate: number;
  /** The rim's height. */
  lip: number;
}
export function tableFrame(look: { plateR: number; wallAt: number; wallBearing: number }, room: RoomLook): TableFrame {
  const b = (look.wallBearing * Math.PI) / 180;
  // the sill board comes 0.6 of the wall's thickness (0.12 R) into the room
  // with the window not seen the table has no edge in any frame: everything in front of the unseen wall is table
  const open = !room.windowSeen;
  return { R: look.plateR, u: [Math.cos(b), -Math.sin(b)], f: [Math.sin(b), Math.cos(b)], halfW: open ? 40 : room.tableHalf, front: open ? 40 : room.tableFront, back: (open ? room.light.wallAt : look.wallAt) - 0.072, plate: room.rimOut, lip: room.rimLip };
}
/** Whether a round thing of radius `r` at [a, d] (plate radii) stands whole on the table and clear of the plate
 *  (a twentieth of a radius between them). */
export const tableFree = (t: TableFrame, a: number, d: number, r = 0) => Math.abs(a) + r <= t.halfW && d - r >= -t.front && d + r <= t.back && Math.hypot(a, d) >= t.plate + 0.05 + r;

/** The plate's profile from the map disc's edge outward, as [radius, height] in plate radii, one way around (a lathe
 *  turns it; the surface's outside is on the left of the way): the well's wall (the map lies in a slight well), the
 *  broad rim rising gently to its edge, the thick edge rounded over, then the underside back in and down to the foot
 *  ring on the table. `top` is how many of the points are the upper side (the rest is under the edge). */
export function rimProfile(room: Pick<RoomLook, 'rimOut' | 'rimLip'>): [number, number][] { return rimShape(room).pts; }
export function rimShape(room: Pick<RoomLook, 'rimOut' | 'rimLip'>): { pts: [number, number][]; top: number; foot: number } {
  const w = room.rimOut - 1, h = room.rimLip, t = 0.3 * h, pts: [number, number][] = [];
  // the well's wall: a quarter of the way out, over half of the height, steepest in its middle
  for (let i = 0; i <= 8; i++) { const k = i / 8; pts.push([1 + 0.24 * w * k, 0.56 * h * k * k * (3 - 2 * k)]); }
  // the broad rim: nearly flat, a little hollow, up to the edge's top
  for (let i = 1; i <= 8; i++) { const k = i / 8; pts.push([1 + w * (0.24 + (0.76 - t / (2 * w)) * k), h * (0.56 + 0.44 * (0.8 * k + 0.2 * k * k))]); }
  const top = pts.length;
  // the edge: half a circle of the plate's thickness
  for (let i = 1; i <= 6; i++) { const a = (i / 6) * Math.PI; pts.push([1 + w - 0.5 * t + 0.5 * t * Math.sin(a), h - 0.5 * t + 0.5 * t * Math.cos(a)]); }
  // the underside: back in and down to the foot ring, which stands on the table just outside the disc
  const foot = 1 + 0.2 * w;
  for (let i = 1; i <= 6; i++) { const k = i / 6; pts.push([1 + w - 0.5 * t - (w - 0.5 * t - 0.2 * w) * k, (h - t) * (1 - k) * (1 - k)]); }
  return { pts, top, foot };
}

/** The wall's boxes beyond the window's own (wallBoxes): the plaster from the window wall's top to the room's whole
 *  height, and under the table's level down to the floor. */
export function wallExtras(g: WindowGeom, R: number, room: RoomLook): WallBox[] {
  const far = 12 * g.wallAt;
  return [{ a0: -far, a1: far, d0: 0, d1: g.thick, z0: g.height, z1: Math.max(g.height + R, room.wallHeight * R), kind: 0 }, { a0: -far, a1: far, d0: 0, d1: g.thick, z0: -room.floorDrop * R, z1: 0, kind: 0 }];
}

/** The camera's place from a world-to-clip matrix (column-major, as Three.js and MapLibre keep it): the one point
 *  whose clip x, y and w are all 0. Null for a matrix with no such point (an orthographic one). */
export function cameraOf(m: ArrayLike<number>): [number, number, number] | null {
  // rows 0, 1 and 3 of M times [x, y, z, 1] = 0
  const r = (row: number) => [m[row], m[4 + row], m[8 + row], m[12 + row]], [a, b, c] = [r(0), r(1), r(3)];
  const det = a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  if (!(Math.abs(det) > 1e-30)) return null;
  const x = (-a[3] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (-b[3] * c[2] + b[2] * c[3]) + a[2] * (-b[3] * c[1] + b[1] * c[3])) / det;
  const y = (a[0] * (-b[3] * c[2] + b[2] * c[3]) + a[3] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (-b[0] * c[3] + b[3] * c[0])) / det;
  const z = (a[0] * (-b[1] * c[3] + b[3] * c[1]) - a[1] * (-b[0] * c[3] + b[3] * c[0]) - a[3] * (b[0] * c[1] - b[1] * c[0])) / det;
  return [x, y, z];
}

// ------------------------------------------------------------------------------------------------------------ tray

export type TrayTexts = { en: string[]; ro: string[] };
/** `fx.tasteRelief.tray`: the drawn tray beside the plate. An illustration: ink on paper, layers of equal height, no
 *  class color, no amount; one paper tag per ingredient. */
export const TASTE_TRAY = {
  enabled: false,
  /** The tray starts to rise `at` s into the step, over `rise` s (0 = standing from the first frame). */
  at: 0.4,
  rise: 1.6,
  /** The ingredients of this step, one tag and one layer each (the first at the top), by language. */
  labels: { en: [], ro: [] } as TrayTexts,
  /** The set the tray carried on the step before (the swap starts from it); empty = none. */
  from: { en: [], ro: [] } as TrayTexts,
  /** The tags appear at `labelsAt` s, over `labelFade` s. */
  labelsAt: 2.3,
  labelFade: 0.5,
  /** With `from`: the old tags leave from `swapAt` s and the new ones are in `swap` s later. */
  swapAt: 0.5,
  swap: 1.5,
  /** The tray sinks back from `sinkAt` s over `sink` s (-1 = it stays). */
  sinkAt: -1,
  sink: 0.6,
  /** Where it stands, in plate radii from the plate's center: [to the right along the wall, toward the wall], for a
   *  wide frame and for a tall one (4:5, 9:16). */
  wide: [1.39, -0.41] as [number, number],
  tall: [-0.98, -1.56] as [number, number],
  /** Its width, depth and height, in plate radii. */
  size: [0.3, 0.3, 0.76] as [number, number, number],
  /** The tags' type size (px at 1080p) and face. */
  type: 20,
  font: 'Inter, system-ui, sans-serif',
};
export type TrayLook = typeof TASTE_TRAY;
const texts = (v: unknown): TrayTexts => {
  const list = (a: unknown) => (Array.isArray(a) ? a.filter((s) => typeof s === 'string' && s.trim()).map((s) => String(s).trim()).slice(0, 6) : []);
  const o = (v ?? {}) as { en?: unknown; ro?: unknown };
  return { en: list(o.en), ro: list(o.ro) };
};
/** The tray of a step (`fx.tasteRelief.tray`) over the defaults, every value inside its range; no label, no tray. */
export function trayLook(v: unknown): TrayLook {
  const o = { ...TASTE_TRAY, ...((v && typeof v === 'object' ? v : {}) as Partial<TrayLook>) };
  const num = (x: unknown, lo: number, hi: number, d: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d);
  const pair = (x: unknown, d: [number, number]): [number, number] => (Array.isArray(x) && x.length === 2 ? [num(x[0], -6, 6, d[0]), num(x[1], -6, 6, d[1])] : [...d]);
  const labels = texts(o.labels), size = Array.isArray(o.size) && o.size.length === 3 ? o.size : TASTE_TRAY.size;
  return {
    enabled: o.enabled === true && labels.en.length > 0, at: num(o.at, 0, 60, 0.4), rise: num(o.rise, 0, 10, 1.6), labels, from: texts(o.from), labelsAt: num(o.labelsAt, 0, 60, 2.3), labelFade: num(o.labelFade, 0, 10, 0.5),
    swapAt: num(o.swapAt, 0, 60, 0.5), swap: num(o.swap, 0, 10, 1.5), sinkAt: num(o.sinkAt, -1, 60, -1), sink: num(o.sink, 0, 10, 0.6), wide: pair(o.wide, TASTE_TRAY.wide), tall: pair(o.tall, TASTE_TRAY.tall),
    size: [num(size[0], 0.1, 3, 0.3), num(size[1], 0.1, 3, 0.3), num(size[2], 0.1, 3, 0.76)], type: num(o.type, 10, 60, 20), font: typeof o.font === 'string' && o.font ? o.font : TASTE_TRAY.font,
  };
}
/** A language's tags; Romanian falls back to English when a step gives none (never an empty tray). */
export const trayTexts = (t: TrayTexts, lang: 'en' | 'ro') => (lang === 'ro' && t.ro.length ? t.ro : t.en);

export interface TrayState {
  /** How far the tray stands out of the table, 0..1. */
  up: number;
  /** The old set's tags (`from`), the step's own tags, 0..1. */
  old: number;
  tags: number;
  /** Which set's layers are drawn: 0 the old one, 1 the step's own. */
  mix: number;
}
/** The tray `u` seconds into its step. `still` (reduced motion): the end state at once. */
export function trayState(t: TrayLook, u: number, still = false): TrayState {
  if (!t.enabled) return { up: 0, old: 0, tags: 0, mix: 1 };
  const sinks = t.sinkAt >= 0;
  if (still) return { up: sinks ? 0 : 1, old: 0, tags: sinks ? 0 : 1, mix: 1 };
  const rise = t.rise > 0 ? smooth((u - t.at) / t.rise) : 1;
  const down = !sinks ? 0 : t.sink > 0 ? smooth((u - t.sinkAt) / t.sink) : u >= t.sinkAt ? 1 : 0;
  // the tags leave in the first 40 % of the sink, before the paper does
  const gone = !sinks ? 0 : t.sink > 0 ? smooth((u - t.sinkAt) / (0.4 * t.sink)) : down;
  const swaps = t.from.en.length > 0, w = Math.max(1e-6, t.swap);
  const old = swaps ? 1 - smooth((u - t.swapAt) / (0.4 * w)) : 0;
  const own = swaps ? smooth((u - t.swapAt - 0.6 * w) / (0.4 * w)) : t.labelFade > 0 ? smooth((u - t.labelsAt) / t.labelFade) : u >= t.labelsAt ? 1 : 0;
  return { up: rise * (1 - down), old: old * rise * (1 - gone), tags: own * rise * (1 - gone), mix: swaps ? smooth((u - t.swapAt - 0.3 * w) / (0.4 * w)) : 1 };
}
/** When the tray's sequence ends, seconds into the step (the live clock runs until then). */
export const trayEnd = (t: TrayLook) => (!t.enabled ? 0 : Math.max(t.at + t.rise, t.from.en.length ? t.swapAt + t.swap : t.labelsAt + t.labelFade, t.sinkAt >= 0 ? t.sinkAt + t.sink : 0));

/** The tray's box on the table (metres from the plate's center, x east, y north): its base's center, its half width
 *  along the wall, its half depth, its height, and the wall's axes. A frame wider than 1.2:1 takes `wide`. */
export function trayPlace(t: TrayLook, plateR: number, wallBearing: number, aspect: number): { x: number; y: number; hw: number; hd: number; h: number; u: [number, number]; f: [number, number] } {
  const b = (wallBearing * Math.PI) / 180, f: [number, number] = [Math.sin(b), Math.cos(b)], u: [number, number] = [Math.cos(b), -Math.sin(b)];
  const [a, d] = aspect > 1.2 ? t.wide : t.tall;
  return { x: plateR * (a * u[0] + d * f[0]), y: plateR * (a * u[1] + d * f[1]), hw: 0.5 * t.size[0] * plateR, hd: 0.5 * t.size[1] * plateR, h: t.size[2] * plateR, u, f };
}

/** A grain's radius (m): its own, or what makes it `px` pixels across (at 1080p; `scale` = the frame's short side /
 *  1080) where a pixel is `mpp` metres, whichever is larger. `px` 0: its own. */
export const grainRadius = (meters: number, px: number, mpp: number, scale = 1) => (px > 0 && mpp > 0 ? Math.max(meters, 0.5 * px * scale * mpp) : meters);

// --------------------------------------------------------------------------------------------------------- framing

/** A MapLibre camera: lng, lat, zoom, bearing, pitch. */
export type SceneCam = [number, number, number, number, number];
const EARTH = 40075016.686, MAP_TAN = 1 / 3;   // MapLibre's own lens: 36.87 degrees, tan of its half = 1/3
/** Where a point of the table's frame (plate radii: right, toward the window, up) falls in a frame `h` px high seen by
 *  `cam`: px from the frame's middle, x to the right, y UP. MapLibre's own perspective (the zoom's scale at the
 *  center, the camera 1.5 frame heights away), the plate's center at `plate` (lng, lat). */
export function tableToScreen(cam: readonly number[], plate: readonly [number, number], look: { plateR: number; wallBearing: number }, pt: readonly [number, number, number], h: number): [number, number] {
  const rad = Math.PI / 180, kx = 111_320 * Math.cos(plate[1] * rad), ky = 110_574, wb = look.wallBearing * rad, R = look.plateR;
  const e = R * (pt[0] * Math.cos(wb) + pt[1] * Math.sin(wb)) - (cam[0] - plate[0]) * kx, n = R * (-pt[0] * Math.sin(wb) + pt[1] * Math.cos(wb)) - (cam[1] - plate[1]) * ky;
  const mpp = (EARTH * Math.cos(cam[1] * rad)) / (512 * 2 ** cam[2]), D = (0.5 * h) / MAP_TAN, b = cam[3] * rad, p = cam[4] * rad;
  const x = (e * Math.cos(b) - n * Math.sin(b)) / mpp, y = (e * Math.sin(b) + n * Math.cos(b)) / mpp, z = (pt[2] * R) / mpp;
  const depth = y * Math.sin(p) - z * Math.cos(p) + D;
  return [(D * x) / depth, (D * (y * Math.cos(p) + z * Math.sin(p))) / depth];
}
/** The camera that looks at a point of the table's frame (plate radii) from the table's own front (its bearing the
 *  wall's, plus `turn`), `mpp` metres a pixel at that point. */
export function tableCam(plate: readonly [number, number], look: { plateR: number; wallBearing: number }, at: readonly [number, number], mpp: number, pitch: number, turn = 0): SceneCam {
  const rad = Math.PI / 180, wb = look.wallBearing * rad, R = look.plateR;
  const lat = plate[1] + (R * (-at[0] * Math.sin(wb) + at[1] * Math.cos(wb))) / 110_574, lng = plate[0] + (R * (at[0] * Math.cos(wb) + at[1] * Math.sin(wb))) / (111_320 * Math.cos(plate[1] * rad));
  const r = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;
  return [r(lng, 5), r(lat, 5), r(Math.log2((EARTH * Math.cos(lat * rad)) / (512 * mpp)), 2), r(look.wallBearing + turn, 1), pitch];
}
/** The box (px from the frame's middle: x0, x1, y0, y1; y up) of a set of table points in a frame. */
export function screenBox(cam: readonly number[], plate: readonly [number, number], look: { plateR: number; wallBearing: number }, pts: readonly (readonly [number, number, number])[], h: number): [number, number, number, number] {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of pts) { const [x, y] = tableToScreen(cam, plate, look, p, h); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return [x0, x1, y0, y1];
}
/** The plate's outer edge (its lip) and a card's four corners, as table points. */
export const plateEdge = (room: Pick<RoomLook, 'rimOut' | 'rimLip'>, n = 72): [number, number, number][] => Array.from({ length: n }, (_, k) => [room.rimOut * Math.cos((2 * Math.PI * k) / n), room.rimOut * Math.sin((2 * Math.PI * k) / n), room.rimLip]);
export function cardCorners(at: readonly [number, number], w: number, h: number, turn: number): [number, number, number][] {
  const t = (turn * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [at[0] + 0.5 * (i * w * c - j * h * s), at[1] + 0.5 * (i * w * s + j * h * c), 0]);
}
/** The menu card's place for a frame's shape (wider than 1.2:1: `wide`): center, width, height, turn. */
export const MENU_ASPECT = 1448 / 1024;
export function menuPlace(room: Pick<RoomLook, 'menu'>, aspect: number): { at: [number, number]; w: number; h: number; turn: number } {
  // (three shapes: wide; tall, 4:5; a tower, 9:16: the taller the frame, the farther up the card lies, so on the plate's
  // own views it is out of the frame or a thin edge at its top, never half a page behind the legend)
  return { at: aspect > 1.2 ? room.menu.wide : aspect < 0.65 ? room.menu.tower : room.menu.tall, w: room.menu.width, h: room.menu.width * MENU_ASPECT, turn: room.menu.turn };
}

/** The tablecloth's own light as the layer's shader computes it (linear, before the ACES curve): the room's ambient
 *  and the window's daylight, tinted by the sun. For the check that the white cloth never burns out. */
export const CLOTH_LIGHT = { ambient: 0.5, sun: 0.5 } as const;
export function clothLit(color: readonly [number, number, number], sun: number, tint: readonly [number, number, number], ambient = 1): [number, number, number] {
  return [0, 1, 2].map((k) => color[k] * (CLOTH_LIGHT.ambient * ambient + CLOTH_LIGHT.sun * sun * tint[k])) as [number, number, number];
}

/** The share of the frame's height (from its middle, down) under which the cue card lies: nothing that must be read
 *  on the table (the menu's page, its footer) goes lower. Measured on the 16:9 Play frame; assumed for the tall ones. */
export const CUE_TOP = -0.27;
export const cueTop = (format: '16x9' | '4x5' | '9x16') => (format === '9x16' ? -0.17 : format === '4x5' ? -0.26 : CUE_TOP);
/** The toothpick's tip over the mounds, as a table point (plate radii): the mound's top and the toothpick over it. */
export const FLAG_TIP: [number, number, number] = [0, 0.1, 0.8];
/** The clip's views of the table for a format (16x9 at 1920 x 1080, 4x5 at 1080 x 1350, 9x16 at 1080 x 1920), from the
 *  table's own front (the wall's bearing) and above:
 *  - `flat`: the plate with its flat map, the menu a clear edge at the right (16:9), never a cut title;
 *  - `plate`: lower, at 60 degrees: the mounds and the cabbage in profile, the plate still across the frame;
 *  - `menu`: the camera on the menu card, turned to its page, the whole page with its footer over the cue card;
 *  - `both`: eased back, the plate and the menu together (the return and the question).
 *  The table has no edge in any of them.  */
export function tasteCams(plate: readonly [number, number], look: { plateR: number; wallBearing: number }, room: Pick<RoomLook, 'menu'>, format: '16x9' | '4x5' | '9x16'): { flat: SceneCam; plate: SceneCam; menu: SceneCam; both: SceneCam } {
  const wide = format === '16x9', m = menuPlace(room, wide ? 16 / 9 : format === '9x16' ? 9 / 16 : 0.8), cam = (at: [number, number], mpp: number, pitch: number, turn = 0) => tableCam(plate, look, at, mpp, pitch, turn);
  // (round 11: the toothpick's tip stays in the frame on the flag's steps, so the standing view is a little farther;
  // eased back, the plate and the menu sit low, the plate's rim just over the cue card)
  if (wide) return { flat: cam([0, -0.6], 6.6, 50), plate: cam([0, -0.38], 7.3, 60), menu: cam([m.at[0] - 0.1, m.at[1] - 0.72], 8.1, 46, -m.turn), both: cam([1.3, -0.25], 11.2, 50) };
  // the tall frames: the plate fills the width, centered, both rims inside; the menu lies to its right, wholly out of
  // the frame on the plate's own views (never behind the top legend). The return and the question come back to the
  // plate alone there: a view wide enough for the two side by side looks past the unseen window's wall and leaves the
  // plate under half the width
  const tall = format === '9x16';
  return tall
    ? { flat: cam([0, -0.39], 10, 50), plate: cam([0, -0.39], 10, 50), menu: cam([m.at[0] - 0.08, m.at[1] - 0.58], 8.5, 46, -m.turn), both: cam([0, -0.39], 10, 50) }
    : { flat: cam([0, -0.25], 10, 50), plate: cam([0, -0.11], 10.1, 56), menu: cam([m.at[0] - 0.08, m.at[1] - 0.52], 9, 46, -m.turn), both: cam([0, -0.25], 10, 50) };
}
