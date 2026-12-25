// The drops on the lens over the map (core/lens-drops.ts): one fullscreen quad over everything, a grid of cells
// in screen space, one drop per cell from its hash (place, radius, a third trickling down on the shared clock), drawn
// as a bright rim, a darker heart and a point of light; the wetness from the real rain. Still under reduced motion.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { nextFrame } from '../map/frame-cap';
import { mapRenderer, releaseMapRenderer } from './renderers';

const VERT = /* glsl */ `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FRAG = /* glsl */ `
uniform float uTime; uniform float uWet; uniform float uCell; uniform vec2 uSize;
float hash(float seed, float k) { return fract(sin(seed * 12.9898 + k * 78.233) * 43758.5453); }
void main() {
  vec2 p = gl_FragCoord.xy / uCell;
  vec2 cell = floor(p);
  float a = 0.0; float light = 0.0;
  // This cell and the one above (a trickling drop crosses the border).
  for (int j = 0; j < 2; j++) {
    vec2 c = cell + vec2(0.0, float(j));
    float seed = c.x * 131.0 + c.y * 7.0 + 1.0;
    // Only as many cells carry a drop as the glass is wet.
    if (hash(seed, 0.0) > uWet) continue;
    bool moving = hash(seed, 3.0) < 0.34;
    float speed = 0.02 + hash(seed, 4.0) * 0.05;
    float y = moving ? fract(hash(seed, 2.0) + uTime * speed) : hash(seed, 2.0);
    vec2 centre = c + vec2(0.2 + hash(seed, 1.0) * 0.6, 1.0 - y);
    float r = 0.08 + hash(seed, 5.0) * 0.16;
    float d = distance(p, centre) / r;
    // A thin bright rim, a darker heart, a point of light up and to the left.
    float rim = smoothstep(1.0, 0.86, d) * smoothstep(0.62, 0.86, d);
    float heart = smoothstep(0.75, 0.0, d) * 0.35;
    float spec = smoothstep(0.32, 0.0, distance(p, centre + vec2(-0.3, 0.3) * r) / r);
    a += rim * 0.55 + heart * 0.6;
    light += rim * 0.75 + spec * 0.9;
    // The trickle's trail: a faint wet streak above a moving drop.
    if (moving) { float trail = smoothstep(r * 0.5, 0.0, abs(p.x - centre.x)) * step(centre.y, p.y) * smoothstep(1.0, 0.0, (p.y - centre.y) / (r * 6.0)); a += trail * 0.12; }
  }
  a = min(a, 0.85) * step(0.001, uWet);
  gl_FragColor = vec4(vec3(0.02, 0.03, 0.05) * a + vec3(0.9, 0.95, 1.0) * light * 0.55 * step(0.001, uWet), a);
}`;

export class LensDropsLayer implements CustomLayerInterface {
  readonly id = 'three:lens-drops';
  readonly type = 'custom' as const;
  readonly renderingMode = '2d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private uniforms = { uTime: { value: 0 }, uWet: { value: 0 }, uCell: { value: 90 }, uSize: { value: new THREE.Vector2() } };
  private still = prefersReducedMotion();
  private quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

  constructor(wet: number, size: number) {
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthTest: false, depthWrite: false }));
    quad.frustumCulled = false;
    this.quad = quad;
    this.scene.add(quad);
    this.set(wet, size);
  }

  set(wet: number, size: number) { this.uniforms.uWet.value = wet; this.uniforms.uCell.value = 90 * size; this.map?.triggerRepaint(); }
  get wet() { return this.uniforms.uWet.value; }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) { this.map = map; this.renderer = mapRenderer(map, gl); }
  // The quad's buffer and program are freed on the shared renderer, which outlives the layer; the same layer added
  // again (after a style change) has them made again on its first draw.
  onRemove() { this.quad.geometry.dispose(); this.quad.material.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, _args: CustomRenderMethodInput) {
    const m = this.map, r = this.renderer;
    if (!m || !r || this.uniforms.uWet.value <= 0) return;
    const c = m.getCanvas();
    this.uniforms.uSize.value.set(c.width, c.height);
    this.uniforms.uTime.value = this.still ? 0 : animSeconds();
    r.resetState();
    r.setViewport(0, 0, c.width, c.height);
    r.render(this.scene, this.camera);
    if (!this.still) nextFrame(m);
  }
}
