// The lens and film pass (fx/film-lens.ts): the frame so far copied to a texture, then drawn back through
// the fringe and the grain with one fullscreen quad. Last of the map's layers. Cost: one copy and one draw call.
import * as THREE from 'three';
import type { CustomLayerInterface, Map as MLMap } from 'maplibre-gl';
import { animSeconds } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { mapRenderer, releaseMapRenderer } from '../three/renderers';
import { grainFrame, type FilmLensLook } from './film-lens';

const VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FRAG = /* glsl */ `uniform sampler2D tex; uniform float uFringe; uniform float uGrain; uniform float uSeed; varying vec2 vUv;
float hash(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
void main() {
  vec2 d = vUv - 0.5; float r2 = dot(d, d) / 0.5;
  vec2 o = d * uFringe * r2 * 2.0;
  vec3 c = vec3(texture2D(tex, vUv + o).r, texture2D(tex, vUv).g, texture2D(tex, vUv - o).b);
  float n = hash(gl_FragCoord.xy + uSeed * 17.0) - 0.5;
  // Grain stronger in the mid-tones, as film's.
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c += n * uGrain * (0.35 + 0.65 * 4.0 * l * (1.0 - l));
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

export class FilmLensLayer implements CustomLayerInterface {
  readonly id = 'look:film-lens';
  readonly type = 'custom' as const;
  readonly renderingMode = '2d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private tex?: THREE.FramebufferTexture;
  private uniforms = { tex: { value: null as THREE.Texture | null }, uFringe: { value: 0.004 }, uGrain: { value: 0.06 }, uSeed: { value: 0 } };
  private look: FilmLensLook;
  private still = prefersReducedMotion();
  private zero = new THREE.Vector2(0, 0);
  drawCalls = 1;

  constructor(look: FilmLensLook) {
    this.look = look;
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending }));
    quad.frustumCulled = false;
    this.scene.add(quad);
    this.setLook(look);
  }

  setLook(look: FilmLensLook) { this.look = look; this.uniforms.uFringe.value = look.fringe; this.uniforms.uGrain.value = look.grain; this.map?.triggerRepaint(); }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) { this.map = map; this.renderer = mapRenderer(map, gl); }
  onRemove() { this.tex?.dispose(); this.tex = undefined; releaseMapRenderer(this.renderer); this.renderer = undefined; }

  render() {
    const m = this.map, r = this.renderer;
    if (!m || !r) return;
    const c = m.getCanvas();
    if (!this.tex || this.tex.image.width !== c.width || this.tex.image.height !== c.height) {
      this.tex?.dispose();
      this.tex = new THREE.FramebufferTexture(c.width, c.height);
      this.uniforms.tex.value = this.tex;
    }
    r.resetState();
    r.copyFramebufferToTexture(this.tex, this.zero);
    this.uniforms.uSeed.value = grainFrame(this.look, animSeconds(), this.still) % 997;
    r.render(this.scene, this.camera);
    // The grain moves: keep drawing while it does (not under reduced motion).
    if (!this.still && this.look.grain > 0) m.triggerRepaint();
  }
}
