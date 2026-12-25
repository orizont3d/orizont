// The UV lamp over the map (core/uv-lamp.ts): one fullscreen quad after the modules' layers, darkening what
// lies outside the lamp's circle and tinting what lies inside, so the hidden waters (the dotted lines of the water
// module) come out under it. The lamp is the pointer's place over the map, the centre otherwise and in the export,
// where the radius breathes on the frame's clock; under reduced motion it is still.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds, exporting } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { lampRadius, type UvLampLook } from '../core/uv-lamp';
import { nextFrame } from '../map/frame-cap';
import { mapRenderer, releaseMapRenderer } from './renderers';

const VERT = /* glsl */ `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FRAG = /* glsl */ `
uniform vec2 uLamp; uniform float uRadius; uniform float uDark; uniform vec3 uTint;
void main() {
  float d = distance(gl_FragCoord.xy, uLamp);
  // Inside: a violet veil that leaves the lines readable; the edge softens over the last third; outside: dark.
  float inside = 1.0 - smoothstep(uRadius * 0.66, uRadius, d);
  vec3 colour = mix(vec3(0.0), uTint, inside);
  float alpha = mix(uDark, 0.22, inside);
  gl_FragColor = vec4(colour * alpha, alpha);
}`;

export class UvLampLayer implements CustomLayerInterface {
  readonly id = 'three:uv-lamp';
  readonly type = 'custom' as const;
  readonly renderingMode = '2d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private uniforms = { uLamp: { value: new THREE.Vector2() }, uRadius: { value: 220 }, uDark: { value: 0.82 }, uTint: { value: new THREE.Color('#7c4dff') } };
  private look: UvLampLook;
  private pointer: [number, number] | null = null;
  private still = prefersReducedMotion();
  private quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

  constructor(look: UvLampLook) {
    this.look = look;
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthTest: false, depthWrite: false }));
    quad.frustumCulled = false;
    this.quad = quad;
    this.scene.add(quad);
    this.setLook(look);
  }

  setLook(look: UvLampLook) { this.look = look; this.uniforms.uDark.value = look.dark; this.uniforms.uTint.value.set(look.tint); this.map?.triggerRepaint(); }

  private move = (e: { point: { x: number; y: number } }) => { this.pointer = [e.point.x, e.point.y]; this.map?.triggerRepaint(); };
  private leave = () => { this.pointer = null; this.map?.triggerRepaint(); };

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map; this.renderer = mapRenderer(map, gl);
    map.on('mousemove', this.move); map.getCanvas().addEventListener('mouseleave', this.leave);
  }
  // The quad's buffer and program are freed on the shared renderer, which outlives the layer; the same layer added
  // again (after a style change) has them made again on its first draw.
  onRemove() {
    this.map?.off('mousemove', this.move); this.map?.getCanvas().removeEventListener('mouseleave', this.leave);
    this.quad.geometry.dispose(); this.quad.material.dispose();
    releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, _args: CustomRenderMethodInput) {
    const m = this.map, r = this.renderer;
    if (!m || !r) return;
    const ratio = m.getPixelRatio(), c = m.getCanvas();
    const w = c.width, h = c.height;
    const at = this.pointer && !exporting() ? this.pointer : [c.clientWidth / 2, c.clientHeight / 2];
    this.uniforms.uLamp.value.set(at[0] * ratio, h - at[1] * ratio);
    const t = this.still ? 0 : animSeconds();
    this.uniforms.uRadius.value = lampRadius(t, this.look) * ratio;
    r.resetState();
    r.setViewport(0, 0, w, h);
    r.render(this.scene, this.camera);
    if (!this.still && this.look.breath > 0) nextFrame(m);
  }
}
