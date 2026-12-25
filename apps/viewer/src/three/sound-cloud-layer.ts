// The sea of sound as a volumetric cloud: a ray marched through a box over the city, the density at each point read
// from the noise grid (a 2D texture of the roads' and rail's dB, the hour moving the roads) and from the height: the
// cloud rises to (dB - 45) x 10 m, thick and nearly opaque over the loud streets, thin and gone over the quiet ones;
// slow 3D noise frays its edges into wisps. Light from above (Beer-Lambert along the column): bright crests, darker
// bases, the dense parts shading themselves. The box is drawn with depth testing, so the buildings in front stay in
// front. Deterministic: noise from the position and the animation clock only; reduced motion freezes it.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { cloudHeight, keyShift, VOLUME_STOPS, type NoiseGrid, type NoiseVolumeLook } from '../core/noise-volume';
import { animSeconds } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { drawLayer, localFrame, setLayerCamera } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { onVolumeRange, volumeRange } from '../map/noise-volume-data';
import { seaRasters } from './sound-sea-layer';

const VERT = /* glsl */ `
varying vec3 vWorld;
void main() { vWorld = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uDb; uniform vec3 uBoxMin; uniform vec3 uBoxMax; uniform vec3 uEye;
uniform float uBase; uniform float uPerDb; uniform float uShift; uniform float uTime; uniform float uDensity; uniform float uSteps; uniform float uKnee; uniform float uPeakX;
uniform float uMin; uniform float uMax; uniform float uMaxAlpha; uniform float uStopDb[6]; uniform vec3 uStopRgb[6];
varying vec3 vWorld;
float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { return 0.55 * vnoise(p) + 0.3 * vnoise(p * 2.1) + 0.15 * vnoise(p * 4.3); }
vec3 ramp(float db) {
  vec3 c = uStopRgb[0];
  for (int i = 1; i < 6; i++) c = mix(c, uStopRgb[i], clamp((db - uStopDb[i - 1]) / (uStopDb[i] - uStopDb[i - 1]), 0.0, 1.0));
  return c;
}
float dbAt(vec2 xy) {
  vec2 uv = (xy - uBoxMin.xy) / (uBoxMax.xy - uBoxMin.xy);
  vec2 rd = texture2D(uDb, uv).rg;
  return 10.0 * log(pow(10.0, (rd.r + uShift) / 10.0) + pow(10.0, rd.g / 10.0)) / log(10.0);
}
void main() {
  vec3 dir = normalize(vWorld - uEye);
  // The ray inside the box: from the box's front face (this fragment, or the eye if inside) to where it leaves.
  vec3 inv = 1.0 / dir;
  vec3 t0 = (uBoxMin - uEye) * inv, t1 = (uBoxMax - uEye) * inv;
  vec3 tmin = min(t0, t1), tmax = max(t0, t1);
  float tin = max(max(max(tmin.x, tmin.y), tmin.z), 0.0), tout = min(min(tmax.x, tmax.y), tmax.z);
  if (tout <= tin) discard;
  int n = int(uSteps);
  float dt = (tout - tin) / uSteps;
  float jitter = h3(vWorld * 0.37 + uTime * 0.0) * dt;
  float T = 1.0; vec3 col = vec3(0.0); float prevDens = 0.0;
  for (int i = 0; i < 96; i++) {
    if (i >= n || T < 0.02) break;
    vec3 p = uEye + dir * (tin + jitter + float(i) * dt);
    float db = dbAt(p.xy);
    if (db < uMin || db > uMax) continue;
    // Nonlinear above the knee: the loudest crossings rise as towers.
    float h = db <= uKnee ? max(0.0, db - uBase) * uPerDb : (uKnee - uBase) * uPerDb + (db - uKnee) * uPerDb * uPeakX;
    if (h <= 1.0) { prevDens = 0.0; continue; }
    float wisp = fbm(p * vec3(0.012, 0.012, 0.02) + vec3(0.0, 0.0, -uTime * 0.03));
    float top = h * (0.75 + 0.5 * wisp);
    float y = p.z / top;
    if (y >= 1.0) { prevDens = 0.0; continue; }
    // Densest at the roofs (about 10-40 m), thinning to the ground and frayed towards the crest; nearly nothing at
    // 50 dB, full from about 65 dB: the quiet stays clear, the loud fills.
    float loud = smoothstep(0.0, 20.0, db - uBase);
    float shape = smoothstep(0.0, 10.0, p.z) * (1.0 - smoothstep(max(40.0, 0.35 * top), top, p.z));
    float dens = uDensity * loud * loud * shape * (0.45 + 0.9 * wisp);
    if (dens <= 0.0) { prevDens = 0.0; continue; }
    // Light from above through what lies over this point in the column (a cheap self-shadow): a dark base, bright crests.
    float above = dens * max(0.0, top - p.z) * 0.6;
    float light = 0.2 + 0.75 * exp(-above) + 0.75 * y;
    float a = 1.0 - exp(-dens * dt);
    // Where the ray enters the cloud (its iso-density surface): a bright rim, so the volume's skin reads in height.
    float rim = (prevDens < uDensity * 0.15 && dens >= uDensity * 0.15) ? 0.6 : 0.0;
    col += T * (a * ramp(db) * light + rim * 0.35 * ramp(db) * (0.5 + y));
    T *= 1.0 - a;
    prevDens = dens;
  }
  float alpha = 1.0 - T;
  if (alpha < 0.01) discard;
  // Translucent everywhere: the densest core is a deeper tint, never a wall.
  gl_FragColor = vec4(col / max(alpha, 1e-4), alpha * uMaxAlpha);
}`;

export class SoundCloudLayer implements CustomLayerInterface {
  readonly id = 'three:noise-volume';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private mesh?: THREE.Mesh;
  private tex?: THREE.DataTexture;
  private ruler?: THREE.LineSegments;
  private rulerMat = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.4, depthWrite: false });
  private off?: () => void;
  private reduced = prefersReducedMotion();
  private eyeInv = new THREE.Matrix4();
  private eye4 = new THREE.Vector4();
  private uniforms = {
    uDb: { value: null as THREE.Texture | null }, uBoxMin: { value: new THREE.Vector3() }, uBoxMax: { value: new THREE.Vector3() }, uEye: { value: new THREE.Vector3() },
    uBase: { value: 45 }, uPerDb: { value: 10 }, uShift: { value: 0 }, uTime: { value: 0 }, uDensity: { value: 0.02 }, uSteps: { value: 80 }, uKnee: { value: 70 }, uPeakX: { value: 3.5 },
    uMin: { value: 45 }, uMax: { value: 95 }, uMaxAlpha: { value: 0.55 },
    uStopDb: { value: VOLUME_STOPS.map(([d]) => d) }, uStopRgb: { value: VOLUME_STOPS.map(([, c]) => new THREE.Color(c)) },
  };
  private mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false, side: THREE.FrontSide });
  private grid: NoiseGrid;
  private centre: [number, number];
  private hourOf: () => number | null;
  private look: NoiseVolumeLook;

  constructor(grid: NoiseGrid, centre: [number, number], look: NoiseVolumeLook, _dark: boolean, hourOf: () => number | null) {
    this.grid = grid; this.centre = centre; this.hourOf = hourOf; this.look = look;
    this.setLook(look);
  }

  setLook(look: NoiseVolumeLook, _dark?: boolean) {
    const rebuild = this.look.cloudPerDb !== look.cloudPerDb || this.look.cloudPeakFrom !== look.cloudPeakFrom || this.look.cloudPeakX !== look.cloudPeakX;
    this.look = look;
    this.uniforms.uBase.value = 45; this.uniforms.uPerDb.value = look.cloudPerDb; this.uniforms.uDensity.value = look.cloudDensity; this.uniforms.uSteps.value = look.cloudSteps; this.uniforms.uMaxAlpha.value = look.cloudMaxAlpha; this.uniforms.uKnee.value = look.cloudPeakFrom; this.uniforms.uPeakX.value = look.cloudPeakX;
    this.mat.blending = THREE.NormalBlending;
    if (rebuild && this.map) this.build();
    this.map?.triggerRepaint();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    this.build();
    const apply = (r: [number, number]) => { this.uniforms.uMin.value = r[0]; this.uniforms.uMax.value = r[1]; map.triggerRepaint(); };
    apply(volumeRange());
    this.off = onVolumeRange(apply);
  }

  onRemove() { this.off?.(); this.mesh?.geometry.dispose(); this.ruler?.geometry.dispose(); this.tex?.dispose(); this.mat.dispose(); this.rulerMat.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  /** The dB texture over the grid (half floats, filtered) and the box from the grid's corners up to 90 dB. */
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
    // A tight box: at a steep pitch the ray crosses it over a long way, and its steps must stay finer than the 25-50 m
    // tubes of the loud streets (a tall box with 48 steps of ~45 m skipped them and the cloud vanished at zoom ~13).
    const top = cloudHeight(88, this.look) * 1.3;
    this.uniforms.uBoxMin.value.set(Math.min(x0, x1), Math.min(y0, y1), 0);
    this.uniforms.uBoxMax.value.set(Math.max(x0, x1), Math.max(y0, y1), top);
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); }
    const box = new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), top);
    box.translate((x0 + x1) / 2, (y0 + y1) / 2, top / 2);
    this.mesh = new THREE.Mesh(box, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    this.scene.add(this.mesh);
    // The ruler at the place's centre, from the ground: a tick every 10 dB above 45 (the exaggeration in the scene).
    if (this.ruler) { this.scene.remove(this.ruler); this.ruler.geometry.dispose(); }
    const pts: number[] = [0, 0, 0, 0, 0, cloudHeight(90, this.look)];
    for (let db = 50; db <= 90; db += 10) { const z = cloudHeight(db, this.look); pts.push(-20, 0, z, 20, 0, z); }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.ruler = new THREE.LineSegments(rg, this.rulerMat);
    this.ruler.frustumCulled = false;
    this.scene.add(this.ruler);
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.mesh) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    const hour = this.hourOf();
    this.uniforms.uShift.value = hour === null ? 0 : keyShift(hour);
    if (!this.reduced) this.uniforms.uTime.value = animSeconds();
    setLayerCamera(this.camera, args, this.origin);
    this.eyeInv.copy(this.camera.projectionMatrix).invert();
    this.eye4.set(0, 0, 1, 0).applyMatrix4(this.eyeInv);
    if (Math.abs(this.eye4.w) > 1e-12) this.uniforms.uEye.value.set(this.eye4.x / this.eye4.w, this.eye4.y / this.eye4.w, this.eye4.z / this.eye4.w);
    // The eye inside the box (a low, steep camera close in): its front faces are behind the eye, so the inside faces
    // carry the ray (it starts at the eye, tin = 0) and the depth test is off for them.
    const e = this.uniforms.uEye.value, lo = this.uniforms.uBoxMin.value, hi = this.uniforms.uBoxMax.value;
    const inside = e.x > lo.x && e.x < hi.x && e.y > lo.y && e.y < hi.y && e.z > lo.z && e.z < hi.z;
    const side = inside ? THREE.BackSide : THREE.FrontSide;
    if (this.mat.side !== side) { this.mat.side = side; this.mat.depthTest = !inside; this.mat.needsUpdate = true; }
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
    if (!this.reduced) this.map?.triggerRepaint();
  }
}
