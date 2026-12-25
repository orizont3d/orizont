// What is added for the map:
// - the color ramp on a fixed scale, not the hour's own range;
// - the wind is the grid of the pipeline's wind_grid.py;
// - the clock: a fixed 30 updates per second of the clip's time, the first state and every drop from a fixed seed
//   (Play and the export draw the same trails at the same second, as far as both run every frame);
import { MercatorCoordinate, type CustomLayerInterface, type CustomRenderMethodInput, type Map as MLMap } from 'maplibre-gl';
import { styleUsable } from './day-layers';
import { cleanGl, freeGl } from './gl-clean';
import { animSeconds, exporting } from '../core/anim-clock';
import { dataUrl } from '@orizont3d/data/data';
import { stepSecondNow } from './node-click';

export interface WindGlLook {
  /** the grid set (data/wind-grid/<place>/<set>/) and the local hour held */
  grid: string; hour: number;
  /** particles (a square number is used), the trails' fade per update, speed of the particles */
  particles?: number; fade?: number; speed?: number; dropRate?: number; dropRateBump?: number;
  /** Each particle drawn as a brush stroke along the flow, `length` x `width` css px */
  brush?: { length: number; width: number };
  /** the hour's own speed range over the city, km/h [min, max]: denser and thicker where the wind is stronger (0 = off) */
  range?: [number, number];
  world?: boolean;
  cam?: [number, number, number];
  /** the painted look until this second of the step, then `after` laid over it */
  brushUntil?: number; after?: Partial<WindGlLook>;
  fadeIn?: number; fadeOutAt?: number;
  /** stop the wind where it is now (the same grid and view as the step before): the last moving frame held */
  still?: boolean;
  /** On entering the step, the trails redrawn from the particles where they are now, in this look (the painted
   *  strokes), over `repaint` updates, then held (with `still`) */
  repaint?: number;
  /** the canvas weave's strength on the painted strokes (0-1, default 0.12; only while `brush` is on) */
  grain?: number;
  /** the opening still: updates run at once when the step starts, then held still for `freeze` s */
  preroll?: number; freeze?: number;
  /** the restart spots */
  cluster?: number;
  /** the wind outside the grid's box, u / v in km/h (WindNinja's domain average: GFS 44.2 km/h from 280 degrees) */
  domain?: [number, number];
  scaleKmh?: number;
  /** the particle's size */
  point?: number;
  /** the opacity of the wind over the map (the stars stay what is read first) */
  opacity?: number;
  ramp?: Record<string, string>;
  /** The festivals whose light the wind carries: where, color, reach and carry (m), and the step second it lights at */
  carry?: { at: [number, number]; color: string; reach: number; carry: number; on: number }[];
}
export const WINDY_SKY_RAMP: Record<string, string> = { '0.0': '#17116b', '0.1': '#173679', '0.2': '#4888c8', '0.3': '#7fc5dc', '0.4': '#d5d283', '0.5': '#c3ad33', '0.6': '#dfa953', '1.0': '#17116b' };

let look: WindGlLook | null = null;
export const setWindGlLook = (l: WindGlLook | null) => { look = l; };
export const windGlLookNow = () => look;
export const WINDGL_ID = 'fx:windgl';
let readyKey = '', readyU: number | null = null;
export const windReadyU = (): number | null => (look && readyKey === JSON.stringify(look) ? readyU : null);
/** ?fxdebug=1: the wind layer's numbers, read by the HUD (ui/FxDebug.tsx) */
export const dbg = { inits: 0, frames: 0, mode: '', grid: '', u: 0 as number | null, frozen: false };
const WORLD_SIZE = 1024, WORLD_SRC = 'windgl-world', WORLD_LAYER = 'fx:windgl-world';
// The world canvas is made on first use, not when the module loads (the module is imported where there is no DOM: the tests).
let worldBuf: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; image: ImageData; pixels: Uint8Array } | null = null;
function world() {
  if (!worldBuf) {
    const canvas = document.createElement('canvas'); canvas.width = WORLD_SIZE; canvas.height = WORLD_SIZE;
    const ctx = canvas.getContext('2d')!;
    worldBuf = { canvas, ctx, image: ctx.createImageData(WORLD_SIZE, WORLD_SIZE), pixels: new Uint8Array(WORLD_SIZE * WORLD_SIZE * 4) };
  }
  return worldBuf;
}
const MAXLAT = 85.051129;
const MAX_CARRY = 8;
const LUT_W = 96, LUT_H = 54;

const drawVert = `precision mediump float;
attribute float a_index;
uniform sampler2D u_particles;
uniform float u_particles_res;
uniform float u_point;
varying vec2 v_particle_pos;
varying float v_jit;
void main() {
    vec4 color = texture2D(u_particles, vec2(
        fract(a_index / u_particles_res),
        floor(a_index / u_particles_res) / u_particles_res));
    v_particle_pos = vec2(
        color.r / 255.0 + color.b,
        color.g / 255.0 + color.a);
    v_jit = fract(sin(a_index * 12.9898) * 43758.5453);
    gl_PointSize = u_point;
    gl_Position = vec4(2.0 * v_particle_pos.x - 1.0, 1.0 - 2.0 * v_particle_pos.y, 0, 1);
}`;
const drawFrag = `precision mediump float;
uniform sampler2D u_wind;
uniform vec2 u_wind_min;
uniform vec2 u_wind_max;
uniform sampler2D u_color_ramp;
// The festivals' carried light (uv of the grid box; reach, carry in uv; the strength of each now)
uniform vec4 u_carry[${MAX_CARRY}];
uniform vec4 u_carry_color[${MAX_CARRY}];
uniform vec2 u_aspect;
uniform vec4 u_view; uniform vec4 u_box; uniform float u_scale; uniform vec2 u_domain;
uniform float u_brush; uniform float u_brush_width; uniform vec2 u_range;
varying vec2 v_particle_pos;
varying float v_jit;
// the map's change: a point of the screen (uv, y down) -> mercator (the view's corners, top-down camera) -> lon / lat ->
// the grid's uv over its box (west, south, east, north)
float sinhf(float x) { return 0.5 * (exp(x) - exp(-x)); }
uniform sampler2D u_lut; uniform float u_use_lut; uniform vec2 u_lut_res;
vec4 lutAt(vec2 p) {
    vec2 q = clamp(p, 0.0, 1.0) * (u_lut_res - 1.0), i = floor(q), f = q - i, px = 1.0 / u_lut_res, c = (i + 0.5) * px;
    vec4 a = texture2D(u_lut, c), b = texture2D(u_lut, c + vec2(px.x, 0.0)), d = texture2D(u_lut, c + vec2(0.0, px.y)), e = texture2D(u_lut, c + px);
    vec4 r = mix(mix(a, b, f.x), mix(d, e, f.x), f.y); r.z = min(min(a.z, b.z), min(d.z, e.z));
    return r;
}
vec2 windUv(vec2 p) {
    if (u_use_lut > 0.5) { vec4 L = lutAt(p); if (L.z < 0.5) return vec2(-1000.0); /* off the globe: a flat map never reaches it (west of a grid is only a little below 0) */ return vec2((L.x - u_box.x) / (u_box.z - u_box.x), (u_box.w - L.y) / (u_box.w - u_box.y)); }
    vec2 m = vec2(mix(u_view.x, u_view.z, p.x), mix(u_view.y, u_view.w, p.y));
    float lon = m.x * 360.0 - 180.0;
    float lat = degrees(atan(sinhf(3.14159265 * (1.0 - 2.0 * m.y))));
    return vec2((lon - u_box.x) / (u_box.z - u_box.x), (u_box.w - lat) / (u_box.w - u_box.y));
}
void main() {
    vec2 wv = windUv(v_particle_pos); if (wv.x < -500.0) discard; vec2 e2 = min(wv, 1.0 - wv);
    vec2 velocity = mix(u_domain, mix(u_wind_min, u_wind_max, texture2D(u_wind, clamp(wv, 0.0, 1.0)).rg), clamp(min(e2.x, e2.y) / 0.05, 0.0, 1.0));
    float speed_t = clamp(length(velocity) / u_scale + (u_brush > 0.5 ? (v_jit - 0.5) * 0.12 : 0.0), 0.0, 1.0);   // alternating tones in a band
    vec2 ramp_pos = vec2(fract(16.0 * speed_t), floor(16.0 * speed_t) / 16.0);
    float sl = u_range.y > 0.0 ? clamp((length(velocity) - u_range.x) / max(1.0, u_range.y - u_range.x), 0.0, 1.0) : 1.0;
    vec4 c = texture2D(u_color_ramp, ramp_pos);
    // where the wind blows TO, in the box's metres (v north = up = -y in uv)
    vec2 dir = normalize(vec2(velocity.x, -velocity.y) + 1e-6);
    float best = 0.0; vec3 tint = vec3(0.0);
    for (int i = 0; i < ${MAX_CARRY}; i++) {
        vec4 e = u_carry[i];
        if (u_carry_color[i].a <= 0.0) continue;
        vec2 d = (v_particle_pos - e.xy) * u_aspect;
        float along = dot(d, dir), side = abs(d.x * dir.y - d.y * dir.x);
        float w = step(-e.z, along) * (1.0 - smoothstep(e.z, e.z * 2.0, side - along * 0.12)) * (1.0 - smoothstep(0.0, e.w, max(0.0, along))) * u_carry_color[i].a;
        if (w > best) { best = w; tint = u_carry_color[i].rgb; }
    }
    vec3 rgb = mix(c.rgb, tint, best);
    if (u_brush > 0.5) {
        // A short thick brush stroke along the flow (round ends), +-6 % in tone, some with a darker rim (impasto); the
        // point sprite is the stroke's box
        vec2 q = gl_PointCoord - 0.5;
        vec2 along = dir, across = vec2(-dir.y, dir.x);
        float a1 = dot(q, along) / (0.5 * mix(0.45, 1.0, sl)), a2 = dot(q, across) / (u_brush_width * mix(0.35, 1.0, sl));
        float r = a1 * a1 + a2 * a2;
        if (r > 1.0) discard;
        rgb *= 0.94 + 0.12 * v_jit;
        if (v_jit > 0.55 && r > 0.55) rgb *= 0.72;
    }
    gl_FragColor = vec4(rgb, c.a);
}`;
const quadVert = `precision mediump float;
attribute vec2 a_pos;
varying vec2 v_tex_pos;
void main() {
    v_tex_pos = a_pos;
    gl_Position = vec4(1.0 - 2.0 * a_pos, 0, 1);
}`;
const screenFrag = `precision mediump float;
uniform sampler2D u_screen;
uniform float u_opacity;
uniform float u_grain;
varying vec2 v_tex_pos;
// A fine canvas weave on the painted strokes only (the dark ground stays flat), fixed to the screen's pixels, the
// same on every frame (no flicker); 0 = none (the fade pass, the 1 px threads)
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
    vec4 color = texture2D(u_screen, 1.0 - v_tex_pos);
    if (u_grain > 0.0) {
        vec2 p = gl_FragCoord.xy;
        float weave = 0.5 + 0.25 * (sin(p.x * 1.9) + sin(p.y * 1.9));
        float g = mix(weave, hash(floor(p)), 0.4);
        color.rgb *= 1.0 - u_grain * (g - 0.5) * 2.0;
    }
    gl_FragColor = vec4(floor(255.0 * color * u_opacity) / 255.0);
}`;
const updateFrag = `precision highp float;
uniform sampler2D u_particles;
uniform sampler2D u_wind;
uniform vec2 u_wind_res;
uniform vec2 u_wind_min;
uniform vec2 u_wind_max;
uniform float u_rand_seed;
uniform float u_speed_factor;
uniform float u_drop_rate;
uniform float u_drop_rate_bump;
uniform vec4 u_view; uniform vec4 u_box; uniform vec2 u_domain; uniform float u_cluster; uniform vec2 u_range;
varying vec2 v_tex_pos;
// the map's change: a point of the screen (uv, y down) -> mercator (the view's corners, top-down camera) -> lon / lat ->
// the grid's uv over its box (west, south, east, north)
float sinhf(float x) { return 0.5 * (exp(x) - exp(-x)); }
uniform sampler2D u_lut; uniform float u_use_lut; uniform vec2 u_lut_res;
vec4 lutAt(vec2 p) {
    vec2 q = clamp(p, 0.0, 1.0) * (u_lut_res - 1.0), i = floor(q), f = q - i, px = 1.0 / u_lut_res, c = (i + 0.5) * px;
    vec4 a = texture2D(u_lut, c), b = texture2D(u_lut, c + vec2(px.x, 0.0)), d = texture2D(u_lut, c + vec2(0.0, px.y)), e = texture2D(u_lut, c + px);
    vec4 r = mix(mix(a, b, f.x), mix(d, e, f.x), f.y); r.z = min(min(a.z, b.z), min(d.z, e.z));
    return r;
}
vec2 windUv(vec2 p) {
    if (u_use_lut > 0.5) { vec4 L = lutAt(p); if (L.z < 0.5) return vec2(-1000.0); /* off the globe: a flat map never reaches it (west of a grid is only a little below 0) */ return vec2((L.x - u_box.x) / (u_box.z - u_box.x), (u_box.w - L.y) / (u_box.w - u_box.y)); }
    vec2 m = vec2(mix(u_view.x, u_view.z, p.x), mix(u_view.y, u_view.w, p.y));
    float lon = m.x * 360.0 - 180.0;
    float lat = degrees(atan(sinhf(3.14159265 * (1.0 - 2.0 * m.y))));
    return vec2((lon - u_box.x) / (u_box.z - u_box.x), (u_box.w - lat) / (u_box.w - u_box.y));
}
const vec3 rand_constants = vec3(12.9898, 78.233, 4375.85453);
float rand(const vec2 co) {
    float t = dot(rand_constants.xy, co);
    return fract(sin(t) * (rand_constants.z + t));
}
vec2 lookup_wind(const vec2 uv) {
    vec2 px = 1.0 / u_wind_res;
    vec2 vc = (floor(uv * u_wind_res)) * px;
    vec2 f = fract(uv * u_wind_res);
    vec2 tl = texture2D(u_wind, vc).rg;
    vec2 tr = texture2D(u_wind, vc + vec2(px.x, 0)).rg;
    vec2 bl = texture2D(u_wind, vc + vec2(0, px.y)).rg;
    vec2 br = texture2D(u_wind, vc + px).rg;
    return mix(mix(tl, tr, f.x), mix(bl, br, f.x), f.y);
}
void main() {
    vec4 color = texture2D(u_particles, v_tex_pos);
    vec2 pos = vec2(color.r / 255.0 + color.b, color.g / 255.0 + color.a);
    vec2 wuv = windUv(pos);
    // inside the grid its wind; outside, the domain wind it was started from, blended over the last 5 % (no hard edge)
    vec2 e2 = min(wuv, 1.0 - wuv);
    float inside = clamp(min(e2.x, e2.y) / 0.05, 0.0, 1.0);
    vec2 velocity = mix(u_domain, mix(u_wind_min, u_wind_max, lookup_wind(clamp(wuv, 0.0, 1.0))), inside) / 3.6;
    float speed_t = length(velocity) / 36.0;
    // M/s * 0.0001 * speedFactor in screen uv (the map's screen, not the globe: no distortion)
    vec2 offset = vec2(velocity.x, -velocity.y) * 0.0001 * u_speed_factor;
    pos = fract(1.0 + pos + offset);
    vec2 seed = (pos + v_tex_pos) * u_rand_seed;
    // Thinned where the wind is weak, thickened where it is strong, from the wind itself: the local speed share (the
    // hour's own range over the city) raises the drop where it is low...
    float sl = clamp((length(velocity) * 3.6 - u_range.x) / max(1.0, u_range.y - u_range.x), 0.0, 1.0);
    float drop_rate = (u_range.y > 0.0 ? u_drop_rate * mix(4.0, 0.5, sl) : u_drop_rate) + speed_t * u_drop_rate_bump;
    float drop = max(step(1.0 - drop_rate, rand(seed)), wuv.x < -500.0 ? 1.0 : 0.0);
    vec2 random_pos = vec2(rand(seed + 1.3), rand(seed + 2.1));
    // With clusters, a dropped particle restarts at one of a few fixed spots (a tiny jitter), so the trails gather
    // into separate threads with dark space between them
    if (u_cluster > 0.5) {
        float k = floor(rand(seed + 3.7) * u_cluster);
        random_pos = vec2(rand(vec2(k, 1.7)), rand(vec2(k, 3.1))) + (vec2(rand(seed + 5.3), rand(seed + 6.1)) - 0.5) * 0.006;
    }
    // ... and a restart prefers the windy places: up to 3 tries, the first kept whose random falls under its speed^1.7
    if (u_range.y > 0.0) {
        for (int t = 0; t < 3; t++) {
            vec2 cand = vec2(rand(seed + 7.1 + float(t)), rand(seed + 8.3 + float(t)));
            vec2 cw = windUv(cand);
            float cs = clamp((length(mix(u_wind_min, u_wind_max, lookup_wind(clamp(cw, 0.0, 1.0)))) - u_range.x) / max(1.0, u_range.y - u_range.x), 0.0, 1.0);
            if (rand(seed + 9.7 + float(t)) < pow(cs, 1.7)) { random_pos = cand; break; }
        }
    }
    pos = mix(pos, random_pos, drop);
    gl_FragColor = vec4(fract(pos * 255.0), floor(pos * 255.0) / 255.0);
}`;
type Prog = { program: WebGLProgram } & Record<string, WebGLUniformLocation | number | WebGLProgram>;
function program(gl: WebGLRenderingContext, vs: string, fs: string): Prog {
  const sh = (t: number, s: string) => { const x = gl.createShader(t)!; gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(String(gl.getShaderInfoLog(x))); return x; };
  const p = gl.createProgram()!; gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(String(gl.getProgramInfoLog(p)));
  const w: Prog = { program: p } as Prog;
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); i++) { const a = gl.getActiveAttrib(p, i)!; w[a.name] = gl.getAttribLocation(p, a.name); }
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const u = gl.getActiveUniform(p, i)!; w[u.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(p, u.name)!; }
  return w;
}
function texture(gl: WebGLRenderingContext, filter: number, data: Uint8Array | TexImageSource, w?: number, h?: number) {
  const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  if (data instanceof Uint8Array) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w!, h!, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, data);
  gl.bindTexture(gl.TEXTURE_2D, null);
  return t;
}
/** A 256 x 1 gradient read back as bytes (a 16 x 16 texture for the draw shader). */
function colorRamp(colors: Record<string, string>): Uint8Array {
  const c = document.createElement('canvas'); c.width = 256; c.height = 1;
  const x = c.getContext('2d')!, g = x.createLinearGradient(0, 0, 256, 0);
  for (const stop of Object.keys(colors)) g.addColorStop(+stop, colors[stop]);
  x.fillStyle = g; x.fillRect(0, 0, 256, 1);
  return new Uint8Array(x.getImageData(0, 0, 256, 1).data);
}
/** The first particle state from a fixed seed. */
export function seededState(n: number, seed = 25): Uint8Array {
  const s = new Uint8Array(n * 4);
  let h = (seed * 2654435761) >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; s[i] = h & 255; }
  return s;
}
/** The update's random seed at update `k`. */
export const updateSeed = (k: number) => { const x = Math.sin(k * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };

interface Grid { bbox: [number, number, number, number]; width: number; height: number; uMin: number; uMax: number; vMin: number; vMax: number; image: HTMLImageElement }
const gridCache = new Map<string, Promise<Grid | null>>();
/** the grids already in (sync), so a step whose grid was fetched ahead draws on its very first frame */
const gridReady = new Map<string, Grid>();
export const prefetchWindGrid = (place: string, set: string, hour: number) => { void loadGrid(place, set, hour); };
function loadGrid(place: string, set: string, hour: number): Promise<Grid | null> {
  const key = `${place}/${set}/${hour}`;
  let p = gridCache.get(key);
  if (!p) {
    p = fetch(dataUrl(`data/wind-grid/${place}/${set}/index.json`)).then((r) => (r.ok ? r.json() : null)).then(async (idx: { grid: { bbox: [number, number, number, number]; width: number; height: number }; frames: { id: string; hourLocal: number; uMin: number; uMax: number; vMin: number; vMax: number }[] } | null) => {
      const f = idx?.frames.find((x) => x.hourLocal === hour);
      if (!idx || !f) return null;
      const image = new Image(); image.crossOrigin = 'anonymous'; image.src = dataUrl(`data/wind-grid/${place}/${set}/${f.id}.png`);
      await image.decode();
      const g = { bbox: idx.grid.bbox, width: idx.grid.width, height: idx.grid.height, uMin: f.uMin, uMax: f.uMax, vMin: f.vMin, vMax: f.vMax, image };
      gridReady.set(key, g);
      return g;
    }).catch(() => null);
    gridCache.set(key, p);
  }
  return p;
}

export class WindGlLayer implements CustomLayerInterface {
  id = WINDGL_ID; type = 'custom' as const; renderingMode = '2d' as const;
  private gl?: WebGLRenderingContext; private map?: MLMap;
  private progs?: { draw: Prog; screen: Prog; update: Prog };
  private quad?: WebGLBuffer; private fb?: WebGLFramebuffer; private index?: WebGLBuffer;
  private ramp?: WebGLTexture; private wind?: WebGLTexture; private state0?: WebGLTexture; private state1?: WebGLTexture;
  private back?: WebGLTexture; private screen?: WebGLTexture;
  private res = 0; private n = 0; private w = 0; private h = 0;
  private grid: Grid | null = null; private gridKey = ''; private rampKey = '';
  private done = -1; private start = 0; private lastU: number | null = null; private prerollView: number[] | null = null; private mode: 'screen' | 'world' | null = null; private lookKey = ''; private lastGrid = ''; private lastLookObj: WindGlLook | null = null; private lastView: number[] | null = null; private stable = 0;
  private place: string;
  constructor(place: string) { this.place = place; }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map; this.gl = gl; this.start = animSeconds();
    try {
      this.progs = { draw: program(gl, drawVert, drawFrag), screen: program(gl, quadVert, screenFrag), update: program(gl, quadVert, updateFrag) };
    } catch (e) { console.error('windgl: a shader did not build', e); return; }
    this.quad = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]), gl.STATIC_DRAW);
    this.fb = gl.createFramebuffer()!;
  }

  onRemove() {
    const gl = this.gl; if (!gl) return;
    freeGl(gl, { textures: [this.ramp, this.wind, this.state0, this.state1, this.back, this.screen, this.lut], framebuffers: [this.fb], buffers: [this.quad, this.index], programs: this.progs ? [this.progs.draw.program as WebGLProgram, this.progs.screen.program as WebGLProgram, this.progs.update.program as WebGLProgram] : [] });
    this.ramp = this.wind = this.state0 = this.state1 = this.back = this.screen = this.lut = undefined; this.progs = undefined; this.res = 0; this.w = 0; this.h = 0; this.gridKey = ''; this.rampKey = '';
  }

  private particles(count: number) {
    const gl = this.gl!, res = Math.ceil(Math.sqrt(count));
    if (res === this.res) return;
    this.res = res; this.n = res * res;
    const s = seededState(this.n);
    freeGl(gl, { textures: [this.state0, this.state1], buffers: [this.index] });
    this.state0 = texture(gl, gl.NEAREST, s, res, res); this.state1 = texture(gl, gl.NEAREST, s, res, res);
    const idx = new Float32Array(this.n); for (let i = 0; i < this.n; i++) idx[i] = i;
    this.index = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, this.index); gl.bufferData(gl.ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  }
  private reset() {
    const gl = this.gl!, empty = new Uint8Array(this.w * this.h * 4), s = seededState(this.n);
    for (const t of [this.back!, this.screen!]) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.w, this.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, empty); }
    for (const t of [this.state0!, this.state1!]) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.res, this.res, 0, gl.RGBA, gl.UNSIGNED_BYTE, s); }
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  private attr(p: Prog, buf: WebGLBuffer, name: string, k: number) { const gl = this.gl!, loc = p[name] as number; gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, k, gl.FLOAT, false, 0, 0); }
  private bind(t: WebGLTexture, unit: number) { const gl = this.gl!; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); }
  private target(t: WebGLTexture | null) { const gl = this.gl!; gl.bindFramebuffer(gl.FRAMEBUFFER, t ? this.fb! : null); if (t) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); }

  private view(): [number, number, number, number] | null {
    const m = this.map; if (!m) return null;
    const c = m.getCanvas(), a = m.unproject([0, 0]), b = m.unproject([c.clientWidth, c.clientHeight]);
    const A = MercatorCoordinate.fromLngLat(a), B = MercatorCoordinate.fromLngLat(b);
    return [A.x, A.y, B.x, B.y];
  }
  private sizeTo(w: number, h: number) {
    if (w === this.w && h === this.h) return;
    const gl = this.gl!, empty = new Uint8Array(w * h * 4);
    this.w = w; this.h = h;
    freeGl(gl, { textures: [this.back, this.screen] });
    this.back = texture(gl, gl.NEAREST, empty, w, h); this.screen = texture(gl, gl.NEAREST, empty, w, h);
  }

  private useLut = false; private lut?: WebGLTexture; private lutData = new Float32Array(LUT_W * LUT_H * 4);
  /** The screen's lon / lat on a LUT_W x LUT_H lattice (row 0 = the top), z = 1 where the point is on the globe (it
   *  projects back onto itself), from the map's own unproject: exact for any projection, the globe included. */
  private buildLut(gl: WebGLRenderingContext) {
    const m = this.map; if (!m) return;
    const c = m.getCanvas(), W = c.clientWidth, H = c.clientHeight, d = this.lutData;
    for (let j = 0; j < LUT_H; j++) for (let i = 0; i < LUT_W; i++) {
      const x = (i / (LUT_W - 1)) * W, y = (j / (LUT_H - 1)) * H, k = (j * LUT_W + i) * 4;
      let on = 0, lon = 0, lat = 0;
      try { const ll = m.unproject([x, y]); const p = m.project(ll); lon = ll.lng; lat = ll.lat; on = Math.hypot(p.x - x, p.y - y) < 2 ? 1 : 0; } catch { on = 0; }
      d[k] = lon; d[k + 1] = lat; d[k + 2] = on; d[k + 3] = 0;
    }
    const g2 = gl as WebGL2RenderingContext;
    if (!this.lut) { this.lut = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, this.lut); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
    gl.bindTexture(gl.TEXTURE_2D, this.lut);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    g2.texImage2D(gl.TEXTURE_2D, 0, g2.RGBA32F, LUT_W, LUT_H, 0, gl.RGBA, gl.FLOAT, d);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }
  private lutUniforms(p: Prog) {
    const gl = this.gl!;
    if (this.lut) { gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.lut); }
    gl.uniform1i(p.u_lut as WebGLUniformLocation, 3); gl.uniform1f(p.u_use_lut as WebGLUniformLocation, this.useLut && this.lut ? 1 : 0); gl.uniform2f(p.u_lut_res as WebGLUniformLocation, LUT_W, LUT_H);
  }

  /** The faded trails and the particles into the screen texture, then the particles moved. */
  private step(k: number, l: WindGlLook, g: Grid, u: number | null, view: [number, number, number, number]) {
    const gl = this.gl!, P = this.progs!, [w, s, e, n] = g.bbox;
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.STENCIL_TEST); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.colorMask(true, true, true, true);
    this.bind(this.wind!, 0); this.bind(this.state0!, 1);
    this.target(this.screen!); gl.viewport(0, 0, this.w, this.h);
    gl.useProgram(P.screen.program); this.attr(P.screen, this.quad!, 'a_pos', 2); this.bind(this.back!, 2);
    gl.uniform1i(P.screen.u_screen as WebGLUniformLocation, 2); gl.uniform1f(P.screen.u_opacity as WebGLUniformLocation, l.fade ?? 0.996); gl.uniform1f(P.screen.u_grain as WebGLUniformLocation, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.useProgram(P.draw.program); this.attr(P.draw, this.index!, 'a_index', 1); this.bind(this.ramp!, 2);
    gl.uniform1i(P.draw.u_wind as WebGLUniformLocation, 0); gl.uniform1i(P.draw.u_particles as WebGLUniformLocation, 1); gl.uniform1i(P.draw.u_color_ramp as WebGLUniformLocation, 2);
    this.lutUniforms(P.draw);
    gl.uniform1f(P.draw.u_particles_res as WebGLUniformLocation, this.res);
    gl.uniform1f(P.draw.u_point as WebGLUniformLocation, (l.brush ? l.brush.length : l.point ?? 1) * (window.devicePixelRatio || 1));
    gl.uniform1f(P.draw.u_brush as WebGLUniformLocation, l.brush ? 1 : 0); gl.uniform1f(P.draw.u_brush_width as WebGLUniformLocation, l.brush ? l.brush.width / l.brush.length / 2 : 0.25);
    gl.uniform2f(P.draw.u_wind_min as WebGLUniformLocation, g.uMin, g.vMin); gl.uniform2f(P.draw.u_wind_max as WebGLUniformLocation, g.uMax, g.vMax);
    gl.uniform4f(P.draw.u_view as WebGLUniformLocation, ...view); gl.uniform4f(P.draw.u_box as WebGLUniformLocation, w, s, e, n);
    gl.uniform1f(P.draw.u_scale as WebGLUniformLocation, l.scaleKmh ?? 130);
    gl.uniform2f(P.draw.u_domain as WebGLUniformLocation, l.domain?.[0] ?? 0, l.domain?.[1] ?? 0);
    gl.uniform2f(P.draw.u_range as WebGLUniformLocation, l.range?.[0] ?? 0, l.range?.[1] ?? 0);
    gl.uniform2f(P.draw.u_aspect as WebGLUniformLocation, 1, this.h / this.w);
    // the festivals' carried light, in the screen's uv (their reach and carry in px over the screen's width)
    const m = this.map!, cw = m.getCanvas().clientWidth, ch = m.getCanvas().clientHeight;
    const mpp = 156543.03392 * Math.cos((m.getCenter().lat * Math.PI) / 180) / 2 ** m.getZoom();
    const carry = new Float32Array(MAX_CARRY * 4), col = new Float32Array(MAX_CARRY * 4);
    (l.carry ?? []).slice(0, MAX_CARRY).forEach((c, i) => {
      const p = m.project(c.at);
      carry.set([p.x / cw, p.y / ch, c.reach / mpp / cw, c.carry / mpp / cw], i * 4);
      const lit = u === null ? 1 : Math.min(1, Math.max(0, (u - c.on) / 0.8));
      const hx = (j: number) => parseInt(c.color.slice(1 + 2 * j, 3 + 2 * j), 16) / 255;
      col.set([hx(0), hx(1), hx(2), lit], i * 4);
    });
    gl.uniform4fv(P.draw.u_carry as WebGLUniformLocation, carry); gl.uniform4fv(P.draw.u_carry_color as WebGLUniformLocation, col);
    gl.drawArrays(gl.POINTS, 0, this.n);
    this.target(null);
    const t = this.back; this.back = this.screen; this.screen = t;
    this.target(this.state1!); gl.viewport(0, 0, this.res, this.res);
    gl.useProgram(P.update.program); this.attr(P.update, this.quad!, 'a_pos', 2);
    gl.uniform1i(P.update.u_wind as WebGLUniformLocation, 0); gl.uniform1i(P.update.u_particles as WebGLUniformLocation, 1);
    this.lutUniforms(P.update);
    gl.uniform1f(P.update.u_rand_seed as WebGLUniformLocation, updateSeed(k));
    gl.uniform2f(P.update.u_wind_res as WebGLUniformLocation, g.width, g.height);
    gl.uniform2f(P.update.u_wind_min as WebGLUniformLocation, g.uMin, g.vMin); gl.uniform2f(P.update.u_wind_max as WebGLUniformLocation, g.uMax, g.vMax);
    gl.uniform4f(P.update.u_view as WebGLUniformLocation, ...view); gl.uniform4f(P.update.u_box as WebGLUniformLocation, w, s, e, n);
    gl.uniform2f(P.update.u_domain as WebGLUniformLocation, l.domain?.[0] ?? 0, l.domain?.[1] ?? 0);
    gl.uniform1f(P.update.u_cluster as WebGLUniformLocation, l.cluster ?? 0);
    gl.uniform2f(P.update.u_range as WebGLUniformLocation, l.range?.[0] ?? 0, l.range?.[1] ?? 0);
    gl.uniform1f(P.update.u_speed_factor as WebGLUniformLocation, l.speed ?? 1);
    gl.uniform1f(P.update.u_drop_rate as WebGLUniformLocation, l.dropRate ?? 0.003); gl.uniform1f(P.update.u_drop_rate_bump as WebGLUniformLocation, l.dropRateBump ?? 0.01);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    const s2 = this.state0; this.state0 = this.state1; this.state1 = s2;
    this.target(null);
  }

  render(gl0: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    // The painted look (thick strokes) only on the frozen frame and the first seconds of the motion (`brushUntil`, the
    // step's own seconds), then the look `after`
    const u0 = stepSecondNow(), l0 = look, lookKey = l0 ? JSON.stringify(l0) : '';
    const l = l0 && l0.brushUntil !== undefined && u0 !== null && u0 >= l0.brushUntil ? { ...l0, brush: undefined, ...(l0.after ?? {}) } : l0;
    const gl = this.gl, P = this.progs;
    if (!gl || gl0 !== gl || !l || !P) return;
    cleanGl(gl);   // never the previous layer's stencil / scissor / depth / mask (map/gl-clean.ts)
    const key = `${l.grid}/${l.hour}`;
    if (key !== this.gridKey && gridReady.has(`${this.place}/${key}`)) {
      // fetched ahead: at once, this frame
      this.gridKey = key; this.grid = gridReady.get(`${this.place}/${key}`)!; freeGl(gl, { textures: [this.wind] }); this.wind = texture(gl, gl.LINEAR, this.grid.image); if (this.w) this.reset();
    }
    if (key !== this.gridKey) { this.gridKey = key; this.grid = null; void loadGrid(this.place, l.grid, l.hour).then((g) => { if (g && this.gridKey === key) { this.grid = g; freeGl(gl, { textures: [this.wind] }); this.wind = texture(gl, gl.LINEAR, g.image); if (this.w) this.reset(); this.map?.triggerRepaint(); } }); }
    const g = this.grid;
    if (!g || !this.wind) return;
    const rk = JSON.stringify(l.ramp ?? WINDY_SKY_RAMP);
    if (rk !== this.rampKey) { this.rampKey = rk; freeGl(gl, { textures: [this.ramp] }); this.ramp = texture(gl, gl.LINEAR, colorRamp(l.ramp ?? WINDY_SKY_RAMP), 16, 16); }
    this.particles(l.particles ?? 262144);
    const tr = args.defaultProjectionData.projectionTransition, worldNow = false as boolean;
    // The globe of the fly-out stays without wind (the wind lives on the flat map only)
    if (tr > 0.01) return;
    this.useLut = false;
    void this.buildLut;   // kept for a wind on the globe (the table of the screen's lon / lat), off for now
    let view: [number, number, number, number] | null = worldNow ? [0, 0, 1, 1] : this.view(); if (!view) return;
    if (l.cam && l.preroll && this.map) {
      const c = this.map.getCanvas(), mc = MercatorCoordinate.fromLngLat([l.cam[0], l.cam[1]]), k = 512 * 2 ** l.cam[2];
      view = [mc.x - c.clientWidth / 2 / k, mc.y - c.clientHeight / 2 / k, mc.x + c.clientWidth / 2 / k, mc.y + c.clientHeight / 2 / k];
    }
    const prev = gl.getParameter(gl.VIEWPORT) as Int32Array, fbo = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    if (worldNow) this.sizeTo(WORLD_SIZE, WORLD_SIZE); else this.sizeTo(gl.drawingBufferWidth, gl.drawingBufferHeight);
    const mode = worldNow ? 'world' : 'screen', switched = !!l.world && this.mode !== null && this.mode !== mode;
    if (this.mode === 'world' && mode === 'screen') { worldBuf?.ctx.clearRect(0, 0, WORLD_SIZE, WORLD_SIZE); }
    this.mode = mode;
    const u = stepSecondNow();
    const t = exporting() ? animSeconds() : animSeconds() - this.start, k = Math.floor(t * 30);
    let restart = false;
    if (k < this.done) { this.reset(); this.done = k - 1; restart = true; }
    if (this.done < 0) this.done = k - 1;
    if (u !== null && this.lastU !== null && u < this.lastU - 0.25 && l0 === this.lastLookObj) restart = true;
    this.lastU = u; this.lastLookObj = l0;
    const span = Math.abs(view[2] - view[0]) || 1;
    // only a real jump of the camera (a tenth of the view), not its drift: the still is not remade every frame
    const moved = !!l.preroll && !!this.prerollView && u !== null && u < (l.freeze ?? 0) && view.some((x, i) => Math.abs(x - this.prerollView![i]) > 0.1 * span);
    if (lookKey !== this.lookKey || restart || moved || switched) {
      // a new step on the same grid, played on (not sought): the wind goes on from where it is; a new grid, a seek or
      // a first look start it again a camera cut (the view jumps by more than a tenth) is a new frame: the wind starts
      // again there, not the old trails
      const jumped = !!this.lastView && view.some((x, i) => Math.abs(x - this.lastView![i]) > 0.1 * (Math.abs(view[2] - view[0]) || 1));
      const sameGrid = this.lastGrid === `${l.grid}/${l.hour}` && !restart && this.lookKey !== '' && !jumped;
      const fresh = (lookKey !== this.lookKey || restart) && !sameGrid;
      this.lastGrid = `${l.grid}/${l.hour}`;
      this.lookKey = lookKey; dbg.inits++;
      if (!l.preroll && !switched && fresh) {
        // entered (or sought) mid-step: the trails as they would be at this second (at most 8 s of them), not a blank
        this.reset(); const n = u === null ? 0 : Math.min(30, Math.floor(u * 30));
        for (let j = 0; j < n; j++) this.step(-1 - j, l, g, u, view);
        this.done = k; this.prerollView = [...view];
      }
      if (l.repaint && !switched && !restart) {
        // the particles kept, only the trails cleared and drawn again in this look
        const gl2 = this.gl!, empty = new Uint8Array(this.w * this.h * 4);
        for (const t of [this.back!, this.screen!]) { gl2.bindTexture(gl2.TEXTURE_2D, t); gl2.texImage2D(gl2.TEXTURE_2D, 0, gl2.RGBA, this.w, this.h, 0, gl2.RGBA, gl2.UNSIGNED_BYTE, empty); }
        gl2.bindTexture(gl2.TEXTURE_2D, null);
        for (let j = 0; j < l.repaint; j++) this.step(-1 - j, l, g, 0, view);
        this.done = k; this.prerollView = [...view];
      } else if (l.preroll || switched) { this.reset(); for (let j = 0; j < (l.preroll ?? 60); j++) this.step(-1 - j, l, g, 0, view); this.done = k; this.prerollView = [...view]; }
      readyKey = ''; readyU = null; this.stable = 0;   // ready only once the view holds (below)
    }
    // The step's still can be made on the step before's view (the camera's cut lands a frame later): the wind counts
    // as ready only after three frames on one view; a change of view re-makes it (moved) and waits again
    const same = !!this.lastView && view.every((x, i) => Math.abs(x - this.lastView![i]) <= 1e-6 * (Math.abs(view[2] - view[0]) || 1) + 1e-12);
    this.stable = same ? this.stable + 1 : 0;
    if ((this.stable >= 3 || (l.cam && l.preroll)) && readyKey !== lookKey && u !== null) { readyKey = lookKey; readyU = u; }
    this.lastView = [...view];
    // `still` stops the wind where it is (the step before's trails kept as they are, no update, no fade)
    const frozen = (!!l.preroll && u !== null && u < (l.freeze ?? 0)) || !!l.still;
    dbg.frames++; dbg.mode = mode; dbg.grid = this.gridKey; dbg.u = u; dbg.frozen = frozen;
    const lStep = !same && this.stable === 0 && !frozen ? { ...l, fade: Math.min(l.fade ?? 0.996, 0.9) } : l;
    if (!frozen && (u !== null || exporting())) for (let j = 0; j < Math.min(4, k - this.done); j++) { this.step(this.done + 1 + j, lStep, g, u, view); }
    this.done = k;
    if (worldNow) {
      // the world's trails read back into the canvas the map drapes (rows bottom-up: the source's corners are flipped)
      this.target(this.back!);
      gl.readPixels(0, 0, WORLD_SIZE, WORLD_SIZE, gl.RGBA, gl.UNSIGNED_BYTE, world().pixels);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(prev[0], prev[1], prev[2], prev[3]);
      // rows bottom-up from GL (south first): flipped so the canvas's first row is the north, as the source expects
      const row = WORLD_SIZE * 4;
      for (let r = 0; r < WORLD_SIZE; r++) world().image.data.set(world().pixels.subarray((WORLD_SIZE - 1 - r) * row, (WORLD_SIZE - r) * row), r * row);
      world().ctx.putImageData(world().image, 0, 0);
      if (u !== null) this.map?.triggerRepaint();
      return;
    }
    // The screen texture over the map, alpha blended
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(prev[0], prev[1], prev[2], prev[3]);
    gl.useProgram(P.screen.program); this.attr(P.screen, this.quad!, 'a_pos', 2); this.bind(this.back!, 2);
    const fin = l.fadeIn && u !== null ? Math.min(1, Math.max(0, u / l.fadeIn)) : 1, fout = l.fadeOutAt !== undefined && u !== null ? Math.min(1, Math.max(0, 1 - (u - l.fadeOutAt) / 0.6)) : 1;
    gl.uniform1i(P.screen.u_screen as WebGLUniformLocation, 2); gl.uniform1f(P.screen.u_opacity as WebGLUniformLocation, (l.opacity ?? 1) * fin * fout);
    gl.uniform1f(P.screen.u_grain as WebGLUniformLocation, l.brush ? (l.grain ?? 0.12) : 0);
    // the map leaves a raster's tile mask on (stencil) when an image source drew before: off, or the wind shows
    // only inside that tile
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.STENCIL_TEST); gl.disable(gl.SCISSOR_TEST); gl.colorMask(true, true, true, true);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE0);
    if (u !== null) this.map?.triggerRepaint();
  }
}

/** The wind's layer under the stars (before the cultural sky's dust when it is there). */
export function ensureWindGl(m: MLMap, place: string) {
  // 'idle' may never come while Play repaints; try again shortly
  if (!styleUsable(m)) { window.setTimeout(() => ensureWindGl(m, place), 100); return; }
  try {
    for (const id of ['fx:outline-glow', 'fx:outline']) if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', 'none');
    const wl = look;
    if (wl?.world) {
      // the whole world's trails, top left, top right, bottom right, bottom left (the canvas is north-up)
      if (!m.getSource(WORLD_SRC)) m.addSource(WORLD_SRC, { type: 'canvas', canvas: world().canvas, animate: true, coordinates: [[-180, MAXLAT], [180, MAXLAT], [180, -MAXLAT], [-180, -MAXLAT]] } as never);
      if (!m.getLayer(WORLD_LAYER)) m.addLayer({ id: WORLD_LAYER, type: 'raster', source: WORLD_SRC, paint: { 'raster-fade-duration': 0, 'raster-resampling': 'linear', 'raster-opacity': wl.opacity ?? 1 } }, m.getLayer('fx:story-cworld') ? 'fx:story-cworld' : undefined);
      else m.setLayoutProperty(WORLD_LAYER, 'visibility', 'visible');
    } else if (m.getLayer(WORLD_LAYER)) m.setLayoutProperty(WORLD_LAYER, 'visibility', 'none');
    const before = m.getLayer('fx:story-cline') ? 'fx:story-cline' : m.getLayer('fx:story-cdust') ? 'fx:story-cdust' : undefined;
    if (!m.getLayer(WINDGL_ID)) m.addLayer(new WindGlLayer(place), before);
    else m.moveLayer(WINDGL_ID, before);
  } catch (e) { console.error('windgl: the layer was not added', e); }
}
