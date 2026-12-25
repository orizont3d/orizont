// Particles (motes, leaves, birds, people, drops, the gathering hectares) in the map's WebGL context, one draw call
// per effect. The effect's `fill` writes each point's place (local metres around the anchor, z over the ground
// there), size in metres, spin and colour for the time and the park's stage, and returns how many to draw. The
// point's size on screen follows its size in metres (projected), clamped to 1..64 px; its shape is drawn in the
// fragment shader (glow, dot, leaf, bird, drop, glyph), so no texture is loaded. Clock: the export's frame time
// while exporting, time 0 (still) under reduced motion.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds } from '../core/anim-clock';
import { parkGrowNow } from '../core/park-grow';
import { prefersReducedMotion } from '../core/motion';
import { stageOf, type Stage } from '../core/park-fx-common';
import { drawLayer, localFrame, type ToLocal } from './layer-camera';
import { nextFrame } from '../map/frame-cap';
import { mapRenderer, releaseMapRenderer } from './renderers';

export type PointShape = 'glow' | 'dot' | 'leaf' | 'bird' | 'drop' | 'glyph';
const SHAPES: Record<PointShape, number> = { glow: 0, dot: 1, leaf: 2, bird: 3, drop: 4, glyph: 5 };
export interface PointsOut { pos: Float32Array; size: Float32Array; spin: Float32Array; col: Float32Array }
/** Writes point i: pos[i*3..] x, y, z (m), size[i] (m), spin[i] (radians), col[i*4..] r, g, b, a; returns the count. */
export type PointsFill = (t: number, stage: Stage, out: PointsOut, toLocal: ToLocal) => number;

export class FxPointsLayer implements CustomLayerInterface {
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  readonly id: string;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private geo = new THREE.BufferGeometry();
  private points: THREE.Points;
  private out: PointsOut;
  private toLocal?: ToLocal;
  private vh = { value: 1000 };
  private ground = { value: 0 };
  private still = prefersReducedMotion();
  fill: PointsFill;
  readonly anchor: [number, number];

  private absolute: boolean;

  /** `absolute`: the fill's z is metres above sea level (sampled by the effect), not over the ground at the anchor. */
  constructor(id: string, anchor: [number, number], max: number, shape: PointShape, fill: PointsFill, opts: { additive?: boolean; absolute?: boolean } = {}) {
    const additive = !!opts.additive;
    this.id = id; this.anchor = anchor; this.fill = fill; this.absolute = !!opts.absolute;
    this.out = { pos: new Float32Array(max * 3), size: new Float32Array(max), spin: new Float32Array(max), col: new Float32Array(max * 4) };
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.out.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('size', new THREE.BufferAttribute(this.out.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('spin', new THREE.BufferAttribute(this.out.spin, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('col', new THREE.BufferAttribute(this.out.col, 4).setUsage(THREE.DynamicDrawUsage));
    this.geo.setDrawRange(0, 0);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: true,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uVh: this.vh, uGround: this.ground, uShape: { value: SHAPES[shape] } },
      vertexShader: /* glsl */ `
        attribute float size; attribute float spin; attribute vec4 col; uniform float uVh; uniform float uGround;
        varying vec4 vC; varying float vSpin;
        vec2 ndc(vec3 p) { vec4 c = projectionMatrix * modelViewMatrix * vec4(p, 1.0); return c.xy / c.w; }
        void main() {
          vec3 p = vec3(position.xy, uGround + position.z);
          vec4 c = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          vec2 o = c.xy / c.w;
          float l = max(max(length(ndc(p + vec3(size, 0.0, 0.0)) - o), length(ndc(p + vec3(0.0, size, 0.0)) - o)), length(ndc(p + vec3(0.0, 0.0, size)) - o));
          gl_PointSize = clamp(l * 0.5 * uVh, 1.0, 64.0);
          gl_Position = c; vC = col; vSpin = spin;
        }`,
      fragmentShader: /* glsl */ `
        uniform int uShape; varying vec4 vC; varying float vSpin;
        void main() {
          vec2 q = gl_PointCoord * 2.0 - 1.0;
          float cs = cos(vSpin), sn = sin(vSpin);
          vec2 r = vec2(cs * q.x - sn * q.y, sn * q.x + cs * q.y);
          float a;
          if (uShape == 0) { float d = length(q); a = pow(max(0.0, 1.0 - d), 2.2); }
          else if (uShape == 1) { a = 1.0 - smoothstep(0.75, 1.0, length(q)); }
          else if (uShape == 2) { a = 1.0 - smoothstep(0.85, 1.0, length(vec2(r.x * 0.55, r.y * 1.25))); }
          else if (uShape == 3) { float y = r.y + 0.35 - abs(r.x) * 0.7; a = (1.0 - smoothstep(0.08, 0.2, abs(y))) * step(abs(r.x), 0.95); }
          else if (uShape == 4) { a = 1.0 - smoothstep(0.8, 1.0, length(vec2(r.x * 1.6, r.y * 0.8))); }
          // A technical glyph: a ring when spin < 3, a cross otherwise (spin - 3 turns it).
          else if (vSpin < 3.0) { float d = length(q); a = 1.0 - smoothstep(0.06, 0.14, abs(d - 0.7)); }
          else { float cc = cos(vSpin - 3.0), ss = sin(vSpin - 3.0); vec2 w = vec2(cc * q.x - ss * q.y, ss * q.x + cc * q.y); a = (1.0 - smoothstep(0.06, 0.14, min(abs(w.x), abs(w.y)))) * step(max(abs(w.x), abs(w.y)), 0.8); }
          if (a < 0.02) discard;
          gl_FragColor = vec4(vC.rgb, vC.a * a);
        }`,
    });
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
    this.scene.add(this.points);
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map; this.renderer = mapRenderer(map, gl);
    this.toLocal = localFrame({ lng: this.anchor[0], lat: this.anchor[1] }, this.origin);
  }
  onRemove() { this.geo.dispose(); (this.points.material as THREE.Material).dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; this.map = undefined; }

  render(gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.toLocal) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    const n = this.fill(this.still ? 0 : animSeconds(), stageOf(parkGrowNow()), this.out, this.toLocal);
    if (n <= 0) return;
    if (!this.still) nextFrame(this.map);
    this.geo.setDrawRange(0, n);
    for (const k of ['position', 'size', 'spin', 'col']) (this.geo.getAttribute(k) as THREE.BufferAttribute).needsUpdate = true;
    this.vh.value = gl.drawingBufferHeight;
    this.ground.value = this.absolute ? 0 : this.map?.queryTerrainElevation?.(this.anchor) ?? 0;
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
