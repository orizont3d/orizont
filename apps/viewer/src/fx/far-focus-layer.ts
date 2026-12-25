// The background's depth of field (fx/far-focus.ts): the frame so far copied, then drawn back blurred by a
// 16-tap disc whose radius grows from the focus line to the top, scaled by the tilt. One copy, one draw call; still.
import * as THREE from 'three';
import type { CustomLayerInterface, Map as MLMap } from 'maplibre-gl';
import { mapRenderer, releaseMapRenderer } from '../three/renderers';
import { smooth } from './step-clock';
import type { FarFocusLook } from './far-focus';

const VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FRAG = /* glsl */ `uniform sampler2D tex; uniform float uFocusY; uniform float uBlur; uniform float uAspect; varying vec2 vUv;
void main() {
  float t = clamp((vUv.y - uFocusY) / max(0.05, 1.0 - uFocusY), 0.0, 1.0);
  float r = uBlur * t * t * (3.0 - 2.0 * t);
  if (r < 0.0004) { gl_FragColor = vec4(texture2D(tex, vUv).rgb, 1.0); return; }
  vec3 acc = vec3(0.0);
  // A golden-angle spiral of 16 taps over the disc (radius in units of the frame's height).
  for (int i = 0; i < 16; i++) {
    float fi = float(i) + 0.5;
    float a = fi * 2.39996;
    float d = sqrt(fi / 16.0) * r;
    acc += texture2D(tex, vUv + vec2(cos(a) * d / uAspect, sin(a) * d)).rgb;
  }
  gl_FragColor = vec4(acc / 16.0, 1.0);
}`;

export class FarFocusLayer implements CustomLayerInterface {
  readonly id = 'look:far-focus';
  readonly type = 'custom' as const;
  readonly renderingMode = '2d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private tex?: THREE.FramebufferTexture;
  private uniforms = { tex: { value: null as THREE.Texture | null }, uFocusY: { value: 0.55 }, uBlur: { value: 0 }, uAspect: { value: 1 } };
  private look: FarFocusLook;
  private zero = new THREE.Vector2(0, 0);
  drawCalls = 1;

  constructor(look: FarFocusLook) {
    this.look = look;
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending }));
    quad.frustumCulled = false;
    this.scene.add(quad);
  }

  setLook(look: FarFocusLook) { this.look = look; this.map?.triggerRepaint(); }
  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) { this.map = map; this.renderer = mapRenderer(map, gl); }
  onRemove() { this.tex?.dispose(); this.tex = undefined; releaseMapRenderer(this.renderer); this.renderer = undefined; }

  render() {
    const m = this.map, r = this.renderer;
    if (!m || !r) return;
    const tilt = smooth((m.getPitch() - this.look.fromPitch) / Math.max(1, this.look.toPitch - this.look.fromPitch));
    if (tilt <= 0) return;
    const c = m.getCanvas();
    if (!this.tex || this.tex.image.width !== c.width || this.tex.image.height !== c.height) {
      this.tex?.dispose();
      this.tex = new THREE.FramebufferTexture(c.width, c.height);
      this.uniforms.tex.value = this.tex;
    }
    this.uniforms.uFocusY.value = this.look.focusY; this.uniforms.uBlur.value = this.look.blur * tilt; this.uniforms.uAspect.value = c.width / c.height;
    r.resetState();
    r.copyFramebufferToTexture(this.tex, this.zero);
    r.render(this.scene, this.camera);
  }
}
