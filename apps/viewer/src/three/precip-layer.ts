// Rain and snow over the map: a Three.js custom layer drawn in screen space on top of everything, on MapLibre's
// context. One quad per drop, placed by the vertex shader from a fixed seed and the shared clock (core/precip.ts
// has the same formula): rain as thin streaks along its fall, snow as soft flakes; near drops bigger and faster.
import * as THREE from 'three';
import type { CustomLayerInterface, Map as MLMap } from 'maplibre-gl';
import { animSeconds } from '../core/anim-clock';
import { seedOf, type PrecipLook } from '../core/precip';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { prefersReducedMotion } from '../core/motion';
import { dropped } from '../map/quality';

const VERT = /* glsl */ `
attribute vec3 aSeed;
attribute vec2 aCorner;
uniform vec2 uResolution;
uniform float uTime;
uniform float uSpeed;
uniform float uWind;
uniform float uSize;
uniform float uSnow;
varying vec2 vCorner;
varying float vDepth;
void main() {
  float z = aSeed.z;
  float v = uSpeed * mix(1.0, 0.2, uSnow) * (0.4 + 0.6 * z);
  float fall = aSeed.y + uTime * v;
  float sway = uSnow * 0.012 * sin(uTime * 1.3 + aSeed.x * 40.0);
  vec2 at = vec2(fract(aSeed.x + fall * uWind + sway), fract(fall));
  vec2 ndc = vec2(at.x * 2.0 - 1.0, 1.0 - at.y * 2.0);
  // Rain: a streak along its fall (down and with the wind); snow: a round flake.
  // A unit of fall moves the drop wind x the frame's width across and the whole height down (y up in clip space).
  vec2 dir = normalize(vec2(uWind * uResolution.x, -uResolution.y));
  float len = uSize * (0.35 + 0.65 * z);
  vec2 along = uSnow > 0.5 ? vec2(0.0, 1.0) : dir;
  vec2 across = vec2(-along.y, along.x);
  vec2 px = uSnow > 0.5 ? aCorner * len * 0.5 : along * aCorner.y * len * 0.5 + across * aCorner.x * max(1.0, 1.2 * z);
  gl_Position = vec4(ndc + px * 2.0 / uResolution, 0.0, 1.0);
  vCorner = aCorner;
  vDepth = z;
}`;
const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uSnow;
varying vec2 vCorner;
varying float vDepth;
void main() {
  float a;
  if (uSnow > 0.5) a = smoothstep(1.0, 0.35, length(vCorner));
  else a = (1.0 - abs(vCorner.x)) * smoothstep(-1.0, 0.6, vCorner.y);   // brighter at the head, fading up the tail
  a *= uOpacity * (0.35 + 0.65 * vDepth);
  if (a < 0.004) discard;
  gl_FragColor = vec4(uColor * a, a);
}`;

export class PrecipLayer implements CustomLayerInterface {
  readonly id = 'three:precip';
  readonly type = 'custom' as const;
  readonly renderingMode = '2d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private mesh?: THREE.Mesh;
  private count = 0;
  private look: PrecipLook;
  private uniforms = { uResolution: { value: new THREE.Vector2(1920, 1080) }, uTime: { value: 0 }, uSpeed: { value: 1 }, uWind: { value: 0 }, uSize: { value: 18 }, uSnow: { value: 0 }, uColor: { value: new THREE.Color('#ffffff') }, uOpacity: { value: 0.5 } };
  private material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false, depthTest: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  private still = prefersReducedMotion();

  constructor(look: PrecipLook) { this.look = look; this.apply(); }

  setLook(look: PrecipLook) {
    this.look = look;
    this.apply();
    this.map?.triggerRepaint();
  }

  private apply() {
    const l = this.look;
    this.uniforms.uSpeed.value = l.speed; this.uniforms.uWind.value = l.wind; this.uniforms.uSize.value = l.size;
    this.uniforms.uSnow.value = l.kind === 'snow' ? 1 : 0; this.uniforms.uOpacity.value = l.opacity;
    this.uniforms.uColor.value.set(l.color || (l.kind === 'snow' ? '#ffffff' : '#cfe3ff'));
    const count = Math.round(Math.min(20, Math.max(0, l.density)) * 1000);
    if (count !== this.count) this.build(count);
  }

  private build(count: number) {
    this.count = count;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
    const seed = new Float32Array(count * 6 * 3), corner = new Float32Array(count * 6 * 2);
    for (let i = 0; i < count; i++) {
      const s = seedOf(i);
      for (let k = 0; k < 6; k++) { seed.set(s, (i * 6 + k) * 3); corner.set(corners[k], (i * 6 + k) * 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 6 * 3), 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
    g.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2));
    if (this.mesh) { this.mesh.geometry.dispose(); this.mesh.geometry = g; }
    else { this.mesh = new THREE.Mesh(g, this.material); this.mesh.frustumCulled = false; this.scene.add(this.mesh); }
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
  }

  onRemove() { this.mesh?.geometry.dispose(); this.material.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  render() {
    if (!this.renderer || !this.mesh || !this.count || this.look.kind === 'none' || dropped(this.map, 3)) return;
    this.uniforms.uResolution.value.set(this.renderer.domElement.width, this.renderer.domElement.height);
    this.uniforms.uTime.value = this.still ? 0 : animSeconds();
    this.renderer.resetState();
    this.renderer.render(this.scene, this.camera);
    if (!this.still) this.map?.triggerRepaint();
  }
}
