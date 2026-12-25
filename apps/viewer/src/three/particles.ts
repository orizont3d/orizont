// The minimal particle engine in the map's WebGL context (core/particles.ts has the numbers): one system = one
// THREE.Points draw of up to `max` soft points, their motion in the vertex shader from a seed and the shared clock
// (animSeconds: the export's frame time while exporting; frozen under reduced motion), born at an emitter each,
// the count cut by the quality level (map/quality.ts levelOf through `setLevel`). No texture; one draw per system;
// pooled buffers (allocated once for `max`). After the steam of slop-newyork (MIT) and the rain / smoke layers of
// this app.
import * as THREE from 'three';
import { animSeconds, exporting } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { particleCount, type ParticleSpec } from '../core/particles';

const VERT = /* glsl */ `
attribute float aIndex;
attribute vec3 aOrigin;
uniform float uTime; uniform float uLife; uniform float uSize0; uniform float uSize1; uniform float uRise; uniform vec2 uDrift;
uniform float uSpread; uniform float uKind; uniform float uPixelRatio; uniform float uCount;
varying float vAlpha;
float ph(float i, float salt) { return fract(sin(i * 127.1 + salt * 311.7) * 43758.5453); }
void main() {
  if (aIndex >= uCount) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vAlpha = 0.0; return; }
  float seed = ph(aIndex, 1.0), jx = ph(aIndex, 2.0) - 0.5, jy = ph(aIndex, 3.0) - 0.5, jz = ph(aIndex, 4.0);
  float age = fract(seed + uTime / uLife);
  float s = age * uLife;
  float sway = uKind == 2.0 ? sin(s * 2.1 + seed * 6.28) * 0.6 : 0.0;
  vec3 p = aOrigin + vec3(jx * uSpread + uDrift.x * s + sway, jy * uSpread + uDrift.y * s, max(0.0, jz * uSpread * 0.3 + uRise * s));
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  float size = mix(uSize0, uSize1, age);
  // metres to pixels: the size over the clip's w (the layer camera is a full projection), kept in 1..64 px
  gl_PointSize = clamp(size * 900.0 * uPixelRatio / max(clip.w, 1.0), 1.0, 64.0);
  float hold = (uKind == 2.0 || uKind == 3.0) ? 1.0 : 1.0 - age;
  vAlpha = hold * min(1.0, age * 8.0);
  gl_Position = clip;
}`;
const FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uOpacity;
varying float vAlpha;
void main() {
  float r = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.1, r) * vAlpha * uOpacity;
  if (a < 0.003) discard;
  gl_FragColor = vec4(uColor, a);
}`;
const KIND = { exhaust: 0, dust: 1, leaf: 2, rain: 3 } as const;

export class ParticleSystem {
  readonly points: THREE.Points;
  readonly spec: ParticleSpec;
  private origin: THREE.InstancedBufferAttribute | THREE.BufferAttribute;
  private uniforms: { uTime: { value: number }; uCount: { value: number }; uPixelRatio: { value: number }; [k: string]: { value: unknown } };
  private still = prefersReducedMotion();
  private level = 0;
  /** How many emitters are live (the rest of the points stay parked out of the clip space through uCount). */
  private live = 0;

  constructor(spec: ParticleSpec) {
    this.spec = spec;
    const g = new THREE.BufferGeometry();
    const idx = new Float32Array(spec.max);
    for (let i = 0; i < spec.max; i++) idx[i] = i;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(spec.max * 3), 3)); // unused, three needs one
    g.setAttribute('aIndex', new THREE.BufferAttribute(idx, 1));
    this.origin = new THREE.BufferAttribute(new Float32Array(spec.max * 3), 3);
    this.origin.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aOrigin', this.origin);
    this.uniforms = { uTime: { value: 0 }, uCount: { value: 0 }, uPixelRatio: { value: 1 }, uLife: { value: spec.life }, uSize0: { value: spec.size0 }, uSize1: { value: spec.size1 }, uRise: { value: spec.rise },
      uDrift: { value: new THREE.Vector2(spec.drift[0], spec.drift[1]) }, uSpread: { value: spec.spread }, uKind: { value: KIND[spec.kind] }, uColor: { value: new THREE.Color(spec.color) }, uOpacity: { value: spec.opacity } };
    const mat = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, depthTest: true, blending: spec.kind === 'exhaust' || spec.kind === 'dust' ? THREE.NormalBlending : THREE.NormalBlending });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
  }

  /** The quality level (0 full .. 3 none): the count drawn follows core/particles.ts particleCount. */
  setLevel(level: number) { this.level = level; this.apply(); }

  setEmitters(xyz: ArrayLike<number>, n: number) {
    const a = this.origin.array as Float32Array, max = this.spec.max;
    this.live = Math.min(n, max);
    if (this.live <= 0) { this.apply(); return; }
    for (let i = 0; i < max; i++) { const e = (i % this.live) * 3; a[i * 3] = xyz[e]; a[i * 3 + 1] = xyz[e + 1]; a[i * 3 + 2] = xyz[e + 2]; }
    this.origin.needsUpdate = true;
    this.apply();
  }

  private apply() {
    const n = this.live > 0 ? particleCount(this.spec.max, this.level) : 0;
    this.uniforms.uCount.value = n;
    this.points.visible = n > 0;
  }

  /** Before each draw: the clock (frozen under reduced motion unless exporting) and the pixel ratio. */
  tick(pixelRatio = window.devicePixelRatio || 1) {
    this.uniforms.uTime.value = this.still && !exporting() ? 0 : animSeconds();
    this.uniforms.uPixelRatio.value = pixelRatio;
  }

  dispose() { this.points.geometry.dispose(); (this.points.material as THREE.Material).dispose(); }
}
