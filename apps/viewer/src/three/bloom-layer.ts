// Selective bloom in the map's own WebGL context (M5, B1). The Three layers that draw lights register their scene and
// origin here and put their light meshes on layer 1. Each frame, in `prerender`, this layer draws those meshes (and
// only those) into a half-resolution target with the map's projection, keeps what is brighter than the threshold,
// blurs it in two separable passes, and in `render` adds the result over the map with a fullscreen quad. The map's
// depth is not available offscreen, so a light behind a building still glows a little through it (the threshold and
// the painted glow of the windows keep that small).
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { blurStep, gaussianKernel, type Bloom } from '../core/bloom';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { dropped } from '../map/quality';

export const BLOOM_LAYER = 1;
/** The layer mask of the bloom camera: a material can tell the bloom pass from the normal one in onBeforeRender. */
export const BLOOM_MASK = 1 << BLOOM_LAYER;

export interface BloomSource { scene: THREE.Scene; origin: THREE.Matrix4 }
/** The scenes with light meshes on layer 1 (registered by the city and vehicle layers while they are on the map). */
export const bloomSources = new Set<BloomSource>();

const QUAD_VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const BRIGHT_FRAG = /* glsl */ `uniform sampler2D tex; uniform float uThreshold; varying vec2 vUv;
void main() { vec4 c = texture2D(tex, vUv); float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)); float k = smoothstep(uThreshold, uThreshold + 0.25, l); gl_FragColor = vec4(c.rgb * k, 1.0); }`;
const BLUR_FRAG = (taps: number) => /* glsl */ `uniform sampler2D tex; uniform vec2 uDir; uniform float uWeights[${taps}]; varying vec2 vUv;
void main() { vec3 c = texture2D(tex, vUv).rgb * uWeights[0];
  for (int i = 1; i < ${taps}; i++) { vec2 o = uDir * float(i); c += (texture2D(tex, vUv + o).rgb + texture2D(tex, vUv - o).rgb) * uWeights[i]; }
  gl_FragColor = vec4(c, 1.0); }`;
const KAWASE_DOWN = /* glsl */ `uniform sampler2D tex; uniform vec2 uTexel; varying vec2 vUv;
void main() { vec2 h = uTexel * 0.5;
  vec3 c = texture2D(tex, vUv).rgb * 4.0 + texture2D(tex, vUv - h).rgb + texture2D(tex, vUv + h).rgb + texture2D(tex, vUv + vec2(h.x, -h.y)).rgb + texture2D(tex, vUv - vec2(h.x, -h.y)).rgb;
  gl_FragColor = vec4(c / 8.0, 1.0); }`;
const KAWASE_UP = /* glsl */ `uniform sampler2D tex; uniform vec2 uTexel; varying vec2 vUv;
void main() { vec2 h = uTexel * 0.5;
  vec3 c = texture2D(tex, vUv + vec2(-h.x * 2.0, 0.0)).rgb + texture2D(tex, vUv + vec2(h.x * 2.0, 0.0)).rgb + texture2D(tex, vUv + vec2(0.0, -h.y * 2.0)).rgb + texture2D(tex, vUv + vec2(0.0, h.y * 2.0)).rgb
    + (texture2D(tex, vUv + vec2(-h.x, h.y)).rgb + texture2D(tex, vUv + vec2(h.x, h.y)).rgb + texture2D(tex, vUv + vec2(h.x, -h.y)).rgb + texture2D(tex, vUv + vec2(-h.x, -h.y)).rgb) * 2.0;
  gl_FragColor = vec4(c / 12.0, 1.0); }`;
const ADD_FRAG = /* glsl */ `uniform sampler2D tex; uniform float uStrength; varying vec2 vUv; void main() { vec3 c = texture2D(tex, vUv).rgb * uStrength; gl_FragColor = vec4(c, 0.0); }`;

export class BloomLayer implements CustomLayerInterface {
  readonly id = 'three:bloom';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private camera = new THREE.Camera();
  private quadScene = new THREE.Scene();
  private quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad: THREE.Mesh;
  private lights?: THREE.WebGLRenderTarget;
  private pingA?: THREE.WebGLRenderTarget;
  private pingB?: THREE.WebGLRenderTarget;
  private bright: THREE.ShaderMaterial;
  private blur: THREE.ShaderMaterial;
  private add: THREE.ShaderMaterial;
  private kDown = new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader: KAWASE_DOWN, uniforms: { tex: { value: null }, uTexel: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false });
  private kUp = new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader: KAWASE_UP, uniforms: { tex: { value: null }, uTexel: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false });
  private chain: THREE.WebGLRenderTarget[] = [];
  private taps = 5;
  private look: Bloom;

  constructor(look: Bloom) {
    this.look = look;
    this.camera.layers.set(BLOOM_LAYER);
    this.bright = new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader: BRIGHT_FRAG, uniforms: { tex: { value: null }, uThreshold: { value: look.threshold } }, depthTest: false, depthWrite: false });
    this.blur = new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader: BLUR_FRAG(this.taps), uniforms: { tex: { value: null }, uDir: { value: new THREE.Vector2() }, uWeights: { value: gaussianKernel(this.taps * 2 - 1) } }, depthTest: false, depthWrite: false });
    this.add = new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader: ADD_FRAG, uniforms: { tex: { value: null }, uStrength: { value: look.strength } }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.bright);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }

  setLook(look: Bloom) {
    this.look = look;
    this.bright.uniforms.uThreshold.value = look.threshold;
    this.add.uniforms.uStrength.value = look.strength;
    this.targets(true);
    this.map?.triggerRepaint();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl, false);
  }

  onRemove() {
    for (const t of [this.lights, this.pingA, this.pingB, ...this.chain]) t?.dispose();
    this.lights = this.pingA = this.pingB = undefined; this.chain = [];
    this.bright.dispose(); this.blur.dispose(); this.add.dispose(); this.kDown.dispose(); this.kUp.dispose(); this.quad.geometry.dispose();
    releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  /** The offscreen targets at the drawing buffer's size times the resolution token (remade when either changes). */
  private targets(force = false) {
    const r = this.renderer; if (!r) return;
    const w = Math.max(1, Math.round(r.domElement.width * this.look.resolution)), h = Math.max(1, Math.round(r.domElement.height * this.look.resolution));
    if (!force && this.lights && this.lights.width === w && this.lights.height === h) return;
    for (const t of [this.lights, this.pingA, this.pingB, ...this.chain]) t?.dispose();
    const opts = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, type: THREE.HalfFloatType };
    this.lights = new THREE.WebGLRenderTarget(w, h, { ...opts, depthBuffer: true });
    this.pingA = new THREE.WebGLRenderTarget(w, h, opts);
    this.pingB = new THREE.WebGLRenderTarget(w, h, opts);
    // The Kawase chain: halves, quarters, eighths of the bloom target.
    this.chain = [2, 4, 8].map((d) => new THREE.WebGLRenderTarget(Math.max(1, Math.round(w / d)), Math.max(1, Math.round(h / d)), opts));
  }

  private pass(material: THREE.ShaderMaterial, from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget | null) {
    const r = this.renderer!;
    material.uniforms.tex.value = from.texture;
    this.quad.material = material;
    // Onto the map's own buffer, the viewport is read from the canvas at this frame (an export, a resize or the
    // quality governor change its size), never the renderer's stale one; a target carries its own.
    if (!to) { const pr = r.getPixelRatio(); r.setViewport(0, 0, r.domElement.width / pr, r.domElement.height / pr); }
    r.setRenderTarget(to);
    if (to) r.clear(true, false, false);
    r.render(this.quadScene, this.quadCamera);
  }

  prerender(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const r = this.renderer;
    if (!r || !this.look.enabled || !bloomSources.size || dropped(this.map, 3)) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    this.targets();
    const lights = this.lights!, a = this.pingA!, b = this.pingB!;
    r.resetState();
    // 1. The light meshes alone, with the map's projection per source (each has its own origin), into one target.
    const vp = new THREE.Matrix4().fromArray(Array.from(args.defaultProjectionData.mainMatrix as unknown as ArrayLike<number>));
    r.setRenderTarget(lights);
    r.setClearColor(0x000000, 0);
    r.clear(true, true, false);
    for (const s of bloomSources) {
      this.camera.projectionMatrix.copy(vp.clone().multiply(s.origin));
      this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
      r.render(s.scene, this.camera);
    }
    // 2. Bright pass, then the blur: on a weak device (quality level 1-2) the cheap Dual Kawase down and up the chain,
    // otherwise the separable Gaussian in two directions (the radius sets the texel step).
    this.pass(this.bright, lights, a);
    if (dropped(this.map, 1)) {
      let from = a;
      for (const t of this.chain) { this.kDown.uniforms.uTexel.value.set(1 / from.width, 1 / from.height); this.pass(this.kDown, from, t); from = t; }
      for (const t of [...this.chain.slice(0, -1).reverse(), a]) { this.kUp.uniforms.uTexel.value.set(1 / from.width, 1 / from.height); this.pass(this.kUp, from, t); from = t; }
      r.setRenderTarget(null);
      return;
    }
    const step = blurStep(this.look.radius, lights.width);
    this.blur.uniforms.uDir.value.set(step, 0); this.pass(this.blur, a, b);
    this.blur.uniforms.uDir.value.set(0, step * (lights.width / lights.height)); this.pass(this.blur, b, a);
    r.setRenderTarget(null);
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const r = this.renderer;
    if (!r || !this.look.enabled || !this.pingA || !bloomSources.size || dropped(this.map, 3)) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    r.resetState();
    // 3. Added over what the map drew (premultiplied, depth off), under the labels.
    this.pass(this.add, this.pingA, null);
  }
}
