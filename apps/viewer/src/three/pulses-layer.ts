// Pulses on the real departures in the map's WebGL context: one quad per station (instanced); each frame the
// seconds since its last departure (one float per station) drive a ring in the fragment shader: born bright,
// spreading, fading; a faint dot keeps the station's place between trains.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds, exporting } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { sinceLast, undelta, type Departures, type PulsesLook } from '../core/pulses';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

const VERT = /* glsl */ `
attribute float aAge;
varying vec2 vUv;
varying float vAge;
void main() { vUv = position.xy; vAge = aAge; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`;
const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uLife;
varying vec2 vUv;
varying float vAge;
void main() {
  float d = length(vUv);               // 0 at the station, 1 at the pulse's reach
  float k = clamp(vAge / uLife, 0.0, 1.0);
  float r = sqrt(k);                   // fast out, slowing
  float ring = smoothstep(0.08, 0.0, abs(d - r)) * (1.0 - k) * (1.0 - k);
  float flash = smoothstep(0.25, 0.0, d) * smoothstep(0.25, 0.0, k);
  float dot = smoothstep(0.06, 0.03, d) * 0.6;
  float a = max(max(ring, flash), dot);
  if (a < 0.01) discard;
  gl_FragColor = vec4(uColor * a, a);
}`;

export class PulsesLayer implements CustomLayerInterface {
  readonly id = 'three:pulses';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private mesh?: THREE.InstancedMesh;
  private ages?: THREE.InstancedBufferAttribute;
  private times: number[][];
  private uniforms = { uColor: { value: new THREE.Color('#ffd166') }, uLife: { value: 50 } };
  private material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  private data: Departures;
  private look: PulsesLook;
  private clock = 0;
  private anchor = animSeconds();

  constructor(data: Departures, look: PulsesLook, color: string) {
    this.data = data; this.look = look; this.times = data.stations.map((s) => undelta(s.d));
    this.uniforms.uColor.value.set(color);
  }

  /** The clock's seconds after midnight: the timetable runs on from here at the look's speed. The same clock again (the
   *  map re-applies the time when the camera moves) keeps the run going instead of restarting it. */
  setClock(seconds: number) {
    if (seconds === this.clock) return;
    this.clock = seconds; this.anchor = animSeconds(); this.map?.triggerRepaint();
  }

  setLook(look: PulsesLook, color: string) {
    const again = look.radius !== this.look.radius || look.size !== this.look.size;
    this.look = look; this.uniforms.uColor.value.set(color); this.uniforms.uLife.value = look.life;
    if (again) this.build();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    this.uniforms.uLife.value = this.look.life;
    this.build();
  }

  onRemove() { this.mesh?.geometry.dispose(); this.material.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  private build() {
    const s = this.data.stations;
    if (!this.map || !s.length) return;
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); }
    const toLocal = localFrame({ lng: s[0].at[0], lat: s[0].at[1] }, this.origin);
    const r = this.look.radius * this.look.size;
    const geom = new THREE.PlaneGeometry(2, 2);
    this.ages = new THREE.InstancedBufferAttribute(new Float32Array(s.length).fill(1e6), 1);
    geom.setAttribute('aAge', this.ages);
    this.mesh = new THREE.InstancedMesh(geom, this.material, s.length);
    const m = new THREE.Matrix4();
    s.forEach((st, i) => { const [x, y] = toLocal(st.at[0], st.at[1]); this.mesh!.setMatrixAt(i, m.makeTranslation(x, y, 2).multiply(new THREE.Matrix4().makeScale(r, r, 1))); });
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    this.map.triggerRepaint();
  }

  // With reduced motion the layer stands still (and lets the map go idle); an export still animates.
  private still = prefersReducedMotion();
  private frozen() { return this.still && !exporting(); }
  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.mesh || !this.ages || !this.map || this.map.getZoom() < 11) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    // Frozen: the timetable at the clock's own minute.
    const now = this.frozen() ? this.clock : (this.clock + (animSeconds() - this.anchor) * this.look.speed) % 86400;
    const a = this.ages.array as Float32Array;
    for (let i = 0; i < this.times.length; i++) a[i] = sinceLast(this.times[i], now);
    this.ages.needsUpdate = true;
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
    if (!this.frozen()) this.map.triggerRepaint();
  }
}
