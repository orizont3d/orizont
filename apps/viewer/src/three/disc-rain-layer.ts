// Rain inside the disc: one custom layer on the map's shared renderer, its origin at the disc's centre. Three meshes:
// the wet film on the ground of the disc (darker, puddles, the sky mirrored by Fresnel), the splashes (rings on the
// ground) and the streaks (instanced quads between a drop's tail and head, a fixed width in pixels). Every drop is
// placed by the vertex shader from its seeds and the clip's clock (core/anim-clock.ts), so Play and the export draw
// the same rain; every fragment past the disc's radius or the cylinder's top is discarded ("nothing outside the
// disc"). The amounts are states: setLook changes uniforms and the instance count, never the geometry (but for a new
// `count`).
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds, exporting } from '../core/anim-clock';
import { dropsDrawn, seedsOf, type DiscRainLook } from '../core/disc-rain';
import { discOf, type Disc } from '../core/disc-clip';
import { prefersReducedMotion } from '../core/motion';
import { dropped } from '../map/quality';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { eyeOf } from './height-fog-layer';

const COMMON = /* glsl */ `
uniform float uTime; uniform float uH; uniform float uSpeed; uniform float uR; uniform vec2 uWind; uniform float uFloor;
attribute vec3 aSeed;
float h2(float s, float c) { return fract(sin(s * 100.0 * 12.9898 + c * 78.233) * 43758.5453); }
// core/disc-rain.ts dropAt: the drop's place in fall c after age seconds of it
vec2 placeOf(float c, float age) {
  float r = uR * sqrt(h2(aSeed.x, c)), a = 6.2831853 * h2(aSeed.y, c);
  return vec2(r * cos(a), r * sin(a)) + uWind * age;
}`;

const STREAK_VERT = /* glsl */ `${COMMON}
uniform float uLen; uniform float uWidth; uniform vec2 uRes;
attribute vec2 aCorner;
varying vec3 vP; varying vec2 vC;
void main() {
  float fallT = uH / max(0.1, uSpeed);
  float s = aSeed.z + uTime / fallT; float c = floor(s); float ph = s - c;
  vec3 head = vec3(placeOf(c, ph * fallT), uFloor + uH * (1.0 - ph));
  vec3 tail = head - normalize(vec3(uWind, -uSpeed)) * uLen;
  vec4 c0 = projectionMatrix * modelViewMatrix * vec4(tail, 1.0);
  vec4 c1 = projectionMatrix * modelViewMatrix * vec4(head, 1.0);
  vec2 d = (c1.xy / c1.w - c0.xy / c0.w) * uRes;
  vec2 n = normalize(vec2(-d.y, d.x) + vec2(1e-5, 0.0));
  vec4 cp = mix(c0, c1, aCorner.y);
  cp.xy += n * aCorner.x * uWidth / uRes * cp.w;
  gl_Position = cp;
  vP = mix(tail, head, aCorner.y); vP.z -= uFloor; vC = aCorner;
}`;
const STREAK_FRAG = /* glsl */ `
uniform float uR; uniform float uH; uniform vec3 uColor; uniform float uOpacity;
varying vec3 vP; varying vec2 vC;
void main() {
  if (dot(vP.xy, vP.xy) > uR * uR || vP.z < 0.0 || vP.z > uH) discard;
  float a = uOpacity * (1.0 - abs(vC.x)) * (0.25 + 0.75 * vC.y) * smoothstep(uH, uH * 0.75, vP.z);
  if (a < 0.003) discard;
  gl_FragColor = vec4(uColor * a, a);
}`;

const SPLASH_VERT = /* glsl */ `${COMMON}
attribute vec2 aCorner;
varying vec2 vC; varying vec2 vXY; varying float vA;
void main() {
  float fallT = uH / max(0.1, uSpeed);
  float s = aSeed.z + uTime / fallT; float c = floor(s); float ph = s - c;
  // core/disc-rain.ts splashAt: the last fall's landing, growing and fading over the first 12% of the next
  float k = ph / 0.12;
  float size = 0.3 + 0.9 * clamp(k, 0.0, 1.0);
  vA = k < 1.0 ? (1.0 - k) * (1.0 - k) : 0.0;
  vXY = placeOf(c - 1.0, fallT) + aCorner * size;
  vC = aCorner;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vXY, uFloor + 0.35, 1.0);
}`;
const SPLASH_FRAG = /* glsl */ `
uniform float uR; uniform vec3 uColor; uniform float uOpacity;
varying vec2 vC; varying vec2 vXY; varying float vA;
void main() {
  if (vA <= 0.0 || dot(vXY, vXY) > uR * uR) discard;
  float d = length(vC);
  float a = uOpacity * vA * smoothstep(0.55, 0.8, d) * smoothstep(1.0, 0.85, d);
  if (a < 0.003) discard;
  gl_FragColor = vec4(uColor * a, a);
}`;

const WET_VERT = /* glsl */ `uniform float uFloor; varying vec3 vW;
void main() { vW = position + vec3(0.0, 0.0, uFloor + 0.3); gl_Position = projectionMatrix * modelViewMatrix * vec4(vW, 1.0); }`;
const WET_FRAG = /* glsl */ `
uniform float uR; uniform float uWet; uniform float uGloss; uniform vec3 uDark; uniform vec3 uSky; uniform vec3 uCam; uniform float uTime;
varying vec3 vW;
float hh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hh(i), hh(i + vec2(1, 0)), f.x), mix(hh(i + vec2(0, 1)), hh(i + vec2(1, 1)), f.x), f.y); }
void main() {
  if (dot(vW.xy, vW.xy) > uR * uR) discard;
  // puddles: two octaves of value noise, the low spots of the paving
  float n = 0.65 * vnoise(vW.xy / 7.0) + 0.35 * vnoise(vW.xy / 2.3);
  float puddle = smoothstep(0.52, 0.66, n);
  vec3 v = normalize(vW - uCam);
  float c = clamp(abs(v.z), 0.0, 1.0);
  float F = 0.02 + 0.98 * pow(1.0 - c, 5.0);          // core/disc-rain.ts fresnel
  float dark = uWet * (0.38 + 0.22 * puddle);
  vec3 col = uDark * dark + uSky * uWet * uGloss * F * (0.55 + 1.6 * puddle);
  gl_FragColor = vec4(col, dark);
}`;

export class DiscRainLayer implements CustomLayerInterface {
  readonly id = 'three:disc-rain';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private inv = new THREE.Matrix4();
  private look: DiscRainLook;
  private disc: Disc | null = null;
  private count = -1;
  private still = prefersReducedMotion();
  private drops = { uTime: { value: 0 }, uH: { value: 120 }, uSpeed: { value: 9 }, uR: { value: 300 }, uWind: { value: new THREE.Vector2() }, uFloor: { value: 0 } };
  private streakU = { ...this.drops, uLen: { value: 2.6 }, uWidth: { value: 1.3 }, uRes: { value: new THREE.Vector2(1920, 1080) }, uColor: { value: new THREE.Color() }, uOpacity: { value: 0.6 } };
  private splashU = { ...this.drops, uColor: this.streakU.uColor, uOpacity: { value: 0.5 } };
  private wetU = { uFloor: this.drops.uFloor, uR: this.drops.uR, uTime: this.drops.uTime, uWet: { value: 0 }, uGloss: { value: 0.8 }, uDark: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uCam: { value: new THREE.Vector3(0, 0, 1e4) } };
  private premul = { transparent: true, depthWrite: false, depthTest: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
  private streakMat = new THREE.ShaderMaterial({ vertexShader: STREAK_VERT, fragmentShader: STREAK_FRAG, uniforms: this.streakU, ...this.premul });
  private splashMat = new THREE.ShaderMaterial({ vertexShader: SPLASH_VERT, fragmentShader: SPLASH_FRAG, uniforms: this.splashU, ...this.premul });
  private wetMat = new THREE.ShaderMaterial({ vertexShader: WET_VERT, fragmentShader: WET_FRAG, uniforms: this.wetU, ...this.premul, side: THREE.DoubleSide });
  private streaks?: THREE.Mesh<THREE.InstancedBufferGeometry>;
  private splashes?: THREE.Mesh<THREE.InstancedBufferGeometry>;
  private wet?: THREE.Mesh;

  constructor(look: DiscRainLook) { this.look = look; }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    this.apply();
  }

  onRemove() {
    for (const m of [this.streaks, this.splashes, this.wet]) m?.geometry.dispose();
    this.streakMat.dispose(); this.splashMat.dispose(); this.wetMat.dispose();
    releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  /** A step's state (the amounts, the colours): uniforms and the instance count, in place. */
  // The rain and the wet ground ease over 1.5 s on the clip's clock when a step changes them; a new layer starts at
  // its values.
  private ease = { rainFrom: -1, rainTo: 0, wetFrom: 0, wetTo: 0, at: -1 };
  private eased(): { rain: number; wet: number } {
    const e = this.ease;
    if (e.at < 0 || e.rainFrom < 0) return { rain: e.rainTo, wet: e.wetTo };
    const k0 = Math.min(1, Math.max(0, (animSeconds() - e.at) / 1.5)), k = k0 * k0 * (3 - 2 * k0);
    return { rain: e.rainFrom + (e.rainTo - e.rainFrom) * k, wet: e.wetFrom + (e.wetTo - e.wetFrom) * k };
  }
  setLook(look: DiscRainLook) {
    const now = this.eased(), rain = look.enabled ? Math.max(0, Math.min(1, look.rain)) : 0, wet = look.enabled ? Math.max(0, Math.min(1, look.wet)) : 0;
    if (rain !== this.ease.rainTo || wet !== this.ease.wetTo) this.ease = { rainFrom: this.ease.rainFrom < 0 ? rain : now.rain, rainTo: rain, wetFrom: this.ease.rainFrom < 0 ? wet : now.wet, wetTo: wet, at: animSeconds() };
    this.look = look; this.apply(); this.map?.triggerRepaint();
  }

  private apply() {
    const l = this.look, m = this.map;
    const d = m ? discOf(m) : null;
    if (d && (!this.disc || d.centre[0] !== this.disc.centre[0] || d.centre[1] !== this.disc.centre[1] || d.radius !== this.disc.radius)) {
      this.disc = d;
      localFrame({ lng: d.centre[0], lat: d.centre[1] }, this.origin);
      if (this.wet) { this.scene.remove(this.wet); this.wet.geometry.dispose(); }
      this.wet = new THREE.Mesh(new THREE.CircleGeometry(d.radius, 128), this.wetMat);
      this.wet.frustumCulled = false; this.wet.renderOrder = 1;
      this.scene.add(this.wet);
    }
    if (!d) this.disc = null;
    this.drops.uH.value = Math.max(5, l.height); this.drops.uSpeed.value = Math.max(0.1, l.speed);
    this.drops.uR.value = this.disc?.radius ?? 0; this.drops.uWind.value.set(l.wind[0], l.wind[1]);
    this.streakU.uLen.value = l.length; this.streakU.uWidth.value = l.width; this.streakU.uOpacity.value = l.opacity;
    this.streakU.uColor.value.set(l.color);
    this.splashU.uOpacity.value = l.opacity * Math.max(0, Math.min(1, l.splash));
    this.wetU.uWet.value = l.enabled ? Math.max(0, Math.min(1, l.wet)) : 0; this.wetU.uGloss.value = Math.max(0, Math.min(1.5, l.gloss));
    this.wetU.uDark.value.set(l.wetColor); this.wetU.uSky.value.set(l.skyColor);
    const want = Math.max(0, Math.min(40000, Math.round(l.count)));
    if (want !== this.count) this.build(want);
    const n = dropsDrawn(l);
    if (this.streaks) this.streaks.geometry.instanceCount = n;
    if (this.splashes) this.splashes.geometry.instanceCount = l.splash > 0 ? n : 0;
  }

  /** The drops' geometry for `count` (made once; the rain amount only changes the instance count). */
  private build(count: number) {
    this.count = count;
    const seeds = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) seeds.set(seedsOf(i), i * 3);
    const quad = (corners: number[]) => {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
      g.setAttribute('aCorner', new THREE.BufferAttribute(new Float32Array(corners), 2));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 3));
      g.instanceCount = 0;
      return g;
    };
    for (const m of [this.streaks, this.splashes]) if (m) { this.scene.remove(m); m.geometry.dispose(); }
    this.streaks = new THREE.Mesh(quad([-1, 0, 1, 0, 1, 1, -1, 1]), this.streakMat);
    this.splashes = new THREE.Mesh(quad([-1, -1, 1, -1, 1, 1, -1, 1]), this.splashMat);
    this.splashes.renderOrder = 2; this.streaks.renderOrder = 3;
    for (const m of [this.splashes, this.streaks]) { m.frustumCulled = false; this.scene.add(m); }
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.map || dropped(this.map, 3)) return;
    if (!this.disc) { this.apply(); if (!this.disc) return; }
    // the eased amounts (setLook): the share of the drops drawn and the wet film
    if (this.ease.rainFrom < 0) this.ease = { rainFrom: 0, rainTo: this.look.enabled ? this.look.rain : 0, wetFrom: 0, wetTo: this.look.enabled ? this.look.wet : 0, at: -1 };
    const am = this.eased(), full = dropsDrawn({ ...this.look, rain: 1 });
    if (this.streaks) this.streaks.geometry.instanceCount = Math.round(full * am.rain);
    if (this.splashes) this.splashes.geometry.instanceCount = this.look.splash > 0 ? Math.round(full * am.rain) : 0;
    this.wetU.uWet.value = am.wet;
    if (am.rain !== this.ease.rainTo || am.wet !== this.ease.wetTo) this.map.triggerRepaint();
    const n = this.streaks?.geometry.instanceCount ?? 0, wet = this.wetU.uWet.value;
    if (!n && wet <= 0) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    // The ground of the disc: its centre's elevation on a 3D terrain (null = not loaded yet: nothing this frame).
    let floor = 0;
    if (this.map.getTerrain()) { const e = this.map.queryTerrainElevation(this.disc.centre); if (e === null || e === undefined) { this.map.triggerRepaint(); return; } floor = e; }
    this.drops.uFloor.value = floor;
    this.drops.uTime.value = this.still && !exporting() ? 0 : animSeconds();
    this.streakU.uRes.value.set(this.renderer.domElement.width, this.renderer.domElement.height);
    const e = eyeOf(args.defaultProjectionData.mainMatrix as unknown as ArrayLike<number>, this.origin, this.inv);
    if (e) this.wetU.uCam.value.copy(e);
    if (this.wet) this.wet.visible = wet > 0;
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
    if (n && !this.still) this.map.triggerRepaint();
  }
}
