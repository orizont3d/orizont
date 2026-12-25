// God rays over the map (core/god-rays.ts; after three.js's GodRaysShader, r137, MIT): the frame MapLibre drew so far is
// copied, its bright sky round the Sun kept at a quarter of the size (the mask: buildings and trees are dark against it),
// blurred radially towards the Sun in three passes of six taps, then added in the rays' tint. In `render`, under the
// labels; skipped under the quality governor's level 3, in a projection change, with the Sun behind or far off frame.
import * as THREE from 'three';
import { MercatorCoordinate, type CustomLayerInterface, type CustomRenderMethodInput, type Map as MLMap } from 'maplibre-gl';
import { discHomographyInverse, godRaysWeight, litWeight, passSteps, sunPointMerc, sunUvAny, toUv, type GodRaysLook } from '../core/god-rays';
import { discOf } from '../core/disc-clip';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { dropped } from '../map/quality';

// "Only the globe" (core/disc-clip.ts): 1 over the ground inside the disc, 0 elsewhere (core/god-rays.ts discGateAt).
const DISC_GLSL = /* glsl */ `uniform float uDiscOn; uniform mat3 uHinv;
float discGate(vec2 uv) { if (uDiscOn < 0.5) return 1.0; vec3 g = uHinv * vec3(uv * 2.0 - 1.0, 1.0);
  if (g.z <= 0.0) return 0.0; return 1.0 - smoothstep(0.97, 1.0, length(g.xy / g.z)); }`;
const QUAD_VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const MASK_FRAG = /* glsl */ `${DISC_GLSL}
uniform sampler2D tex; uniform vec2 uSun; uniform float uAspect; uniform float uThreshold; uniform float uRadius; uniform float uCore; uniform float uHorizon; uniform float uLit; varying vec2 vUv;
void main() { vec3 c = texture2D(tex, vUv).rgb; float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  vec2 d = (vUv - uSun) * vec2(uAspect, 1.0); float r = 1.0 - smoothstep(0.0, uRadius, length(d));
  // Only the sky is a source: above the horizon line under the Sun (a bright empty ground at a cut, before
  // its tiles, is not the sky; it washed the frame white).
  float m = smoothstep(uThreshold, 1.0, l) * r * smoothstep(uHorizon - 0.01, uHorizon + 0.02, vUv.y);
  // The 'lit' source: every sunlit surface on frame, wherever the Sun is (the shadows and the crowns stay dark).
  if (uLit > 0.5) m = smoothstep(uThreshold, 1.0, l);
  m *= discGate(vUv);
  // The Sun's core, blocked where the frame is dark (trunks, crowns), open through the gaps (core/god-rays.ts coreMask).
  if (uCore > 0.0) m = max(m, (1.0 - smoothstep(uCore, uCore * 3.0, length(d))) * smoothstep(0.22, 0.5, l));
  gl_FragColor = vec4(vec3(m), 1.0); }`;
// GodRaysGenerateShader's six unrolled taps (the fade by the Sun's depth replaced by the layer's weight).
const GEN_FRAG = /* glsl */ `#define TAPS_PER_PASS 6.0
uniform sampler2D tex; uniform vec2 uSun; uniform float uStep; varying vec2 vUv;
void main() { vec2 delta = uSun - vUv; float dist = max(length(delta), 1e-5); vec2 stepv = uStep * delta / dist; float iters = dist / uStep;
  vec2 uv = vUv; float col = 0.0;
  if (0.0 <= iters && uv.y < 1.0) col += texture2D(tex, uv).r; uv += stepv;
  if (1.0 <= iters && uv.y < 1.0) col += texture2D(tex, uv).r; uv += stepv;
  if (2.0 <= iters && uv.y < 1.0) col += texture2D(tex, uv).r; uv += stepv;
  if (3.0 <= iters && uv.y < 1.0) col += texture2D(tex, uv).r; uv += stepv;
  if (4.0 <= iters && uv.y < 1.0) col += texture2D(tex, uv).r; uv += stepv;
  if (5.0 <= iters && uv.y < 1.0) col += texture2D(tex, uv).r;
  gl_FragColor = vec4(vec3(col / TAPS_PER_PASS), 1.0); }`;
const ADD_FRAG = /* glsl */ `${DISC_GLSL}
uniform sampler2D tex; uniform vec3 uTint; uniform float uStrength; uniform vec2 uSun; uniform float uAspect; uniform float uHalo; varying vec2 vUv;
void main() { float rays = texture2D(tex, vUv).r;
  // The warm glow round the Sun (scattering in the air), a broad exponential, the same tint.
  float d = length((vUv - uSun) * vec2(uAspect, 1.0)); float halo = uHalo * (0.6 * exp(-d * 6.0) + 0.4 * exp(-d * 2.2));
  gl_FragColor = vec4((rays * uStrength + halo) * uTint * discGate(vUv), 0.0); }`;

export class GodRaysLayer implements CustomLayerInterface {
  readonly id = 'three:god-rays';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private quadScene = new THREE.Scene();
  private quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad: THREE.Mesh;
  private frame?: THREE.FramebufferTexture;
  private a?: THREE.WebGLRenderTarget;
  private b?: THREE.WebGLRenderTarget;
  private mask: THREE.ShaderMaterial;
  private gen: THREE.ShaderMaterial;
  private add: THREE.ShaderMaterial;
  private look: GodRaysLook;
  private sun: () => { azimuth: number; altitude: number };
  private lastCentre?: [number, number];
  /** Set at a cut, cleared once the view's tiles are in; also at the first frame. */
  private waitTiles = true;
  /** The last frame's weight (a probe for the note and the tests in the browser). */
  weight = 0;
  // The disc's gate, shared by the mask and the add pass.
  private discOn = { value: 0 };
  private hinv = { value: new THREE.Matrix3() };

  constructor(look: GodRaysLook, sun: () => { azimuth: number; altitude: number }) {
    this.look = look; this.sun = sun;
    const q = { depthTest: false, depthWrite: false };
    this.mask = new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader: MASK_FRAG, uniforms: { tex: { value: null }, uSun: { value: new THREE.Vector2() }, uAspect: { value: 1 }, uThreshold: { value: look.threshold }, uRadius: { value: look.radius }, uCore: { value: look.core ?? 0 }, uHorizon: { value: 0 }, uLit: { value: look.source === 'lit' ? 1 : 0 }, uDiscOn: this.discOn, uHinv: this.hinv }, ...q });
    this.gen = new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader: GEN_FRAG, uniforms: { tex: { value: null }, uSun: { value: new THREE.Vector2() }, uStep: { value: 0.1 } }, ...q });
    this.add = new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader: ADD_FRAG, uniforms: { tex: { value: null }, uTint: { value: new THREE.Color(look.color) }, uStrength: { value: look.intensity }, uSun: { value: new THREE.Vector2() }, uAspect: { value: 1 }, uHalo: { value: 0 }, uDiscOn: this.discOn, uHinv: this.hinv }, ...q, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mask);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }

  /** A step's state in place (fx.stateKeys): the intensity, the tint, the thresholds; the targets are made again only
   *  when their size changes. */
  setLook(look: GodRaysLook, sun: () => { azimuth: number; altitude: number }) {
    const resized = look.resolution !== this.look.resolution;
    this.look = look; this.sun = sun;
    this.mask.uniforms.uLit.value = look.source === 'lit' ? 1 : 0;
    this.mask.uniforms.uThreshold.value = look.threshold; this.mask.uniforms.uRadius.value = look.radius; this.mask.uniforms.uCore.value = look.core ?? 0;
    (this.add.uniforms.uTint.value as THREE.Color).set(look.color);
    if (resized) this.targets(true);
    this.map?.triggerRepaint();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) { this.map = map; this.renderer = mapRenderer(map, gl, false); }

  onRemove() {
    this.frame?.dispose(); this.a?.dispose(); this.b?.dispose();
    this.frame = this.a = this.b = undefined;
    this.mask.dispose(); this.gen.dispose(); this.add.dispose(); this.quad.geometry.dispose();
    releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  private targets(force = false) {
    const r = this.renderer; if (!r) return;
    const W = r.domElement.width, H = r.domElement.height;
    const w = Math.max(1, Math.round(W * this.look.resolution)), h = Math.max(1, Math.round(H * this.look.resolution));
    if (!force && this.frame && this.frame.image.width === W && this.frame.image.height === H && this.a?.width === w && this.a?.height === h) return;
    this.frame?.dispose(); this.a?.dispose(); this.b?.dispose();
    this.frame = new THREE.FramebufferTexture(W, H);
    this.frame.minFilter = this.frame.magFilter = THREE.LinearFilter;
    const opts = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, type: THREE.HalfFloatType };
    this.a = new THREE.WebGLRenderTarget(w, h, opts);
    this.b = new THREE.WebGLRenderTarget(w, h, opts);
  }

  private pass(material: THREE.ShaderMaterial, from: THREE.Texture, to: THREE.WebGLRenderTarget | null) {
    const r = this.renderer!;
    material.uniforms.tex.value = from;
    this.quad.material = material;
    if (!to) { const pr = r.getPixelRatio(); r.setViewport(0, 0, r.domElement.width / pr, r.domElement.height / pr); }
    r.setRenderTarget(to);
    if (to) r.clear(true, false, false);
    r.render(this.quadScene, this.quadCamera);
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const r = this.renderer, m = this.map;
    if (!r || !m || !this.look.enabled || !(this.look.intensity > 0) || dropped(m, 3)) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    const sun = this.sun();
    const c = m.getCenter(), mc = MercatorCoordinate.fromLngLat(c, 0);
    const mm = args.defaultProjectionData.mainMatrix as unknown as ArrayLike<number>;
    const lit = this.look.source === 'lit';
    const sp = sunPointMerc([mc.x, mc.y], mc.meterInMercatorCoordinateUnits(), sun.azimuth, sun.altitude);
    const any = lit ? sunUvAny(mm, sp) : null;
    const uv = lit ? (any ? { ...any, front: true } : { u: 0.5, v: 0.5, front: false }) : toUv(mm, sp);
    this.weight = lit ? (any ? litWeight(sun.altitude) : 0) : godRaysWeight(sun.altitude, uv);
    // "Only the globe": the rays' source and the rays themselves only over the disc's ground.
    const disc = discOf(m);
    this.discOn.value = 0;
    if (disc) {
      const dc = MercatorCoordinate.fromLngLat({ lng: disc.centre[0], lat: disc.centre[1] }, 0);
      const zm = (m.queryTerrainElevation?.({ lng: disc.centre[0], lat: disc.centre[1] }) ?? 0) * dc.meterInMercatorCoordinateUnits();
      const h = discHomographyInverse(mm, [dc.x, dc.y], disc.radius * dc.meterInMercatorCoordinateUnits(), zm);
      if (!h) return;
      this.hinv.value.set(h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], h[8]);
      this.discOn.value = 1;
    }
    // At a cut, until the view's tiles are in, the frame is the empty map (a flat bright fill): no rays and
    // no halo over it (they bleached it to a uniform beige for a second); they come back with the scene.
    // Only after a cut (the centre jumped more than 300 m since the last frame): a ride streams tiles all the time.
    if (this.lastCentre && c.distanceTo({ lng: this.lastCentre[0], lat: this.lastCentre[1] } as never) > 300) this.waitTiles = true;
    this.lastCentre = [c.lng, c.lat];
    if (this.waitTiles && m.areTilesLoaded()) this.waitTiles = false;
    if (this.waitTiles) { this.weight = 0; m.triggerRepaint(); return; }
    // The horizon line under the Sun (the same azimuth at altitude 0), for the mask's sky-only source.
    const hz = toUv(args.defaultProjectionData.mainMatrix as unknown as ArrayLike<number>, sunPointMerc([mc.x, mc.y], mc.meterInMercatorCoordinateUnits(), sun.azimuth, 0));
    this.mask.uniforms.uHorizon.value = hz.front ? hz.v : 0;
    if (this.weight <= 0.001) return;
    this.targets();
    r.resetState();
    // 1. The frame so far (the map's own buffer), then its bright sky round the Sun at the targets' size.
    r.setRenderTarget(null);
    r.copyFramebufferToTexture(this.frame!);
    this.mask.uniforms.uSun.value.set(uv.u, uv.v);
    this.mask.uniforms.uAspect.value = r.domElement.width / Math.max(1, r.domElement.height);
    this.pass(this.mask, this.frame!, this.a!);
    // 2. Three radial passes, each step a sixth of the last (GodRaysShader's filterLen * TAPS^-k).
    const [s1, s2, s3] = passSteps(this.look.length);
    this.gen.uniforms.uSun.value.set(uv.u, uv.v);
    this.gen.uniforms.uStep.value = s1; this.pass(this.gen, this.a!.texture, this.b!);
    this.gen.uniforms.uStep.value = s2; this.pass(this.gen, this.b!.texture, this.a!);
    this.gen.uniforms.uStep.value = s3; this.pass(this.gen, this.a!.texture, this.b!);
    // 3. Added over the frame in the rays' tint, by the weight (the Sun low, in front, on frame).
    this.add.uniforms.uStrength.value = this.look.intensity * this.weight;
    this.add.uniforms.uSun.value.set(uv.u, uv.v);
    this.add.uniforms.uAspect.value = this.mask.uniforms.uAspect.value;
    this.add.uniforms.uHalo.value = lit ? 0 : (this.look.halo ?? 0) * this.weight;
    this.pass(this.add, this.b!.texture, null);
  }
}
