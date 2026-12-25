// Each module is a real one: glass over a grid of 108 half-cells, a thin aluminium frame, on a low ballasted mount
// (two rails, four feet, two concrete blocks), tilted south (or, with the east-west layout, in pairs to the east and
// the west). The glass is dark blue-black; it gives back a little of the sky (Schlick's Fresnel, held low: a
// module's glass is anti-reflective) and the scene's real sun as a highlight only where the sun's reflection off the
// tilted glass reaches the camera, so the bright spot sits on a few rows and moves with the camera and the hour; at
// night the rows are dark glass under the night sky.
//
// The rows come in one after another, south to north, on the clip's clock when a clip drives it (solarPanelsNow), on
// the animation clock from the step's arrival otherwise (the export's frame time while exporting); all standing under
// reduced motion.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds, exporting } from '../core/anim-clock';
import { UNKNOWN_H } from '../core/building-look';
import { sunTint } from '../core/facade-real';
import { prefersReducedMotion } from '../core/motion';
import { appearProgress, layoutRoof, lookLayout, panelFade, ROW_SHARE, SOLAR_LAYOUT, SOLAR_LIFT, SOLAR_MODULE, solarPanelsNow, type HeroRoof, type SolarLayout, type SolarPanelsLook } from '../core/solar-panels';
import { drawLayer, localFrame, setLayerCamera } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

export const SOLAR_PANELS_LAYER = 'three:solar-panels';

// The parts of a module (aPart): the glass face, the frame and the back, the mount's aluminium, the ballast.
const GLASS = 0, FRAME = 1, MOUNT = 2, BALLAST = 3;

/** One module with its mount, around the centre of its footprint on the roof (x east, y north, z up; metres). The
 *  glass face carries its own metres as uv (across, up the slope). Exported for the tests. */
export function moduleGeometry(tilt: number): { position: number[]; normal: number[]; uv: number[]; part: number[] } {
  const { w: W, l: L, thickness: T } = SOLAR_MODULE;
  const t = (tilt * Math.PI) / 180, ct = Math.cos(t), st = Math.sin(t), depth = L * ct, z0 = SOLAR_LAYOUT.clearance;
  const position: number[] = [], normal: number[] = [], uv: number[] = [], part: number[] = [];
  // a point of the panel's own frame (a across, b up the slope, n through its thickness) on the roof
  const at = (a: number, b: number, n: number): [number, number, number] => [a, b * ct - n * st - depth / 2, b * st + n * ct + z0];
  const quad = (p: [number, number, number][], nrm: [number, number, number], uvs: [number, number][], kind: number) => {
    for (const i of [0, 1, 2, 0, 2, 3]) { position.push(...p[i]); normal.push(...nrm); uv.push(...uvs[i]); part.push(kind); }
  };
  const flat: [number, number][] = [[0, 0], [0, 0], [0, 0], [0, 0]];
  const h = W / 2;
  // the glass, the back, the four sides of the frame
  quad([at(-h, 0, T), at(h, 0, T), at(h, L, T), at(-h, L, T)], [0, -st, ct], [[0, 0], [W, 0], [W, L], [0, L]], GLASS);
  quad([at(-h, 0, 0), at(-h, L, 0), at(h, L, 0), at(h, 0, 0)], [0, st, -ct], flat, FRAME);
  quad([at(-h, 0, 0), at(h, 0, 0), at(h, 0, T), at(-h, 0, T)], [0, -ct, -st], flat, FRAME);
  quad([at(h, L, 0), at(-h, L, 0), at(-h, L, T), at(h, L, T)], [0, ct, st], flat, FRAME);
  quad([at(-h, L, 0), at(-h, 0, 0), at(-h, 0, T), at(-h, L, T)], [-1, 0, 0], flat, FRAME);
  quad([at(h, 0, 0), at(h, L, 0), at(h, L, T), at(h, 0, T)], [1, 0, 0], flat, FRAME);
  // a box on the roof's axes (the mount): no bottom
  const box = (x0: number, x1: number, y0: number, y1: number, za: number, zb: number, kind: number) => {
    quad([[x0, y0, zb], [x1, y0, zb], [x1, y1, zb], [x0, y1, zb]], [0, 0, 1], flat, kind);
    quad([[x0, y0, za], [x1, y0, za], [x1, y0, zb], [x0, y0, zb]], [0, -1, 0], flat, kind);
    quad([[x1, y1, za], [x0, y1, za], [x0, y1, zb], [x1, y1, zb]], [0, 1, 0], flat, kind);
    quad([[x0, y1, za], [x0, y0, za], [x0, y0, zb], [x0, y1, zb]], [-1, 0, 0], flat, kind);
    quad([[x1, y0, za], [x1, y1, za], [x1, y1, zb], [x1, y0, zb]], [1, 0, 0], flat, kind);
  };
  const r = 0.02, rise = L * st;
  for (const x of [-0.3 * W, 0.3 * W]) {
    box(x - r, x + r, -depth / 2 - 0.05, depth / 2 + 0.05, 0, 0.04, MOUNT);                     // the rail on the roof
    box(x - r, x + r, -depth / 2 + 0.03, -depth / 2 + 0.07, 0.04, z0 + 0.05 * st, MOUNT);       // the front foot
    box(x - r, x + r, depth / 2 - 0.09, depth / 2 - 0.05, 0.04, z0 + rise - 0.07 * st, MOUNT);  // the rear post
    box(x - 0.2, x + 0.2, -0.1, 0.1, 0.04, 0.1, BALLAST);                                       // the block that holds it down
  }
  return { position, normal, uv, part };
}

const VERT = /* glsl */ `
attribute vec3 iAt;        // the module's centre on the roof (m) and its row's order (0 the first .. 1 the last)
attribute vec2 iRot;       // the way it faces: the turn from the south, as (cos, sin)
attribute float aPart;
uniform float uK; uniform float uBase;
varying vec2 vUv; varying vec3 vN; varying vec3 vWorld; varying float vPart; varying vec2 vTone;
void main() {
  // the row's entrance (core/solar-panels.ts rowAppear)
  float p = 1.0;
  if (uK < 1.0) { float x = clamp((uK - iAt.z * ${(1 - ROW_SHARE).toFixed(3)}) / ${ROW_SHARE.toFixed(3)}, 0.0, 1.0); p = 1.0 - (1.0 - x) * (1.0 - x) * (1.0 - x); }
  if (p <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  // it settles onto the roof from a little above, growing to its size
  vec3 q = position * mix(0.55, 1.0, p);
  q.xy = vec2(iRot.x * q.x - iRot.y * q.y, iRot.y * q.x + iRot.x * q.y);
  q.z += (1.0 - p) * 2.5;
  vec3 w = vec3(iAt.xy + q.xy, uBase + q.z);
  vec3 nrm = vec3(iRot.x * normal.x - iRot.y * normal.y, iRot.y * normal.x + iRot.x * normal.y, normal.z);
  // no two modules are mounted to the same tenth of a degree: the highlight breaks up from one to the next
  vec2 h2 = fract(sin(vec2(dot(iAt.xy, vec2(12.9898, 78.233)), dot(iAt.xy, vec2(39.346, 11.135)))) * 43758.5453) - 0.5;
  nrm.xy += 0.006 * h2 * step(aPart, 0.5);
  vUv = uv; vN = nrm; vWorld = w; vPart = aPart; vTone = iAt.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(w, 1.0);
}`;

const FRAG = /* glsl */ `
uniform float uAlpha; uniform float uTime;
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), u.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), u.x), u.y); }
uniform vec3 uSun; uniform vec3 uSunColor; uniform vec3 uSkyZenith; uniform vec3 uSkyHorizon; uniform vec3 uEye;
uniform float uReflect; uniform float uGlint; uniform float uDay; uniform vec2 uSize; uniform float uFrame; uniform vec2 uCells;
varying vec2 vUv; varying vec3 vN; varying vec3 vWorld; varying float vPart; varying vec2 vTone;
// The share of a pixel (fw metres wide) covered by lines 'width' wide, every 'period' metres: a box filter, so the
// grid neither shimmers nor brightens when the cells are smaller than a pixel.
float lineInt(float t, float period, float width) {
  float k = floor(t / period + 0.5);
  return width * k + clamp(t - period * k, -0.5 * width, 0.5 * width) + 0.5 * width;
}
float lines(float x, float period, float width, float fw) {
  float w = max(fw, 1e-5);
  return clamp((lineInt(x + 0.5 * w, period, width) - lineInt(x - 0.5 * w, period, width)) / w, 0.0, 1.0);
}
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(uEye - vWorld);
  if (dot(n, v) < 0.0) n = -n;
  float sunUp = smoothstep(-0.01, 0.03, uSun.z);
  // the light: the sky's own (neutral), and the sun where it is up
  float amb = 0.3 + 0.35 * uDay;
  vec3 light = vec3(amb) + 0.6 * uSunColor * sunUp * max(dot(n, uSun), 0.0);
  vec3 col;
  if (vPart < 0.5) {
    // the glass face: the frame's lip, then the cells with the backsheet between them and the fine busbars on them
    vec2 fw = fwidth(vUv);
    vec2 edge = min(vUv, uSize - vUv);
    float d = min(edge.x, edge.y), aa = max(fw.x, fw.y);
    float frame = 1.0 - smoothstep(uFrame - 0.5 * aa, uFrame + 0.5 * aa, d);
    vec2 inner = vUv - vec2(uFrame + 0.012);
    vec2 period = (uSize - 2.0 * (uFrame + 0.012)) / uCells;
    float gap = max(lines(inner.x, period.x, 0.005, fw.x), lines(inner.y, period.y, 0.005, fw.y));
    float bus = lines(inner.y, period.y / 10.0, 0.0012, fw.y);
    float mtone = (fract(sin(dot(vTone, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.25;
    vec3 face = vec3(0.022, 0.032, 0.068) * (1.0 + mtone) + vec3(0.03, 0.035, 0.05) * 0.5 * bus;
    face = mix(face, vec3(0.3, 0.32, 0.36), gap) * (0.6 + 0.4 * min(light, vec3(1.3)));
    // The glass over them, as there: the sky read along the reflection's direction, a Fresnel weight (after
    // fake-glow-material, MIT), the night's sky dim. Held lower here and cooled, so a low sun's yellow
    // horizon does not paint every row: a module's glass is anti-reflective, it is not a mirror.
    vec3 r = reflect(-v, n);
    // 14:15: the sky of the moment as the map draws it (its horizon and zenith from the real Sun, not cooled),
    // drifting clouds read along the reflection (a value noise on the clip's clock: the same frame on every export),
    // the Sun's halo; still anti-reflective glass, the reflection weighted by Fresnel. 16:00 (the glass came out black
    // in the afternoon): uDay is the full day's weight, near 0 with a low Sun; the sky in the glass follows the Sun
    // being up instead (full from a few degrees over the horizon, dim at night)
    float dayK = max(uDay, smoothstep(-0.05, 0.08, uSun.z));
    vec3 sky = mix(uSkyHorizon, uSkyZenith, smoothstep(0.0, 0.6, r.z));
    sky = mix(uSkyZenith * 0.15, sky, max(dayK, 0.08));
    vec2 cp = r.xy / max(r.z, 0.08) * 1.6 + vec2(uTime * 0.012, uTime * 0.004);
    float cl = smoothstep(0.55, 0.85, vnoise(cp) * 0.65 + vnoise(cp * 2.3) * 0.35) * smoothstep(0.02, 0.2, r.z);
    vec3 cloud = mix(uSkyHorizon * 0.6, vec3(0.92, 0.93, 0.95), dayK);
    sky = mix(sky, cloud, cl * 0.75);
    float halo = pow(max(dot(r, uSun), 0.0), 24.0) * sunUp;
    sky += uSunColor * halo * 0.8 * (1.0 - cl);
    float fres = 0.04 + 0.96 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0);
    // 15:30: by day a clear reflection whatever the angle, the night's held low
    float refl = min(0.8, (0.35 + 0.65 * fres) * uReflect * mix(0.4, 1.0, dayK));
    // The sun's glint, the same two lobes (300 and 24 there: a whole block lit up).:
    // 1200 / 300 were a pinpoint that flickered at 1080p; 400 / 80 keep a small steady patch moving over the rows.
    float rs = max(dot(r, uSun), 0.0);
    vec3 glint = uSunColor * sunUp * uGlint * (6.0 * pow(rs, 400.0) + 0.6 * pow(rs, 80.0)) * (0.3 + 0.7 * fres);
    vec3 glass = mix(face, sky, refl) + glint;
    vec3 alu = vec3(0.62, 0.64, 0.67) * light;
    col = mix(glass, alu, frame);
  } else if (vPart < 2.5) {
    col = vec3(0.56, 0.58, 0.61) * light;
  } else {
    col = vec3(0.5, 0.49, 0.47) * light;
  }
  gl_FragColor = vec4(min(col, vec3(1.0)), uAlpha);
}`;

export class SolarPanelsLayer implements CustomLayerInterface {
  readonly id = SOLAR_PANELS_LAYER;
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private mesh?: THREE.Mesh;
  private layout: SolarLayout;
  private t0 = animSeconds();
  private eye4 = new THREE.Vector4();
  private inv = new THREE.Matrix4();
  private uniforms = {
    uK: { value: 1 }, uBase: { value: 0 }, uAlpha: { value: 1 }, uTime: { value: 0 },
    uSun: { value: new THREE.Vector3(0.3, -0.5, 0.8).normalize() }, uSunColor: { value: new THREE.Color(1, 0.97, 0.92) },
    uSkyZenith: { value: new THREE.Color('#5b8fd6') }, uSkyHorizon: { value: new THREE.Color('#cfe0f2') }, uEye: { value: new THREE.Vector3(0, 0, 1e5) },
    uReflect: { value: 0.6 }, uGlint: { value: 1 }, uDay: { value: 1 },
    uSize: { value: new THREE.Vector2(SOLAR_MODULE.w, SOLAR_MODULE.l) }, uFrame: { value: SOLAR_MODULE.frame }, uCells: { value: new THREE.Vector2(SOLAR_MODULE.cellsAcross, SOLAR_MODULE.cellsUp) },
  };
  private mat = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, transparent: true });

  private roof: HeroRoof;
  private look: SolarPanelsLook;

  constructor(roof: HeroRoof, look: SolarPanelsLook, startedAt?: number) {
    this.roof = roof; this.look = look;
    localFrame(roof.center, this.origin);
    this.layout = layoutRoof(roof, lookLayout(look));
    this.uniforms.uReflect.value = look.reflection; this.uniforms.uGlint.value = look.glint;
    if (startedAt !== undefined) this.t0 = startedAt;
  }

  /** The modules laid out (for the console's line and the tests). */
  get count() { return this.layout.modules.length; }
  /** The layout drawn (for a camera on one module: core/solar-panels.ts moduleSpot, moduleCam). */
  get drawn(): SolarLayout { return this.layout; }

  setLook(look: SolarPanelsLook) {
    const rebuild = look.tilt !== this.look.tilt || look.spacing !== this.look.spacing || look.orientation !== this.look.orientation;
    this.look = look;
    this.uniforms.uReflect.value = look.reflection; this.uniforms.uGlint.value = look.glint;
    if (rebuild) { this.layout = layoutRoof(this.roof, lookLayout(look)); if (this.renderer) { this.clear(); this.build(); } }
    this.map?.triggerRepaint();
  }

  /** The sun in the layer's frame (x east, y north, z up), its altitude (degrees) and the day's share (0 night .. 1 day). */
  setSun(dir: [number, number, number], altitudeDeg: number, day: number) {
    this.uniforms.uSun.value.set(dir[0], dir[1], dir[2]).normalize();
    const t = sunTint(altitudeDeg);
    this.uniforms.uSunColor.value.setRGB(t.color[0] * t.strength, t.color[1] * t.strength, t.color[2] * t.strength);
    this.uniforms.uDay.value = Math.min(1, Math.max(0, day));
    this.map?.triggerRepaint();
  }

  setSky(horizon: string, zenith: string) {
    this.uniforms.uSkyHorizon.value.set(horizon); this.uniforms.uSkyZenith.value.set(zenith);
    this.map?.triggerRepaint();
  }

  /** The step came again: the live clock starts over (from `at` on the animation clock, now if not given). */
  /** 14:15: called before each frame (the Sun and the sky of the clip's hour, through the time-lapse). */
  onFrame: (() => void) | null = null;

  restart(at?: number) { this.t0 = at ?? animSeconds(); this.map?.triggerRepaint(); }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    this.build();
  }

  private clear() { if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh = undefined; } }

  onRemove() { this.clear(); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  /** Called when the layer is dropped for good (the place changed). */
  dispose() { this.mat.dispose(); }

  private build() {
    const { modules, rows } = this.layout;
    if (!modules.length) return;
    const g = moduleGeometry(this.layout.tilt);
    const geom = new THREE.InstancedBufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(g.position, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(g.normal, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2));
    geom.setAttribute('aPart', new THREE.Float32BufferAttribute(g.part, 1));
    const at = new Float32Array(modules.length * 3);
    // A layout laid in a turned frame comes back to the real one (its centres, and each module's facing)
    const back = -(this.layout.rotation ?? 0), bc = Math.cos((back * Math.PI) / 180), bs = Math.sin((back * Math.PI) / 180);
    modules.forEach((m, i) => { const x = m.x + m.w / 2, y = m.y + m.d / 2; at[i * 3] = x * bc - y * bs; at[i * 3 + 1] = x * bs + y * bc; at[i * 3 + 2] = rows > 1 ? m.row / (rows - 1) : 0; });
    geom.setAttribute('iAt', new THREE.InstancedBufferAttribute(at, 3));
    // the mesh is built facing south; a module facing east is turned a quarter to the left, one facing west to the right
    const rot = new Float32Array(modules.length * 2);
    modules.forEach((m, i) => { const a = (m.face === 'E' ? 90 : m.face === 'W' ? -90 : 0) + back; rot[i * 2] = Math.cos((a * Math.PI) / 180); rot[i * 2 + 1] = Math.sin((a * Math.PI) / 180); });
    geom.setAttribute('iRot', new THREE.InstancedBufferAttribute(rot, 2));
    geom.instanceCount = modules.length;
    const mesh = new THREE.Mesh(geom, this.mat);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    this.mesh = mesh;
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const m = this.map;
    if (!this.renderer || !this.mesh || !m) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    const still = prefersReducedMotion() && !exporting();
    const clip = solarPanelsNow();
    const k = appearProgress(clip ?? animSeconds() - this.t0, this.look, still);
    const u = this.uniforms;
    this.onFrame?.();
    u.uK.value = k;
    u.uTime.value = still ? 0 : animSeconds(); // the clouds in the glass on the clip's clock (still under reduced motion)
    // 13:40: fading out as the camera goes far (the roofs step's zoom out), never cut
    u.uAlpha.value = panelFade(m.getZoom());
    if (u.uAlpha.value <= 0.001) return;
    // on the drawn roof: the ground under the building's centre, its height (the unknown one's drawn height), a little over
    u.uBase.value = (m.queryTerrainElevation?.(this.roof.center) ?? 0) + (this.roof.h ?? UNKNOWN_H) + SOLAR_LIFT;
    // the eye in local metres, from this frame's camera: M^-1 (0, 0, 1, 0)
    this.inv.copy(setLayerCamera(this.camera, args, this.origin)).invert();
    this.eye4.set(0, 0, 1, 0).applyMatrix4(this.inv);
    if (Math.abs(this.eye4.w) > 1e-12) u.uEye.value.set(this.eye4.x / this.eye4.w, this.eye4.y / this.eye4.w, this.eye4.z / this.eye4.w);
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
    if (k < 1 && clip === null && !exporting()) m.triggerRepaint();
  }
}
