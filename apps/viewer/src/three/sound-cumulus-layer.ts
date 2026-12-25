// The sea of sound as a real volumetric cloud. What the noise estimate says is only WHERE the cloud is (its cover,
// from the dB of each 25 m cell), HOW HIGH (the ceiling: 4.5 m per dB above 45, 3.5 times as steep above 70) and its
// COLOUR (the street noise ramp). The cloud's shapes are decorative: a precomputed 3D noise (Perlin-Worley for the
// body, Worley fBm eroding the edges, core/cloud-noise.ts; deterministic) frays the edges and opens holes through
// which the city shows; cells at the peak level rise as cumulus towers. Light: a short march towards the light
// through the cloud (self-shadowing: Beer-Lambert), the powder term that brightens the thin edges, a
// Henyey-Greenstein phase. By day the real sun; at night the lit city from below and a faint moon. The light only
// modulates the ramp's colour. Cost: the march runs at half resolution into a render target (colour and the cloud's
// mean depth); a full-resolution pass draws the same box with the map's depth test (the buildings in front stay in
// front) and upsamples the half resolution with a bilateral filter on depth, so the cloud's edges do not bleed over
// the buildings. The ray starts at a per-pixel offset from an interleaved-gradient pattern (Jimenez 2014, a
// blue-noise-like pattern computed from the pixel alone, no texture): it hides the step bands without any flicker,
// since nothing in it changes between frames. The ray leaves as soon as the transmittance drops under 0.02.
// Deterministic: the noise is fixed; an optional drift (off by default, never with reduced motion) reads the
// animation clock only.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { cloudHeight, keyShift, VOLUME_STOPS, type NoiseGrid, type NoiseVolumeLook, type SoundAnim } from '../core/noise-volume';
import { soundNow } from '../core/sound-clip';
import { animProgress, animShift, FIELD_GLSL, FIELD_SCALE, FIELD_SPEED } from '../core/sound-particles';
import { cloudNoise3D } from '../core/cloud-noise';
import { animSeconds } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { dropped } from '../map/quality';
import { localFrame, setLayerCamera } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { onVolumeRange, volumeRange } from '../map/noise-volume-data';
import { seaRasters } from './sound-sea-layer';

/** The noise's drift (m/s) while the night to day animation runs and the look names none. */
export const ANIM_DRIFT = 4;
/** How far (m) the curl of the fBm moves where the cloud's noise is read, at most about twice this. */
export const WARP_METRES = 22;

const NOISE_SIZE = 40;
let noiseTexture: THREE.Data3DTexture | null = null;
/** The 3D noise, built once (about a quarter of a second) and shared by every map. */
function noise3D(): THREE.Data3DTexture {
  if (noiseTexture) return noiseTexture;
  const t = new THREE.Data3DTexture(cloudNoise3D(NOISE_SIZE), NOISE_SIZE, NOISE_SIZE, NOISE_SIZE);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
  t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  noiseTexture = t;
  return t;
}

const VERT = /* glsl */ `
out vec3 vWorld;
void main() { vWorld = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

// Shared by the march and the composite: the dB field, the ceiling, the ray through the box.
const COMMON = /* glsl */ `
uniform sampler2D uDb; uniform vec3 uBoxMin; uniform vec3 uBoxMax; uniform vec3 uEye;
uniform float uPerDb; uniform float uShift; uniform float uKnee; uniform float uPeakX; uniform float uMin; uniform float uMax;
uniform float uStopDb[6]; uniform vec3 uStopRgb[6];
in vec3 vWorld;
float dbAt(vec2 xy) {
  vec2 uv = (xy - uBoxMin.xy) / (uBoxMax.xy - uBoxMin.xy);
  vec2 rd = texture(uDb, uv).rg;
  return 10.0 * log(pow(10.0, (rd.r + uShift) / 10.0) + pow(10.0, rd.g / 10.0)) / log(10.0);
}
// The ceiling: 4.5 m per dB above 45 up to the knee, uPeakX times as steep above it (the towers).
float ceilingOf(float db) {
  return db <= uKnee ? max(0.0, db - 45.0) * uPerDb : (uKnee - 45.0) * uPerDb + (db - uKnee) * uPerDb * uPeakX;
}
vec3 ramp(float db) {
  vec3 c = uStopRgb[0];
  for (int i = 1; i < 6; i++) c = mix(c, uStopRgb[i], clamp((db - uStopDb[i - 1]) / (uStopDb[i] - uStopDb[i - 1]), 0.0, 1.0));
  return c;
}
// The ray inside the box, from this fragment (the front face, or the eye when inside) to where it leaves.
bool rayBox(out vec3 dir, out float tin, out float tout) {
  dir = normalize(vWorld - uEye);
  vec3 inv = 1.0 / dir;
  vec3 t0 = (uBoxMin - uEye) * inv, t1 = (uBoxMax - uEye) * inv;
  vec3 tmin = min(t0, t1), tmax = max(t0, t1);
  tin = max(max(max(tmin.x, tmin.y), tmin.z), 0.0); tout = min(min(tmax.x, tmax.y), tmax.z);
  return tout > tin;
}`;

const MARCH_FRAG = /* glsl */ `
precision highp sampler3D;
${COMMON}
uniform sampler3D uNoise; uniform float uNoiseScale; uniform vec3 uDrift; uniform float uErosion; uniform float uPeakDb;
uniform float uDensity; uniform float uColumn; uniform float uSteps; uniform float uLightSteps; uniform float uLightStep; uniform vec3 uLight; uniform float uDay;
uniform float uAbsorb; uniform float uPowder; uniform float uG; uniform float uAmbient; uniform float uGain; uniform float uMaxAlpha; uniform float uDiag;
uniform float uTime; uniform float uWarp;
layout(location = 0) out vec4 oColor;
// The noise functions after The Book of Shaders (value noise, fBm, its curl; the same
// field as the particle cloud, core/sound-particles.ts FIELD_GLSL) warp where the cloud's 3D noise is read, so the
// body billows and flows slowly instead of sliding as a block. Evaluated once per ray (where it enters the box): the
// march's cost stays the same.
${FIELD_GLSL}
vec2 gWarp = vec2(0.0);
#ifndef DIRECT
layout(location = 1) out vec4 oDepth;
#endif
// Interleaved gradient noise (Jimenez 2014): a blue-noise-like 0..1 from the pixel alone, the same every frame.
float ign(vec2 px) { return fract(52.9829189 * fract(0.06711056 * px.x + 0.00583715 * px.y)); }
// The density at p (per metre) for a cell at db with ceiling h: the cover from the dB, the body from the 3D noise.
float densityAt(vec3 p, float db, float h) {
  float loud = smoothstep(0.0, 20.0, db - 45.0);
  float cover = max(loud, step(uPeakDb, db));
  vec3 q = (p + uDrift + vec3(gWarp, 0.0)) / uNoiseScale;
  vec4 n = texture(uNoise, q);
  // A ragged ceiling: the column's top moves with the body noise.
  float yy = p.z / (h * (0.78 + 0.44 * n.r));
  if (yy >= 1.0) return 0.0;
  // Rounded at the bottom, fading towards the crest.
  float prof = smoothstep(0.0, 0.1, yy) * (1.0 - smoothstep(0.55, 1.0, yy));
  float shape = clamp((n.r * prof - (1.0 - cover)) / max(cover, 1e-3), 0.0, 1.0);
  if (shape <= 0.0) return 0.0;
  // The erosion: Worley fBm, finer, wispy at the base and billowy above (Schneider 2015).
  vec4 d = texture(uNoise, q * 2.3 + vec3(0.37, 0.11, 0.53));
  float detail = 0.625 * d.g + 0.25 * d.b + 0.125 * d.a;
  detail = mix(detail, 1.0 - detail, clamp(yy * 6.0, 0.0, 1.0));
  float k = detail * uErosion * 0.45;
  float dens = clamp((shape - k) / max(1.0 - k, 1e-3), 0.0, 1.0);
  return uDensity * dens * (0.45 + 0.55 * loud);
}
float densityAnywhere(vec3 p) {
  if (p.z < 0.0 || p.z > uBoxMax.z) return 0.0;
  float db = dbAt(p.xy);
  if (db < uMin || db > uMax) return 0.0;
  float h = ceilingOf(db);
  return h <= 1.0 ? 0.0 : densityAt(p, db, h);
}
// Henyey-Greenstein, scaled so an isotropic phase is 1.
float hg(float c, float g) { float g2 = g * g; return (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * c, 1.5); }
void main() {
  vec3 dir; float tin, tout;
  if (!rayBox(dir, tin, tout)) discard;
  int n = int(uSteps), nl = int(uLightSteps);
  if (uWarp > 0.0) { vec3 at = uEye + dir * tin; gWarp = uWarp * sCurl(at.xy / ${FIELD_SCALE.toFixed(1)}, uTime * ${FIELD_SPEED}); }
  float dt = (tout - tin) / uSteps;
  // The optical depth on the vertical column (core columnFactor), so the foreground's short, steep rays and the
  // horizon's long grazing ones read alike
  float kcol = uColumn > 0.0 ? uColumn * max(abs(dir.z), 0.15) : 1.0;
  float jitter = ign(gl_FragCoord.xy) * dt;
  float T = 1.0; vec3 col = vec3(0.0); float depthSum = 0.0;
  float phase = hg(dot(dir, uLight), uG);
  for (int i = 0; i < 128; i++) {
    if (i >= n || T < 0.02) break;
    float t = tin + jitter + float(i) * dt;
    vec3 p = uEye + dir * t;
    float db = dbAt(p.xy);
    if (db < uMin || db > uMax) continue;
    float h = ceilingOf(db);
    if (h <= 1.0 || p.z > h * 1.22) continue;
    float dens = densityAt(p, db, h);
    if (dens <= 0.0) continue;
    // The light march: how much cloud lies between this point and the light (Beer-Lambert), the powder term
    // brightening the thin edges, the phase favouring the light's direction.
    float od = 0.0;
    for (int j = 1; j <= 6; j++) {
      if (j > nl) break;
      od += densityAnywhere(p + uLight * (float(j) * uLightStep)) * uLightStep;
    }
    float beer = exp(-od * uAbsorb);
    float lit = beer * mix(1.0, 1.0 - exp(-2.0 * od * uAbsorb), uPowder);
    float yy = p.z / h;
    // The ambient: by day the sky from above (brighter up the column); at night the city's glow (brighter down).
    float ambient = uAmbient * mix(0.85 - 0.45 * yy, 0.55 + 0.45 * yy, uDay);
    vec3 c = ramp(db) * (ambient + uGain * lit * (0.55 + 0.45 * phase));
    float a = 1.0 - exp(-dens * dt * kcol);
    col += T * a * c;
    depthSum += T * a * t;
    T *= 1.0 - a;
  }
  float alpha = 1.0 - T;
  if (alpha < 0.004) discard;
#ifdef DIRECT
  oColor = vec4(col / alpha, alpha * uMaxAlpha);
#else
  oColor = vec4(col, alpha);
  oDepth = vec4(depthSum / alpha / uDiag, tin / uDiag, 0.0, 1.0);
#endif
}`;

// The full-resolution pass: the box with the map's depth test, the half-resolution cloud upsampled through a
// bilateral filter on depth (the taps whose cloud depth or box entry differ from this pixel's weigh less).
const COMPOSITE_FRAG = /* glsl */ `
${COMMON}
uniform sampler2D tColor; uniform sampler2D tDepth; uniform vec2 uHalf; uniform vec2 uFull; uniform float uMaxAlpha; uniform float uDiag;
layout(location = 0) out vec4 oColor;
void main() {
  vec3 dir; float tin, tout;
  if (!rayBox(dir, tin, tout)) discard;
  float tinN = tin / uDiag;
  vec2 hp = (gl_FragCoord.xy / uFull) * uHalf - 0.5;
  vec2 f = fract(hp);
  ivec2 b = ivec2(floor(hp)), mx = ivec2(uHalf) - 1;
  float w[4]; w[0] = (1.0 - f.x) * (1.0 - f.y); w[1] = f.x * (1.0 - f.y); w[2] = (1.0 - f.x) * f.y; w[3] = f.x * f.y;
  ivec2 o[4]; o[0] = ivec2(0, 0); o[1] = ivec2(1, 0); o[2] = ivec2(0, 1); o[3] = ivec2(1, 1);
  // The reference depth: the tap this pixel is nearest to.
  int near = 0; float wn = w[0];
  for (int i = 1; i < 4; i++) if (w[i] > wn) { wn = w[i]; near = i; }
  float dref = texelFetch(tDepth, clamp(b + o[near], ivec2(0), mx), 0).x;
  vec4 sum = vec4(0.0); float ws = 0.0;
  for (int i = 0; i < 4; i++) {
    ivec2 at = clamp(b + o[i], ivec2(0), mx);
    vec4 c = texelFetch(tColor, at, 0);
    vec2 d = texelFetch(tDepth, at, 0).xy;
    float k = w[i] * exp(-abs(d.y - tinN) * 40.0) * exp(-abs(d.x - dref) * 12.0);
    sum += c * k; ws += k;
  }
  if (ws <= 1e-5) discard;
  vec4 c = sum / ws;
  if (c.a < 0.004) discard;
  oColor = vec4(c.rgb / c.a, c.a * uMaxAlpha);
}`;

export class SoundCumulusLayer implements CustomLayerInterface {
  readonly id = 'three:noise-volume';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private marchScene = new THREE.Scene();
  private compositeScene = new THREE.Scene();
  private rulerScene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private marchMesh?: THREE.Mesh;
  private directMesh?: THREE.Mesh;
  private compositeMesh?: THREE.Mesh;
  private tex?: THREE.DataTexture;
  private target?: THREE.WebGLRenderTarget;
  private ruler?: THREE.LineSegments;
  private rulerMat = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.4, depthWrite: false });
  private off?: () => void;
  private reduced = prefersReducedMotion();
  private eyeInv = new THREE.Matrix4();
  private eye4 = new THREE.Vector4();
  private supported = true;
  private warned = false;
  private uniforms = {
    uDb: { value: null as THREE.Texture | null }, uBoxMin: { value: new THREE.Vector3() }, uBoxMax: { value: new THREE.Vector3() }, uEye: { value: new THREE.Vector3() },
    uPerDb: { value: 4.5 }, uShift: { value: 0 }, uKnee: { value: 70 }, uPeakX: { value: 3.5 }, uMin: { value: 45 }, uMax: { value: 95 },
    uStopDb: { value: VOLUME_STOPS.map(([d]) => d) }, uStopRgb: { value: VOLUME_STOPS.map(([, c]) => new THREE.Color(c)) },
    uNoise: { value: null as THREE.Data3DTexture | null }, uNoiseScale: { value: 220 }, uDrift: { value: new THREE.Vector3() }, uErosion: { value: 0.7 }, uPeakDb: { value: 72 },
    uDensity: { value: 0.03 }, uColumn: { value: 0 }, uSteps: { value: 64 }, uLightSteps: { value: 5 }, uLightStep: { value: 12 }, uLight: { value: new THREE.Vector3(0, 0, -1) }, uDay: { value: 0 },
    uAbsorb: { value: 1 }, uPowder: { value: 0.6 }, uG: { value: 0.3 }, uAmbient: { value: 0.35 }, uGain: { value: 1.1 }, uMaxAlpha: { value: 0.55 }, uDiag: { value: 1000 },
    uTime: { value: 0 }, uWarp: { value: 0 },
  };
  private compositeUniforms = {
    uDb: this.uniforms.uDb, uBoxMin: this.uniforms.uBoxMin, uBoxMax: this.uniforms.uBoxMax, uEye: this.uniforms.uEye,
    uPerDb: this.uniforms.uPerDb, uShift: this.uniforms.uShift, uKnee: this.uniforms.uKnee, uPeakX: this.uniforms.uPeakX, uMin: this.uniforms.uMin, uMax: this.uniforms.uMax,
    uStopDb: this.uniforms.uStopDb, uStopRgb: this.uniforms.uStopRgb, uMaxAlpha: this.uniforms.uMaxAlpha, uDiag: this.uniforms.uDiag,
    tColor: { value: null as THREE.Texture | null }, tDepth: { value: null as THREE.Texture | null }, uHalf: { value: new THREE.Vector2(1, 1) }, uFull: { value: new THREE.Vector2(1, 1) },
  };
  private marchMat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: MARCH_FRAG, uniforms: this.uniforms, transparent: false, depthWrite: false, depthTest: false, side: THREE.FrontSide });
  private directMat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: MARCH_FRAG, defines: { DIRECT: 1 }, uniforms: this.uniforms, transparent: true, depthWrite: false, side: THREE.FrontSide });
  private compositeMat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: COMPOSITE_FRAG, uniforms: this.compositeUniforms, transparent: true, depthWrite: false, side: THREE.FrontSide });
  private grid: NoiseGrid;
  private centre: [number, number];
  private hourOf: () => number | null;
  private look: NoiseVolumeLook;
  /** The night to day animation and the clip second it started at. */
  private anim: SoundAnim | null = null;
  private animKey = '';
  private animStart = 0;

  constructor(grid: NoiseGrid, centre: [number, number], look: NoiseVolumeLook, _dark: boolean, hourOf: () => number | null) {
    this.grid = grid; this.centre = centre; this.hourOf = hourOf; this.look = look;
    this.setLook(look);
  }

  setLook(look: NoiseVolumeLook, _dark?: boolean) {
    // The night to day animation: it starts when a step first asks for it, on the clip clock.
    const anim = look.anim ?? null, key = anim ? `${anim.from}|${anim.to}|${anim.seconds}` : '';
    if (key !== this.animKey) { this.animKey = key; this.animStart = animSeconds(); }
    this.anim = anim;
    const rebuild = this.look.cloudPerDb !== look.cloudPerDb || this.look.cloudPeakFrom !== look.cloudPeakFrom || this.look.cloudPeakX !== look.cloudPeakX;
    this.look = look;
    const u = this.uniforms;
    u.uPerDb.value = look.cloudPerDb; u.uKnee.value = look.cloudPeakFrom; u.uPeakX.value = look.cloudPeakX; u.uMaxAlpha.value = look.cloudMaxAlpha;
    u.uDensity.value = look.cumulusDensity; u.uColumn.value = look.cumulusColumn ?? 0; u.uSteps.value = look.cumulusSteps; u.uLightSteps.value = look.cumulusLightSteps; u.uLightStep.value = look.cumulusLightStep;
    u.uErosion.value = look.cumulusErosion; u.uNoiseScale.value = look.cumulusNoiseScale; u.uPeakDb.value = look.cumulusPeakDb;
    u.uAmbient.value = look.cumulusAmbient; u.uGain.value = look.cumulusGain; u.uG.value = look.cumulusPhase; u.uAbsorb.value = look.cumulusAbsorb; u.uPowder.value = look.cumulusPowder;
    if (rebuild && this.map) this.build();
    this.map?.triggerRepaint();
  }

  /** The light: the real sun by day; the lit city from below (with a faint moon in the ambient) once it has set. */
  setSun(azimuth: number, altitude: number) {
    const day = Math.min(1, Math.max(0, (altitude + 6) / 12));
    const az = (azimuth * Math.PI) / 180, al = (Math.max(10, altitude) * Math.PI) / 180;
    const sun = new THREE.Vector3(Math.sin(az) * Math.cos(al), Math.cos(az) * Math.cos(al), Math.sin(al));
    this.uniforms.uLight.value.copy(sun.multiplyScalar(day).add(new THREE.Vector3(0, 0, -1).multiplyScalar(1 - day))).normalize();
    this.uniforms.uDay.value = day;
    this.map?.triggerRepaint();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.supported = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
    if (!this.supported) { console.warn('sound cloud: needs WebGL2 (3D textures); nothing drawn'); return; }
    this.renderer = mapRenderer(map, gl);
    this.uniforms.uNoise.value = noise3D();
    this.build();
    const apply = (r: [number, number]) => { this.uniforms.uMin.value = r[0]; this.uniforms.uMax.value = r[1]; map.triggerRepaint(); };
    apply(volumeRange());
    this.off = onVolumeRange(apply);
  }

  onRemove() {
    this.off?.();
    for (const mesh of [this.marchMesh, this.directMesh, this.compositeMesh]) mesh?.geometry.dispose();
    this.ruler?.geometry.dispose(); this.tex?.dispose(); this.target?.dispose();
    this.marchMat.dispose(); this.directMat.dispose(); this.compositeMat.dispose(); this.rulerMat.dispose();
    releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  /** The dB texture over the grid and the box from the grid's corners up to the ceiling of 88 dB. */
  private build() {
    const g = this.grid;
    let cols = 0, rows = 0;
    for (let k = 0; k < g.count; k++) { cols = Math.max(cols, g.i[k] + 1); rows = Math.max(rows, g.j[k] + 1); }
    const { road, other } = seaRasters(g, cols, rows, 39);
    const data = new Uint16Array(cols * rows * 2);
    for (let k = 0; k < cols * rows; k++) { data[2 * k] = THREE.DataUtils.toHalfFloat(road[k]); data[2 * k + 1] = THREE.DataUtils.toHalfFloat(Math.max(-60, other[k])); }
    this.tex?.dispose();
    this.tex = new THREE.DataTexture(data, cols, rows, THREE.RGFormat, THREE.HalfFloatType);
    this.tex.minFilter = THREE.LinearFilter; this.tex.magFilter = THREE.LinearFilter; this.tex.needsUpdate = true;
    this.uniforms.uDb.value = this.tex;
    const toLocal = localFrame({ lng: this.centre[0], lat: this.centre[1] }, this.origin);
    const [x0, y0] = toLocal(g.origin[0], g.origin[1]);
    const [x1, y1] = toLocal(g.origin[0] + (cols * g.cell) / g.kx, g.origin[1] + (rows * g.cell) / g.ky);
    const top = cloudHeight(88, this.look) * 1.3;
    this.uniforms.uBoxMin.value.set(Math.min(x0, x1), Math.min(y0, y1), 0);
    this.uniforms.uBoxMax.value.set(Math.max(x0, x1), Math.max(y0, y1), top);
    this.uniforms.uDiag.value = Math.hypot(x1 - x0, y1 - y0, top);
    const box = new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), top);
    box.translate((x0 + x1) / 2, (y0 + y1) / 2, top / 2);
    const place = (old: THREE.Mesh | undefined, scene: THREE.Scene, mat: THREE.Material, order: number) => {
      if (old) { scene.remove(old); old.geometry.dispose(); }
      const mesh = new THREE.Mesh(box, mat);
      mesh.frustumCulled = false; mesh.renderOrder = order;
      scene.add(mesh);
      return mesh;
    };
    this.marchMesh = place(this.marchMesh, this.marchScene, this.marchMat, 0);
    this.directMesh = place(this.directMesh, this.marchScene, this.directMat, 0);
    this.compositeMesh = place(this.compositeMesh, this.compositeScene, this.compositeMat, 10);
    // The ruler at the place's centre, from the ground: a tick every 10 dB above 45 (the exaggeration in the scene).
    if (this.ruler) { this.rulerScene.remove(this.ruler); this.ruler.geometry.dispose(); }
    const pts: number[] = [0, 0, 0, 0, 0, cloudHeight(90, this.look)];
    for (let db = 50; db <= 90; db += 10) { const z = cloudHeight(db, this.look); pts.push(-20, 0, z, 20, 0, z); }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.ruler = new THREE.LineSegments(rg, this.rulerMat);
    this.ruler.frustumCulled = false;
    this.rulerScene.add(this.ruler);
  }

  /** The half-resolution target (colour and depth), remade when the canvas changes size. */
  private halfTarget(): THREE.WebGLRenderTarget | null {
    const r = this.renderer; if (!r) return null;
    const w = Math.max(1, Math.ceil(r.domElement.width / 2)), h = Math.max(1, Math.ceil(r.domElement.height / 2));
    if (this.target && this.target.width === w && this.target.height === h) return this.target;
    this.target?.dispose();
    const gl = r.getContext() as WebGL2RenderingContext;
    const floats = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    this.target = new THREE.WebGLRenderTarget(w, h, { count: 2, type: floats ? THREE.HalfFloatType : THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false });
    this.compositeUniforms.tColor.value = this.target.textures[0];
    this.compositeUniforms.tDepth.value = this.target.textures[1];
    this.compositeUniforms.uHalf.value.set(w, h);
    return this.target;
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const r = this.renderer;
    if (!r || !this.marchMesh || !this.compositeMesh || !this.directMesh || !this.supported) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    const now = animSeconds();
    if (this.anim) {
      // Night to day: the roads' level from the profile at the first hour to the last over the
      // step's seconds, so the cloud is thinner and lower at night and grows into the day's; the fBm noise drifts.
      // In a clip the progress comes from the clip's clock, from the camera's landing (core/sound-clip.ts cloudK).
      const k = soundNow()?.cloudK;
      this.uniforms.uShift.value = animShift(this.anim, k ?? animProgress(now - this.animStart, this.anim.seconds, this.reduced));
    } else {
      const hour = this.hourOf();
      this.uniforms.uShift.value = hour === null ? 0 : keyShift(hour);
    }
    // The optional drift (off by default, ANIM_DRIFT while the night to day animation runs; never with reduced
    // motion): the noise slides with the wind.
    const drift = this.reduced ? 0 : this.look.cumulusDrift || (this.anim ? ANIM_DRIFT : 0);
    if (drift > 0) { const t = now; this.uniforms.uDrift.value.set(0.8 * drift * t, 0.6 * drift * t, 0.15 * drift * t); }
    else this.uniforms.uDrift.value.set(0, 0, 0);
    // The Book of Shaders warp: on while the cloud moves (never with reduced motion).
    this.uniforms.uWarp.value = drift > 0 ? WARP_METRES : 0;
    this.uniforms.uTime.value = now;
    // Slow devices (the quality governor): fewer steps on the ray and towards the light.
    const low = dropped(this.map, 2);
    this.uniforms.uSteps.value = low ? Math.max(24, Math.round(this.look.cumulusSteps * 0.6)) : this.look.cumulusSteps;
    this.uniforms.uLightSteps.value = low ? Math.min(3, this.look.cumulusLightSteps) : this.look.cumulusLightSteps;
    setLayerCamera(this.camera, args, this.origin);
    this.eyeInv.copy(this.camera.projectionMatrix).invert();
    this.eye4.set(0, 0, 1, 0).applyMatrix4(this.eyeInv);
    if (Math.abs(this.eye4.w) > 1e-12) this.uniforms.uEye.value.set(this.eye4.x / this.eye4.w, this.eye4.y / this.eye4.w, this.eye4.z / this.eye4.w);
    // The eye inside the box: the inside faces carry the ray (it starts at the eye) and the depth test is off for them.
    const e = this.uniforms.uEye.value, lo = this.uniforms.uBoxMin.value, hi = this.uniforms.uBoxMax.value;
    const inside = e.x > lo.x && e.x < hi.x && e.y > lo.y && e.y < hi.y && e.z > lo.z && e.z < hi.z;
    const side = inside ? THREE.BackSide : THREE.FrontSide;
    for (const mat of [this.marchMat, this.directMat, this.compositeMat]) if (mat.side !== side) { mat.side = side; mat.needsUpdate = true; }
    if (this.compositeMat.depthTest !== !inside) { this.compositeMat.depthTest = !inside; this.compositeMat.needsUpdate = true; }
    if (this.directMat.depthTest !== !inside) { this.directMat.depthTest = !inside; this.directMat.needsUpdate = true; }
    const half = this.look.cumulusHalfRes ? this.halfTarget() : null;
    const pr = r.getPixelRatio();
    try {
      if (half) {
        // 1. The march at half resolution, into the colour and depth targets.
        this.marchMesh.visible = true; this.directMesh.visible = false;
        r.resetState();
        r.setRenderTarget(half);
        r.setClearColor(0x000000, 0);
        r.clear(true, false, false);
        r.render(this.marchScene, this.camera);
        // 2. Back onto the map's buffer (the viewport read from the canvas at this frame, as the bloom does): the
        // composite with the map's depth test.
        r.resetState();
        r.setViewport(0, 0, r.domElement.width / pr, r.domElement.height / pr);
        r.setRenderTarget(null);
        this.compositeUniforms.uFull.value.set(r.domElement.width, r.domElement.height);
        r.render(this.compositeScene, this.camera);
      } else {
        this.marchMesh.visible = false; this.directMesh.visible = true;
        r.resetState();
        r.render(this.marchScene, this.camera);
      }
    } catch (err) {
      if (!this.warned) { this.warned = true; console.warn('sound cloud: render failed', err); }
      r.setRenderTarget(null);
    }
    r.resetState();
    r.render(this.rulerScene, this.camera);
    if (drift > 0 || (this.anim && !this.reduced)) this.map?.triggerRepaint();
  }
}
