// What changed from the original: a point's size is fixed (an area with a declared law, set by the caller in px on the
// 1080 px frame) and only its halo pulses, once, at the point's own second of the look's clock (no random phase, no
// wall clock). One draw call; nothing is allocated in render. On the flat map the points stand at their Mercator
// places, on the globe on the unit sphere, hidden behind the horizon (the mix between the two as in
// three/river-pulses-layer.ts).
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { toUnitSphere } from './globe-math';
import { localFrame } from './layer-camera';
import { nextFrame } from '../map/frame-cap';
import { mapRenderer, releaseMapRenderer } from './renderers';

/** One point. `mark`: 0 a point, 1 a point with the ring, 2 the ring alone (its radius is then the ring's own). */
export interface Spark { lng: number; lat: number; radius: number; at: number; soft: boolean; mark: 0 | 1 | 2; color: [number, number, number]; alpha: number;
  /** Flames: the event's magnitude and its phase (radians). */
  mag?: number; phase?: number; /** Flames: how far the sprite wanders, px on the 1080 px frame. */ drift?: number }

export interface SparkLook {
  rise: number; fall: number; glow: number; halo: number;
  /** The ring's final radius, x the point's radius (1 for a ring alone: its radius as given). */
  ring: number;
  /** The strongest point's own strength (a fainter point's halo is fainter by the same share). */
  rest: number;
  /** True: the points are there from the start (only the halos wait for their second). */
  present: boolean;
  /** The breath of the halo at rest: strength, period (s), from and until (seconds of the clock); 0 = none. */
  breath: number; period: number; breathFrom: number; breathUntil: number;
  additive: boolean;
  flames?: { px: number; speed: number; peak: number; steady: number };
}

const VERT = /* glsl */ `
attribute vec3 aSphere; attribute vec4 aSpark; attribute vec4 aColor;
uniform float uTime; uniform float uPx; uniform float uStill; uniform float uPresent;
uniform float uRise; uniform float uFall; uniform float uHalo; uniform float uRing;
uniform float uBreath; uniform float uPeriod; uniform float uBreathFrom; uniform float uBreathUntil;
uniform float uGlobe; uniform mat4 uFlatMatrix; uniform mat4 uGlobeMatrix; uniform vec4 uHorizon;
varying vec4 vColor; varying float vGlow; varying float vDot; varying float vCore; varying float vRing; varying float vRingA; varying float vHidden;
void main() {
  vec4 onMap = uFlatMatrix * vec4(position.xy, 0.0, 1.0);
  vHidden = 0.0;
  if (uGlobe <= 0.01) { gl_Position = onMap; }
  else {
    vec4 onGlobe = uGlobeMatrix * vec4(aSphere, 1.0);
    vHidden = dot(aSphere, uHorizon.xyz) + uHorizon.w < 0.0 ? 1.0 : 0.0;
    gl_Position = vec4(mix(onMap.xy, onGlobe.xy, uGlobe), 0.0, mix(onMap.w, onGlobe.w, uGlobe));
  }
  float still = step(0.5, uStill);
  float rise = max(uRise, 0.001), fall = max(uFall, 0.001);
  float u = uTime - aSpark.y;
  float up = smoothstep(0.0, rise, u);
  float ringOnly = step(1.5, aSpark.w), ringed = step(0.5, aSpark.w);
  // the point: there for good from its second (or from the start), never where only a ring is asked
  vDot = (1.0 - ringOnly) * max(max(still, step(0.5, uPresent)), up);
  // the halo: up and down once (the formula of core/quake-pulses.ts haloAt), plus the slow breath at rest
  float once = (1.0 - aSpark.z) * up * (1.0 - smoothstep(rise, rise + fall, u));
  float breathing = step(uBreathFrom, uTime) * (1.0 - step(uBreathUntil, uTime));
  float breath = uBreath * breathing * (0.5 - 0.5 * cos(6.28318530718 * (uTime - uBreathFrom) / max(uPeriod, 0.001)));
  vGlow = (1.0 - still) * (1.0 - ringOnly) * (once + breath);
  // the ring: grows once from the point's edge to its final radius and stays (the original's ripple, not repeated)
  float grown = max(still, smoothstep(0.0, rise + fall, u));
  float ringPx = aSpark.x * mix(1.0, uRing, grown);
  float reach = aSpark.x * mix(uHalo, max(uHalo, uRing + 0.6), ringed);
  reach = max(mix(reach, aSpark.x * (uRing + 0.6), ringOnly), 1.0);
  vCore = aSpark.x / reach;
  vRing = mix(-1.0, ringPx / reach, ringed);
  vRingA = ringed * max(still, up);
  vColor = aColor;
  gl_PointSize = 2.0 * reach * uPx;
}`;
const FRAG = /* glsl */ `
precision highp float;
uniform float uGlow; uniform float uRest; uniform sampler2D uSpark; uniform float uHasSpark;
varying vec4 vColor; varying float vGlow; varying float vDot; varying float vCore; varying float vRing; varying float vRingA; varying float vHidden;
void main() {
  if (vHidden > 0.5) discard;
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  // the point: a disc of the law's radius with a soft rim, a little brighter at its center (the spark)
  float disc = (1.0 - smoothstep(vCore * 0.78, vCore, d)) * (0.8 + 0.2 * (1.0 - smoothstep(0.0, vCore, d)));
  // the halo: a faint radial falloff to the sprite's edge
  float halo = pow(1.0 - smoothstep(0.0, 1.0, d), 2.0);
  if (uHasSpark > 0.5) { vec4 sp = texture2D(uSpark, gl_PointCoord); halo = sp.a * max(sp.r, max(sp.g, sp.b)); }
  // the ring: a thin line at its radius
  float w = max(0.03, vCore * 0.12);
  float ring = vRing > 0.0 ? (1.0 - smoothstep(0.0, w, abs(d - vRing))) * vRingA : 0.0;
  float a = disc * vColor.a * vDot + halo * uGlow * vGlow * vColor.a / max(uRest, 0.001) + ring * 0.9;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vColor.rgb, min(a, 1.0));
}`;

// On the flat map there is no depth, so 200 / z is one number (the look's px per magnitude unit). A point waits for
// its second (aSpark.y) unless the look has them present; at rest (uStill) every point at its full size.
const FLAME_VERT = /* glsl */ `
attribute vec3 aSphere; attribute vec4 aSpark; attribute vec4 aColor;
uniform float uTime; uniform float uPx; uniform float uStill; uniform float uPresent; uniform float uRise; uniform float uFall; uniform float uFlamePx; uniform float uSpeed; uniform float uPeak; uniform float uSteady; uniform vec2 uView;
uniform float uGlobe; uniform mat4 uFlatMatrix; uniform mat4 uGlobeMatrix; uniform vec4 uHorizon;
varying vec4 vColor; varying float vHidden;
void main() {
  vec4 onMap = uFlatMatrix * vec4(position.xy, 0.0, 1.0);
  vHidden = 0.0;
  if (uGlobe <= 0.01) { gl_Position = onMap; }
  else {
    vec4 onGlobe = uGlobeMatrix * vec4(aSphere, 1.0);
    vHidden = dot(aSphere, uHorizon.xyz) + uHorizon.w < 0.0 ? 1.0 : 0.0;
    gl_Position = vec4(mix(onMap.xy, onGlobe.xy, uGlobe), 0.0, mix(onMap.w, onGlobe.w, uGlobe));
  }
  float still = step(0.5, uStill);
  // the flame's life: up over the rise, over its size by uPeak, settled over the fall (never an on/off)
  float u = uTime - aSpark.y, up = smoothstep(0.0, max(uRise, 0.001), u);
  float shown = max(max(still, step(0.5, uPresent)), up) * (1.0 + uPeak * (1.0 - still) * up * (1.0 - smoothstep(uRise, uRise + max(uFall, 0.001), u)));
  // the original's aSize = sin(0.01 * i + time); uSteady brings it toward a steady glow (0 = as it is)
  float aSize = mix(mix(sin(aSpark.z + uSpeed * uTime), 1.0, uSteady), 1.0, still);
  float size = (aSize * aSpark.x) * uFlamePx * shown * uPx;
  // a sprite of the event's own flame wanders (aSpark.w px; core/quake-pulses.ts flameDrift), so its outline changes
  float ph = aSpark.z, f1 = 2.1 + 1.7 * fract(ph * 0.37), f2 = 2.9 + 1.9 * fract(ph * 0.53);
  vec2 wander = vec2(sin(uTime * f1 + ph * 1.7) * 0.8, 0.55 + 0.6 * sin(uTime * f2 + ph * 2.3)) * aSpark.w * uPx;
  gl_Position.xy += wander * 2.0 / uView * gl_Position.w;
  vColor = aColor;
  gl_PointSize = max(size, 0.0);
  if (size <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const FLAME_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uSpark; uniform float uHasSpark;
varying vec4 vColor; varying float vHidden;
void main() {
  if (vHidden > 0.5 || uHasSpark < 0.5) discard;
  gl_FragColor = vec4( vColor.rgb, vColor.a ) * texture2D( uSpark, gl_PointCoord );
}`;
export const SPARK_FLAME_FRAG = FLAME_FRAG;

/** The points' fragment shader, shared with the Art globe's own points (three/art-globe-scene.ts), so a spark looks the same on both. */
export const SPARK_FRAG = FRAG;

export class SparkPointsLayer implements CustomLayerInterface {
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  readonly id: string;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private points?: THREE.Points;
  private still = prefersReducedMotion();
  private uniforms = {
    uTime: { value: 0 }, uPx: { value: 1 }, uStill: { value: 0 }, uPresent: { value: 0 }, uRise: { value: 0.25 }, uFall: { value: 0.9 }, uHalo: { value: 2.5 }, uRing: { value: 3 }, uGlow: { value: 0.3 }, uRest: { value: 1 }, uSpark: { value: null as THREE.Texture | null }, uHasSpark: { value: 0 },
    uBreath: { value: 0 }, uPeriod: { value: 2.4 }, uBreathFrom: { value: 0 }, uBreathUntil: { value: 0 },
    uFlamePx: { value: 16 }, uSpeed: { value: 5 }, uPeak: { value: 0 }, uSteady: { value: 0 }, uView: { value: new THREE.Vector2(1, 1) },
    uGlobe: { value: 0 }, uFlatMatrix: { value: new THREE.Matrix4() }, uGlobeMatrix: { value: new THREE.Matrix4() }, uHorizon: { value: new THREE.Vector4() },
  };
  private material!: THREE.ShaderMaterial;
  private sparks: Spark[];
  private look: SparkLook;
  private anchor: [number, number];
  private started = 0;
  /** The look's clock in a clip (seconds), null outside one: then the layer runs once on its own, from when it was added. */
  private clock: () => number | null;
  /** The second by which everything is at rest: no frame is asked for after it. */
  private end: number;

  constructor(id: string, anchor: [number, number], sparks: Spark[], look: SparkLook, clock: () => number | null, end: number) {
    this.id = id; this.anchor = anchor; this.sparks = sparks; this.look = look; this.clock = clock; this.end = end;
    this.material = this.makeMaterial();
  }

  private makeMaterial() {
    const flames = !!this.look.flames;
    return new THREE.ShaderMaterial({ vertexShader: flames ? FLAME_VERT : VERT, fragmentShader: flames ? FLAME_FRAG : FRAG, uniforms: this.uniforms, transparent: true, depthTest: false, depthWrite: false, blending: flames || this.look.additive ? THREE.AdditiveBlending : THREE.NormalBlending });
  }

  /** New points or a new look (the panel's sliders): the geometry is rebuilt, the layer stays. */
  set(sparks: Spark[], look: SparkLook, end: number) {
    const was = !!this.look.flames;
    this.sparks = sparks; this.look = look; this.end = end;
    if (was !== !!look.flames) { this.material.dispose(); this.material = this.makeMaterial(); }
    this.material.blending = look.flames || look.additive ? THREE.AdditiveBlending : THREE.NormalBlending; this.material.needsUpdate = true;
    if (this.map) this.build();
    this.map?.triggerRepaint();
  }

  private drop() { if (this.points) { this.scene.remove(this.points); this.points.geometry.dispose(); this.points = undefined; } }

  private build() {
    this.drop();
    const n = this.sparks.length, L = this.look, u = this.uniforms;
    u.uRise.value = L.rise; u.uFall.value = L.fall; u.uHalo.value = Math.max(1, L.halo); u.uRing.value = Math.max(1, L.ring); u.uGlow.value = L.glow; u.uRest.value = L.rest; u.uPresent.value = L.present ? 1 : 0;
    u.uBreath.value = L.breath; u.uPeriod.value = L.period; u.uBreathFrom.value = L.breathFrom; u.uBreathUntil.value = L.breathUntil;
    u.uFlamePx.value = L.flames?.px ?? 0; u.uSpeed.value = L.flames?.speed ?? 0; u.uPeak.value = L.flames?.peak ?? 0; u.uSteady.value = L.flames?.steady ?? 0;
    if (!n) return;
    const toLocal = localFrame({ lng: this.anchor[0], lat: this.anchor[1] }, this.origin);
    const pos = new Float32Array(n * 3), sph = new Float32Array(n * 3), spark = new Float32Array(n * 4), col = new Float32Array(n * 4);
    this.sparks.forEach((s, i) => {
      const [x, y] = toLocal(s.lng, s.lat);
      pos.set([x, y, 0], i * 3); sph.set(toUnitSphere(s.lng, s.lat), i * 3);
      if (L.flames) spark.set([s.mag ?? 0, s.at, s.phase ?? 0, s.drift ?? 0], i * 4); else spark.set([s.radius, s.at, s.soft ? 1 : 0, s.mark], i * 4);
      col.set([...s.color, s.alpha], i * 4);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSphere', new THREE.BufferAttribute(sph, 3));
    g.setAttribute('aSpark', new THREE.BufferAttribute(spark, 4));
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 4));
    this.points = new THREE.Points(g, this.material);
    this.points.frustumCulled = false;
    this.scene.add(this.points);
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) { this.map = map; this.renderer = mapRenderer(map, gl); this.started = animSeconds(); this.build();
    if (!this.uniforms.uSpark.value) new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}textures/spark1.png`, (tex) => { this.uniforms.uSpark.value = tex; this.uniforms.uHasSpark.value = 1; this.map?.triggerRepaint(); });
  }
  onRemove() { this.drop(); this.material.dispose(); this.uniforms.uSpark.value?.dispose(); this.uniforms.uSpark.value = null; this.uniforms.uHasSpark.value = 0; releaseMapRenderer(this.renderer); this.renderer = undefined; this.map = undefined; }

  render(gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.points) return;
    const u = this.uniforms, data = args.defaultProjectionData, clip = this.clock(), own = Math.max(0, animSeconds() - this.started);
    // at rest: under reduced motion, and outside a clip once the layer's own run is over
    const t = this.still ? null : clip ?? (own < this.end ? own : null);
    u.uStill.value = t === null ? 1 : 0; u.uTime.value = t ?? 0;
    // px of the 1080 px frame in the canvas's own pixels (the frame's shorter side)
    u.uPx.value = Math.min(gl.drawingBufferWidth, gl.drawingBufferHeight) / 1080;
    u.uView.value.set(gl.drawingBufferWidth, gl.drawingBufferHeight);
    const globe = data.projectionTransition;
    u.uGlobe.value = globe;
    u.uFlatMatrix.value.fromArray((globe > 0.01 ? data.fallbackMatrix : data.mainMatrix) as unknown as ArrayLike<number>).multiply(this.origin);
    if (globe > 0.01) { u.uGlobeMatrix.value.fromArray(data.mainMatrix as unknown as ArrayLike<number>); u.uHorizon.value.fromArray(data.clippingPlane as unknown as ArrayLike<number>); }
    this.renderer.resetState();
    this.renderer.render(this.scene, this.camera);
    // the flames flicker for as long as the clip's clock runs; on their own (outside a clip) they stop at the end (WCAG 2.2.2)
    if (t !== null && (t < this.end || (!!this.look.flames && clip !== null))) nextFrame(this.map);
  }
}
