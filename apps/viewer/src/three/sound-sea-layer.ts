// The sea of sound as one continuous surface: over the ground, a smooth
// translucent sheet whose height at every point is the noise there (the 25 m grid, slightly smoothed so it reads as
// waves, not steps), 1 dB = N m, nothing to do with the buildings; coloured as the street noise layer (green 45 -> magenta 80 dB), brighter where seen
// edge-on (fresnel), thin contour lines every 5 dB (the isophones) so it reads as a relief of sound. The four key
// states of the day move it in the shader; a very slow swell runs on it unless motion is reduced. Drawn after the
// buildings without writing depth: the blocks show through it and stand out of it where they are taller.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { columnHeight, keyShift, VOLUME_STOPS, type NoiseGrid, type NoiseVolumeLook } from '../core/noise-volume';
import { animSeconds } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { onVolumeRange, volumeRange } from '../map/noise-volume-data';

const VERT = /* glsl */ `
attribute float aRoad; attribute float aOther;
uniform float uBase; uniform float uPerDb; uniform float uShift; uniform float uTime; uniform float uSwell;
varying float vDb; varying vec3 vWorld;
void main() {
  float db = 10.0 * log(pow(10.0, (aRoad + uShift) / 10.0) + pow(10.0, aOther / 10.0)) / log(10.0);
  float h = max(0.0, db - uBase) * uPerDb;
  vec3 p = position;
  p.z = h + (h > 0.0 ? uSwell * sin(0.011 * p.x + 0.013 * p.y + uTime * 0.5) : 0.0);
  vDb = db; vWorld = p;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const FRAG = /* glsl */ `
uniform float uOpacity; uniform float uBase; uniform float uMin; uniform float uMax; uniform vec3 uEye;
uniform float uStopDb[6]; uniform vec3 uStopRgb[6];
varying float vDb; varying vec3 vWorld;
void main() {
  float shown = smoothstep(uBase, uBase + 3.0, vDb) * step(uMin, vDb) * step(vDb, uMax);
  if (shown <= 0.001) discard;
  vec3 c = uStopRgb[0];
  for (int i = 1; i < 6; i++) c = mix(c, uStopRgb[i], clamp((vDb - uStopDb[i - 1]) / (uStopDb[i] - uStopDb[i - 1]), 0.0, 1.0));
  vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  float fres = 1.0 - abs(dot(n, normalize(uEye - vWorld)));
  // Isophones every 5 dB: a thin line, the same width on screen at any distance.
  float k = vDb / 5.0, f = fract(k), w = fwidth(k) * 1.2;
  float iso = 1.0 - smoothstep(0.0, w, min(f, 1.0 - f));
  float dense = clamp((vDb - uBase) / 26.0, 0.2, 1.0);
  float a = uOpacity * shown * (dense * (0.55 + 0.6 * fres * fres) + 0.55 * iso);
  gl_FragColor = vec4(c * (1.0 + 0.5 * iso + 0.3 * fres), clamp(a, 0.0, 0.9));
}`;

/** The sparse grid as two full rasters (missing cells quiet), each blurred by a small gaussian (sigma ~1 cell). */
export function seaRasters(g: NoiseGrid, cols: number, rows: number, quiet: number): { road: Float32Array; other: Float32Array } {
  const road = new Float32Array(cols * rows).fill(quiet), other = new Float32Array(cols * rows).fill(-99);
  for (let k = 0; k < g.count; k++) { const at = g.j[k] * cols + g.i[k]; road[at] = g.road[k]; other[at] = g.other[k]; }
  const blur = (a: Float32Array) => {
    const w = [0.25, 0.5, 0.25], t = new Float32Array(a.length);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { let s = 0, ws = 0; for (let d = -1; d <= 1; d++) { const xx = x + d; if (xx < 0 || xx >= cols) continue; s += a[y * cols + xx] * w[d + 1]; ws += w[d + 1]; } t[y * cols + x] = s / ws; }
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { let s = 0, ws = 0; for (let d = -1; d <= 1; d++) { const yy = y + d; if (yy < 0 || yy >= rows) continue; s += t[yy * cols + x] * w[d + 1]; ws += w[d + 1]; } a[y * cols + x] = s / ws; }
  };
  blur(road); blur(other);
  return { road, other };
}

export class SoundSeaLayer implements CustomLayerInterface {
  /** Its own id when it is the separate surface layer (suprafata-sunet), beside the fog. */
  readonly id: string;
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private mesh?: THREE.Mesh;
  private ruler?: THREE.LineSegments;
  private off?: () => void;
  private reduced = prefersReducedMotion();
  private eyeInv = new THREE.Matrix4();
  private eye4 = new THREE.Vector4();
  private uniforms = {
    uBase: { value: 48 }, uPerDb: { value: 3 }, uShift: { value: 0 }, uTime: { value: 0 }, uSwell: { value: 0 }, uOpacity: { value: 0.32 }, uMin: { value: 50 }, uMax: { value: 95 },
    uEye: { value: new THREE.Vector3() },
    uStopDb: { value: VOLUME_STOPS.map(([d]) => d) }, uStopRgb: { value: VOLUME_STOPS.map(([, c]) => new THREE.Color(c)) },
  };
  private mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  private rulerMat = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.4, depthWrite: false });
  private grid: NoiseGrid & { cols?: number; rows?: number };
  private centre: [number, number];
  private hourOf: () => number | null;
  private look: NoiseVolumeLook;

  constructor(grid: NoiseGrid, centre: [number, number], look: NoiseVolumeLook, dark: boolean, hourOf: () => number | null, id = 'three:noise-volume') {
    this.id = id;
    this.grid = grid; this.centre = centre; this.hourOf = hourOf; this.look = look;
    this.setLook(look, dark);
  }

  setLook(look: NoiseVolumeLook, dark: boolean) {
    const rebuild = this.look.base !== look.base || this.look.metresPerDb !== look.metresPerDb;
    this.look = look;
    this.uniforms.uBase.value = look.base; this.uniforms.uPerDb.value = look.metresPerDb; this.uniforms.uOpacity.value = look.opacity;
    this.uniforms.uSwell.value = this.reduced ? 0 : 1.5;
    this.mat.blending = dark ? THREE.AdditiveBlending : THREE.NormalBlending;
    this.mat.needsUpdate = true;
    if (rebuild && this.map) this.buildRuler();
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

  onRemove() { this.off?.(); this.mesh?.geometry.dispose(); this.ruler?.geometry.dispose(); this.mat.dispose(); this.rulerMat.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  /** A grid mesh, one vertex per 25 m cell, in metres around the place's centre (built once). */
  private build() {
    const g = this.grid;
    let cols = 0, rows = 0;
    for (let k = 0; k < g.count; k++) { cols = Math.max(cols, g.i[k] + 1); rows = Math.max(rows, g.j[k] + 1); }
    const { road, other } = seaRasters(g, cols, rows, this.look.base - 6);
    const toLocal = localFrame({ lng: this.centre[0], lat: this.centre[1] }, this.origin);
    const pos = new Float32Array(cols * rows * 3);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const [lx, ly] = toLocal(g.origin[0] + ((x + 0.5) * g.cell) / g.kx, g.origin[1] + ((y + 0.5) * g.cell) / g.ky);
      const at = (y * cols + x) * 3; pos[at] = lx; pos[at + 1] = ly;
    }
    const idx = new Uint32Array((cols - 1) * (rows - 1) * 6);
    let n = 0;
    for (let y = 0; y < rows - 1; y++) for (let x = 0; x < cols - 1; x++) {
      const a = y * cols + x, b = a + 1, c = a + cols, d = c + 1;
      idx[n++] = a; idx[n++] = b; idx[n++] = d; idx[n++] = a; idx[n++] = d; idx[n++] = c;
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('aRoad', new THREE.BufferAttribute(road, 1));
    geom.setAttribute('aOther', new THREE.BufferAttribute(other, 1));
    geom.setIndex(new THREE.BufferAttribute(idx, 1));
    this.mesh = new THREE.Mesh(geom, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    this.scene.add(this.mesh);
    this.buildRuler();
  }

  /** The ruler on the ground at the place's centre: up to 90 dB, a tick every 10 dB. */
  private buildRuler() {
    if (this.ruler) { this.scene.remove(this.ruler); this.ruler.geometry.dispose(); }
    const top = columnHeight(90, this.look), pts: number[] = [0, 0, 0, 0, 0, top];
    for (let db = Math.ceil(this.look.base / 10) * 10; db <= 90; db += 10) { const z = columnHeight(db, this.look); pts.push(-15, 0, z, 15, 0, z); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.ruler = new THREE.LineSegments(geo, this.rulerMat);
    this.ruler.frustumCulled = false;
    this.scene.add(this.ruler);
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.mesh) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    const hour = this.hourOf();
    this.uniforms.uShift.value = hour === null ? 0 : keyShift(hour);
    if (!this.reduced) this.uniforms.uTime.value = animSeconds();
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
    this.eyeInv.copy(this.camera.projectionMatrix).invert();
    this.eye4.set(0, 0, 1, 0).applyMatrix4(this.eyeInv);
    if (Math.abs(this.eye4.w) > 1e-12) this.uniforms.uEye.value.set(this.eye4.x / this.eye4.w, this.eye4.y / this.eye4.w, this.eye4.z / this.eye4.w);
    if (!this.reduced) this.map?.triggerRepaint();
  }
}
