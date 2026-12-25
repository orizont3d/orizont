// The sound waves in the map's WebGL context: a translucent vertical wave along each street of the noise layer
// (core/noise-waves.ts), its height from the estimated dB, its colour from blue to red-magenta, with a hologram's
// look: brighter where seen edge-on (fresnel), a bright crest, thin horizontal lines rising slowly. The hour moves the
// roads' waves in the shader (no rebuild); reduced motion keeps the lines still.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { buildWaves, hourShift, WAVE_STOPS, TRAFFIC_CLASSES, type NoiseWavesLook, type WaveLine } from '../core/noise-waves';
import { finestFeatures, linesOf } from '../core/tiles';
import { animSeconds } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { drawLayer, localFrame, setLayerCamera } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

const VERT = /* glsl */ `
attribute float aTop; attribute float aAlong; attribute vec2 aNormal; attribute float aDb; attribute float aTraffic;
uniform float uBase; uniform float uPerDb; uniform float uShift;
varying float vTop; varying float vDb; varying vec3 vWorld; varying vec2 vNormal; varying float vH;
void main() {
  float db = aTraffic > 0.5 ? max(uBase, min(aDb, aDb + uShift)) : aDb;
  float h = max(0.0, db - uBase) * uPerDb;
  vec3 p = position; p.z += aTop * h;
  vTop = aTop; vDb = db; vWorld = p; vNormal = aNormal; vH = h;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const FRAG = /* glsl */ `
uniform vec3 uEye; uniform float uTime; uniform float uOpacity; uniform float uScan;
uniform float uStopDb[6]; uniform vec3 uStopRgb[6];
varying float vTop; varying float vDb; varying vec3 vWorld; varying vec2 vNormal; varying float vH;
vec3 ramp(float db) {
  vec3 c = uStopRgb[0];
  for (int i = 1; i < 6; i++) c = mix(c, uStopRgb[i], clamp((db - uStopDb[i - 1]) / (uStopDb[i] - uStopDb[i - 1]), 0.0, 1.0));
  return c;
}
void main() {
  if (vH <= 0.0) discard;
  vec3 v = normalize(uEye - vWorld);
  float fres = 1.0 - abs(dot(vec3(vNormal, 0.0), v));
  float crest = smoothstep(0.9, 1.0, vTop);
  // Thin lines every 3 m of height, rising with the clock.
  float s = fract(vWorld.z / 3.0 - uTime * uScan);
  float scan = smoothstep(0.88, 0.94, s) * (1.0 - smoothstep(0.94, 1.0, s));
  float a = uOpacity * (0.14 + 0.45 * fres * fres + 0.75 * crest + 0.45 * scan) * (0.55 + 0.45 * vTop);
  gl_FragColor = vec4(ramp(vDb) * (1.0 + 0.6 * crest), clamp(a, 0.0, 0.95));
}`;

export class NoiseWavesLayer implements CustomLayerInterface {
  readonly id = 'three:noise-waves';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private mesh?: THREE.Mesh;
  private reduced = prefersReducedMotion();
  private eyeInv = new THREE.Matrix4();
  private eye4 = new THREE.Vector4();
  private uniforms = {
    uBase: { value: 40 }, uPerDb: { value: 2.5 }, uShift: { value: 0 }, uOpacity: { value: 0.55 }, uScan: { value: 0.12 }, uTime: { value: 0 },
    uEye: { value: new THREE.Vector3() },
    uStopDb: { value: WAVE_STOPS.map(([d]) => d) },
    uStopRgb: { value: WAVE_STOPS.map(([, c]) => new THREE.Color(c)) },
  };
  private mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  private source: string;
  private hourOf: () => number | null;
  private look: NoiseWavesLook;

  constructor(source: string, look: NoiseWavesLook, dark: boolean, hourOf: () => number | null) {
    this.source = source; this.hourOf = hourOf; this.look = look;
    this.setLook(look, dark);
  }

  setLook(look: NoiseWavesLook, dark: boolean) {
    this.look = look;
    this.uniforms.uBase.value = look.base; this.uniforms.uPerDb.value = look.metresPerDb; this.uniforms.uOpacity.value = look.opacity; this.uniforms.uScan.value = look.scanSpeed;
    // Light added to a dark map, laid over a light one.
    this.mat.blending = dark ? THREE.AdditiveBlending : THREE.NormalBlending;
    this.mat.needsUpdate = true;
    this.map?.triggerRepaint();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    map.on('idle', this.build);
    this.build();
  }

  onRemove() { this.map?.off('idle', this.build); this.mesh?.geometry.dispose(); this.mat.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  private lastKey = '';
  private build = () => {
    const m = this.map;
    if (!m || !m.getSource(this.source)) return;
    const c = m.getCenter(), key = `${c.lng.toFixed(4)},${c.lat.toFixed(4)},${m.getZoom().toFixed(2)}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    const toLocal = localFrame(c, this.origin);
    const lines: WaveLine[] = [];
    for (const f of finestFeatures(m, this.source, 'noise')) {
      const db = Number(f.properties?.db), cls = String(f.properties?.cls ?? '');
      if (!Number.isFinite(db)) continue;
      for (const line of linesOf(f.geometry)) lines.push({ coords: line.map(([x, y]) => toLocal(x, y)), db, traffic: TRAFFIC_CLASSES.includes(cls) });
    }
    const w = buildWaves(lines);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(w.positions, 3));
    g.setAttribute('aTop', new THREE.BufferAttribute(w.top, 1));
    g.setAttribute('aAlong', new THREE.BufferAttribute(w.along, 1));
    g.setAttribute('aNormal', new THREE.BufferAttribute(w.normals, 2));
    g.setAttribute('aDb', new THREE.BufferAttribute(w.db, 1));
    g.setAttribute('aTraffic', new THREE.BufferAttribute(w.traffic, 1));
    if (this.mesh) { this.mesh.geometry.dispose(); this.mesh.geometry = g; }
    else { this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.scene.add(this.mesh); }
    m.triggerRepaint();
  };

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.mesh) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    const hour = this.hourOf();
    this.uniforms.uShift.value = this.look.night && hour !== null ? hourShift(hour) : 0;
    // The animation clock: live it runs, in an export it is the frame's time (one clip, one result).
    if (!this.reduced) this.uniforms.uTime.value = animSeconds();
    setLayerCamera(this.camera, args, this.origin);
    this.eyeInv.copy(this.camera.projectionMatrix).invert();
    this.eye4.set(0, 0, 1, 0).applyMatrix4(this.eyeInv);
    if (Math.abs(this.eye4.w) > 1e-12) this.uniforms.uEye.value.set(this.eye4.x / this.eye4.w, this.eye4.y / this.eye4.w, this.eye4.z / this.eye4.w);
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
    if (!this.reduced) this.map?.triggerRepaint();
  }
}
