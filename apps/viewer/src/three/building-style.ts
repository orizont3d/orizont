// The building style kit on the GPU (core/building-style.ts has the maths and the rules): one shell of the
// buildings in view (their walls, and their flat roofs when the style colors them) with one material that draws the
// chosen style, and the studs of the toy-brick style as one instanced mesh. Three.js on MapLibre's WebGL context, as
// every layer of the map (GLSL; a WebGPU renderer cannot share the map's context).
//            fine dark line, the brick's premultiplied relief as three tones (roof lighter, the wall away from a fixed
//            light darker), and windows from the brick's cell maths (a bay along the wall, a row per floor)
import * as THREE from 'three';
import { buildWalls, type Ring } from './walls';
import { brickDims, studBudget, studPoints, toonLight, type BuildingStyle, type DrawnStyle } from '../core/building-style';

export interface StyleBuilding { ring: Ring; holes?: Ring[]; cut?: boolean[]; height: number; /** false: the height is the map's stand-in, not a measured one. */ known: boolean; seed: number; ground: number }

export interface ShellBuffers { positions: Float32Array; uvs: Float32Array; normals: Float32Array; tops: Float32Array; seeds: Float32Array; edges: Float32Array; count: number; wallCount: number }

/** Lifts the flat roofs a hair over the map's own, so they win the depth test without fighting it. */
const CAP_LIFT = 0.05;

/**
 * The shell: the walls of three/walls.ts (uv in meters: along the wall, up it) and, with `caps`, the flat roofs
 * (triangulated footprints with their courtyards cut out; uv = the local x and y). `tops` is the wall's top in meters
 * per vertex, NEGATIVE when the height is not known, so a style can refuse to code what the data does not say.
 */
export function buildShell(buildings: StyleBuilding[], caps: boolean): ShellBuffers {
  const w = buildWalls(buildings.map((b) => ({ ring: b.ring, cut: b.cut, height: b.height, lit: b.known ? b.height : -b.height, seed: b.seed, ground: b.ground })));
  const pos: number[] = [], uv: number[] = [], nrm: number[] = [], top: number[] = [], seed: number[] = [], edge: number[] = [];
  if (caps) for (const b of buildings) {
    if (b.ring.length < 4) continue;
    const open = (r: Ring) => r.slice(0, -1).map(([x, y]) => new THREE.Vector2(x, y));
    const contour = open(b.ring), holes = (b.holes ?? []).filter((h) => h.length >= 4).map(open);
    const all = contour.concat(...holes);
    const z = b.height + b.ground + CAP_LIFT, t = b.known ? b.height : -b.height;
    for (const face of THREE.ShapeUtils.triangulateShape(contour, holes)) for (const i of face) {
      const p = all[i];
      pos.push(p.x, p.y, z); uv.push(p.x, p.y); nrm.push(0, 0, 1); top.push(t); seed.push(b.seed); edge.push(0, 0, -1, 0);
    }
  }
  const n = w.count, c = pos.length / 3;
  const positions = new Float32Array((n + c) * 3), uvs = new Float32Array((n + c) * 2), normals = new Float32Array((n + c) * 3);
  const tops = new Float32Array(n + c), seeds = new Float32Array(n + c), edges = new Float32Array((n + c) * 4);
  positions.set(w.positions); uvs.set(w.uvs); tops.set(w.floors); seeds.set(w.seeds); edges.set(w.edges);
  for (let i = 0; i < n; i++) { normals[i * 3] = w.normals[i * 2]; normals[i * 3 + 1] = w.normals[i * 2 + 1]; }
  positions.set(pos, n * 3); uvs.set(uv, n * 2); normals.set(nrm, n * 3); tops.set(top, n); seeds.set(seed, n); edges.set(edge, n * 4);
  return { positions, uvs, normals, tops, seeds, edges, count: n + c, wallCount: n };
}

export function shellGeometry(s: ShellBuffers): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(s.positions, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(s.uvs, 2));
  g.setAttribute('normal', new THREE.BufferAttribute(s.normals, 3));
  g.setAttribute('aTop', new THREE.BufferAttribute(s.tops, 1));
  g.setAttribute('aSeed', new THREE.BufferAttribute(s.seeds, 1));
  g.setAttribute('aEdge', new THREE.BufferAttribute(s.edges, 4));
  return g;
}

export const STYLE_VERT = /* glsl */ `
attribute float aTop;    // the wall's top above the ground (m); negative = the height is not known
attribute float aSeed;
attribute vec4 aEdge;    // along the wall from its corner, the wall's length, its index (-1 on a roof), the pier
varying vec2 vUv;
varying float vTop;
varying float vSeed;
varying vec4 vEdge;
varying vec3 vNormal;
varying float vH;        // the fragment's height above the ground: up the wall, or the roof's own
void main() {
  vUv = uv; vTop = aTop; vSeed = aSeed; vEdge = aEdge; vNormal = normal;
  vH = normal.z > 0.5 ? abs(aTop) : uv.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// The output is premultiplied (blend ONE, ONE_MINUS_SRC_ALPHA): white or black with a small alpha is relief on
// whatever color the map drew underneath (brick); alpha 1 replaces it (rainbow); color with alpha 0 adds light (neon).
export const STYLE_FRAG = /* glsl */ `
uniform int uStyle;          // 1 brick, 2 rainbow, 3 neon, 4 toon
uniform float uStrength;
uniform vec3 uSun;           // unit, local frame (x east, y north, z up); z <= 0 = night
uniform float uNight;
uniform float uTime;
uniform vec3 uBrick;         // the brick's length, the course, the joint (m)
uniform vec2 uBrickLook;     // relief, jitter
uniform vec4 uRainbow;       // span (m), bands (m), hue at the ground, hue at the top
uniform vec3 uRainbowLook;   // saturation, value, hue shift (turns)
uniform vec3 uUnknown;
uniform vec3 uNeonA;
uniform vec3 uNeonB;
uniform vec4 uNeon;          // spacing (m), width (m), glow, flicker
uniform vec2 uNeonLook;      // wall darkening, lit by day too
uniform vec4 uToon;          // roof lightening, shade darkening, the lit / shaded step, window darkness
uniform vec4 uToonWin;       // meters per floor, meters per bay, windows on (1 / 0), outline width (m)
uniform vec3 uToonLight;     // the fixed light (unit, local frame), not the sun: an illustration keeps its tones all day
uniform float uToonLine;
varying vec2 vUv;
varying float vTop;
varying float vSeed;
varying vec4 vEdge;
varying vec3 vNormal;
varying float vH;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

// hue-saturation-value to RGB
vec3 hsv2rgb(vec3 c) {
  vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
  vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
  return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}

void main() {
  bool roof = vNormal.z > 0.5;
  if (uStyle == 1) {
    if (roof) discard;
    float len = uBrick.x, course = uBrick.y, mortar = uBrick.z;
    float row = floor(vUv.y / course);
    float x = vUv.x + mod(row, 2.0) * 0.5 * len;
    float col = floor(x / len);
    vec2 f = vec2(x - col * len, vUv.y - row * course);
    float edge = min(min(f.x, len - f.x), min(f.y, course - f.y));
    float w = max(fwidth(edge), 1e-4);
    float joint = 1.0 - smoothstep(mortar * 0.5 - w, mortar * 0.5 + w, edge);
    // The bevel: a light line under the brick's top edge, a dark one over its bottom edge.
    float bevel = (1.0 - smoothstep(0.0, course * 0.18, course - f.y)) - (1.0 - smoothstep(0.0, course * 0.18, f.y));
    float lum = uBrickLook.y * 2.0 * (hash(vec2(col, row) + vSeed * 917.0) - 0.5) + uBrickLook.x * 0.4 * bevel;
    lum = mix(lum, -uBrickLook.x, joint);
    // Under a few pixels per course the pattern is noise: it fades to the plain wall.
    float px = course / max(fwidth(vUv.y) + fwidth(vUv.x) * 0.25, 1e-5);
    lum *= smoothstep(1.5, 4.0, px) * uStrength;
    gl_FragColor = lum >= 0.0 ? vec4(vec3(lum), lum) : vec4(0.0, 0.0, 0.0, -lum);
    return;
  }
  vec3 n = normalize(vNormal);
  if (uStyle == 4) {
    // Relief only, premultiplied like the brick: it lightens or darkens the color under it, never tints it.
    if (roof) { float l = uToon.x * uStrength; gl_FragColor = vec4(vec3(l), l); return; }
    float lit = dot(normalize(n.xy + vec2(1e-5)), normalize(uToonLight.xy + vec2(1e-5)));
    float aa = max(fwidth(lit), 1e-3);
    float dark = uToon.y * (1.0 - smoothstep(uToon.z - aa, uToon.z + aa, lit));
    float top = abs(vTop);
    if (uToonWin.z > 0.5 && vTop > 0.0) {
      float fu = fract(vUv.x / uToonWin.y), fv = fract(vUv.y / uToonWin.x);
      float wu = 0.25 - abs(fu - 0.5), wv = min(fv - 0.3, 0.75 - fv);
      float inside = step(0.0, wu) * step(0.0, wv) * step(uToonWin.x * 0.45, vUv.y) * step(vUv.y, top - uToonWin.x * 0.4);
      // Under a few pixels per floor the windows are noise: they fade to the plain wall.
      float px = uToonWin.x / max(fwidth(vUv.y), 1e-5);
      dark = max(dark, uToon.w * inside * smoothstep(3.0, 6.0, px));
    }
    if (uToonWin.w > 0.0) {
      float d = min(abs(top - vUv.y), min(vEdge.x, vEdge.y - vEdge.x));
      float w = max(fwidth(d), 1e-4);
      float line = 1.0 - smoothstep(uToonWin.w * 0.5, uToonWin.w * 0.5 + w, d);
      dark = max(dark, uToonLine * line);
    }
    dark *= uStrength;
    gl_FragColor = vec4(0.0, 0.0, 0.0, dark);
    return;
  }
  if (uStyle == 2) {
    float h = uRainbow.y > 0.0 ? floor(max(vH, 0.0) / uRainbow.y) * uRainbow.y : max(vH, 0.0);
    float t = clamp(h / max(uRainbow.x, 1.0), 0.0, 1.0);
    vec3 col = hsv2rgb(vec3(fract(mix(uRainbow.z, uRainbow.w, t) + uRainbowLook.z), uRainbowLook.x, uRainbowLook.y));
    if (vTop < 0.0) col = uUnknown;
    float shade = uSun.z <= 0.0 ? 0.6 : 0.55 + 0.45 * max(dot(n, uSun), 0.0);
    gl_FragColor = vec4(col * shade * uStrength, uStrength);
    return;
  }
  if (roof) discard;
  float night = uNeonLook.y > 0.5 ? 1.0 : uNight;
  float top = abs(vTop);
  float d = min(abs(top - vUv.y), min(vEdge.x, vEdge.y - vEdge.x));
  if (vTop > 0.0) {
    float fr = fract(vUv.y / uNeon.x);
    float rows = min(fr, 1.0 - fr) * uNeon.x;
    // The floor lines only while a floor is a few pixels tall; the outline stays.
    d = mix(d, min(d, rows), smoothstep(1.5, 4.0, uNeon.x / max(fwidth(vUv.y), 1e-5)));
  }
  float w = max(fwidth(d), 1e-4);
  float core = 1.0 - smoothstep(uNeon.y * 0.5, uNeon.y * 0.5 + w, d);
  float halo = exp(-d / max(uNeon.y * 4.0, 1e-3)) * 0.35 * uNeon.z;
  float blink = 1.0 - step(1.0 - uNeon.w, hash(vec2(vSeed * 31.0, 7.0))) * step(0.6, hash(vec2(vSeed * 53.0, floor(uTime * 6.0))));
  vec3 c = mix(uNeonA, uNeonB, step(0.5, fract(vSeed * 7.0)));
  float e = (core + halo) * night * blink * uStrength;
  gl_FragColor = vec4(c * e, clamp(uNeonLook.x * night * uStrength, 0.0, 1.0));
}`;

const STYLE_INDEX: Record<DrawnStyle, number> = { off: 0, brick: 1, rainbow: 2, neon: 3, toon: 4 };

export function styleUniforms() {
  return {
    uStyle: { value: 0 }, uStrength: { value: 1 }, uSun: { value: new THREE.Vector3(0.3, -0.5, 0.8).normalize() }, uNight: { value: 0 }, uTime: { value: 0 },
    uBrick: { value: new THREE.Vector3(6.4, 1.92, 0.08) }, uBrickLook: { value: new THREE.Vector2(0.35, 0.1) },
    uRainbow: { value: new THREE.Vector4(120, 0, 0.66, 0) }, uRainbowLook: { value: new THREE.Vector3(0.8, 0.95, 0) }, uUnknown: { value: new THREE.Color('#b9b9b9') },
    uNeonA: { value: new THREE.Color('#3df5ff') }, uNeonB: { value: new THREE.Color('#ff3df0') }, uNeon: { value: new THREE.Vector4(3.2, 0.18, 1, 0) }, uNeonLook: { value: new THREE.Vector2(0.55, 0) },
    uToon: { value: new THREE.Vector4(0.22, 0.28, 0.1, 0.3) }, uToonWin: { value: new THREE.Vector4(3.2, 3, 1, 0.25) }, uToonLight: { value: new THREE.Vector3(-0.54, 0.54, 0.64) }, uToonLine: { value: 0.55 },
  };
}
export type StyleUniforms = ReturnType<typeof styleUniforms>;

/** The look's numbers into the uniforms (no rebuild); with reduced motion nothing blinks. */
export function applyStyle(u: StyleUniforms, look: BuildingStyle, drawn: DrawnStyle, reducedMotion: boolean) {
  u.uStyle.value = STYLE_INDEX[drawn];
  u.uStrength.value = Math.min(1, Math.max(0, look.strength));
  const d = brickDims(look.brick.module);
  u.uBrick.value.set(d.length, d.course, d.mortar);
  u.uBrickLook.value.set(look.brick.relief, look.brick.jitter);
  const r = look.rainbow;
  u.uRainbow.value.set(r.span, r.bands, r.hueLow, r.hueHigh);
  u.uRainbowLook.value.set(r.saturation, r.value, u.uRainbowLook.value.z);
  u.uUnknown.value.set(r.unknown || '#b9b9b9');
  const n = look.neon;
  u.uNeonA.value.set(n.colorA); u.uNeonB.value.set(n.colorB);
  u.uNeon.value.set(Math.max(0.5, n.spacing), n.width, n.glow, reducedMotion ? 0 : n.flicker);
  u.uNeonLook.value.set(n.wall, n.always ? 1 : 0);
  const t = look.toon;
  u.uToon.value.set(t.light, t.shade, t.step, t.windowDark);
  u.uToonWin.value.set(Math.max(1, t.floor), Math.max(0.5, t.bay), t.windows ? 1 : 0, Math.max(0, t.outline));
  u.uToonLight.value.set(...toonLight(t.azimuth));
  u.uToonLine.value = t.outlineDark;
}

/** The style's clock: the rainbow's hue shift and the neon's blink, a pure function of `seconds`; still when reduced. */
export function tickStyle(u: StyleUniforms, look: BuildingStyle, seconds: number, reducedMotion: boolean) {
  u.uTime.value = reducedMotion ? 0 : seconds;
  u.uRainbowLook.value.z = reducedMotion ? 0 : (seconds * look.rainbow.speed) % 1;
}

export function styleMaterial(u: StyleUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: STYLE_VERT, fragmentShader: STYLE_FRAG, uniforms: u, transparent: true, depthWrite: false, depthTest: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
}

// The studs: relief only, like the walls (lighter towards the sun, darker away, a lighter top), so a stud keeps the
// color of the roof it stands on.
export const STUD_VERT = /* glsl */ `
varying vec3 vN;
void main() {
  vN = normalize(mat3(instanceMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`;
export const STUD_FRAG = /* glsl */ `
uniform vec3 uSun;
uniform float uRelief;
uniform float uStrength;
varying vec3 vN;
void main() {
  vec3 n = normalize(vN);
  float lum = n.z > 0.5 ? 0.25 : (uSun.z <= 0.0 ? -0.5 : dot(n.xy, normalize(uSun.xy + vec2(1e-4))) * 0.9 - 0.1);
  lum *= uRelief * uStrength;
  gl_FragColor = lum >= 0.0 ? vec4(vec3(lum), lum) : vec4(0.0, 0.0, 0.0, -lum);
}`;

/** One stud: a low cylinder standing on z = 0 (z up), 10 sides. */
export function studGeometry(module: number): THREE.BufferGeometry {
  const d = brickDims(module);
  return new THREE.CylinderGeometry(d.studRadius, d.studRadius, d.studHeight, 10, 1, false).rotateX(Math.PI / 2).translate(0, 0, d.studHeight / 2);
}

/**
 * Where the studs stand (x, y, z per stud, local meters): on the flat roofs of the buildings in the order given
 * (nearest first), whole buildings until `max` is spent. The count is the instanced mesh's.
 */
export function studPlaces(buildings: StyleBuilding[], module: number, max: number): Float32Array {
  if (!(max > 0)) return new Float32Array(0);
  const lists: [number, number][][] = [], counts: number[] = [];
  let total = 0;
  for (const b of buildings) {
    const pts = studPoints(b.ring, b.holes ?? [], module);
    lists.push(pts); counts.push(pts.length); total += pts.length;
    if (total > max) break;
  }
  const keep = studBudget(counts, max);
  const out: number[] = [];
  for (let i = 0; i < keep; i++) for (const [x, y] of lists[i]) out.push(x, y, buildings[i].height + buildings[i].ground);
  return new Float32Array(out);
}

export function studMesh(places: Float32Array, module: number, material: THREE.Material): THREE.InstancedMesh {
  const n = places.length / 3;
  const mesh = new THREE.InstancedMesh(studGeometry(module), material, n);
  const m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) mesh.setMatrixAt(i, m.makeTranslation(places[i * 3], places[i * 3 + 1], places[i * 3 + 2]));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
}
