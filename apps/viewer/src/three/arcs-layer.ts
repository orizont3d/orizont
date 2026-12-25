// Arcs with a travelling bright head: each route's great-circle line raised into an arc (arcHeightM), drawn as a
// ribbon of screen-space width; a bright head runs along it on the shared clock (headAt), with a fading tail. One
// time uniform per frame; in a clip the clock is the frame's.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds } from '../core/anim-clock';
import { arcHeightM, arcWidth, phaseOf, type ArcsLook } from '../core/arcs';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { prefersReducedMotion } from '../core/motion';

export interface ArcRoute { id: string; km: number; passengers: number | null; coords: [number, number][] }

const VERT = /* glsl */ `
attribute vec3 aOther;
attribute float aSide;
attribute float aT;        // 0..1 along the arc
attribute float aWidth;    // px
attribute float aDur;      // seconds per crossing
attribute float aPhase;
uniform vec2 uResolution;
uniform float uTime;
varying float vT;
varying float vHead;
varying float vSide;
void main() {
  vec4 p0 = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  vec4 p1 = projectionMatrix * modelViewMatrix * vec4(aOther, 1.0);
  vec2 dir = (p1.xy / p1.w - p0.xy / p0.w) * uResolution;
  float len = length(dir);
  dir = len > 1e-4 ? dir / len : vec2(1.0, 0.0);
  vec2 n = vec2(-dir.y, dir.x);
  p0.xy += n * aSide * (aWidth / uResolution) * p0.w;
  vT = aT; vSide = aSide;
  vHead = fract(uTime / aDur + aPhase);
  gl_Position = p0;
}`;
const FRAG = /* glsl */ `
uniform float uTail;
uniform float uBase;
uniform vec3 uColor;
uniform vec3 uHead;
varying float vT;
varying float vHead;
varying float vSide;
void main() {
  float behind = vHead - vT;                     // >0 behind the head
  float tail = behind >= 0.0 && behind <= uTail ? pow(1.0 - behind / uTail, 2.0) : 0.0;
  float edge = 1.0 - smoothstep(0.5, 1.0, abs(vSide));
  float a = clamp(uBase + tail, 0.0, 1.0) * edge;
  if (a < 0.01) discard;
  vec3 c = mix(uColor, uHead, tail);
  gl_FragColor = vec4(c * a, a);
}`;

export class ArcsLayer implements CustomLayerInterface {
  readonly id = 'three:arcs';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private mesh?: THREE.Mesh;
  private origin = new THREE.Matrix4();
  private centre: [number, number];
  private routes: ArcRoute[] = [];
  private look: ArcsLook;
  private uniforms = { uResolution: { value: new THREE.Vector2(1920, 1080) }, uTime: { value: 0 }, uTail: { value: 0.18 }, uBase: { value: 0.35 }, uColor: { value: new THREE.Color() }, uHead: { value: new THREE.Color() } };
  private material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false, depthTest: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide });
  private colors: { arc: string; head: string };
  // Reduced motion: the heads stand still (half-way), and the layer does not keep the map redrawing.
  private still = prefersReducedMotion();

  constructor(centre: [number, number], look: ArcsLook, colors: { arc: string; head: string }) {
    this.centre = centre; this.look = look; this.colors = colors;
    this.apply();
  }

  setRoutes(routes: ArcRoute[]) { this.routes = routes; this.build(); }

  setLook(look: ArcsLook, colors: { arc: string; head: string }) {
    const rebuild = look.height !== this.look.height || look.width !== this.look.width || look.period !== this.look.period;
    this.look = look; this.colors = colors;
    this.apply();
    if (rebuild) this.build();
    this.map?.triggerRepaint();
  }

  private apply() {
    this.uniforms.uTail.value = this.look.tail; this.uniforms.uBase.value = this.look.base;
    this.uniforms.uColor.value.set(this.look.color || this.colors.arc); this.uniforms.uHead.value.set(this.look.headColor || this.colors.head);
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    this.build();
  }

  onRemove() { this.mesh?.geometry.dispose(); this.material.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  private build() {
    const toLocal = localFrame(this.centre, this.origin);
    const max = Math.max(1, ...this.routes.map((r) => r.passengers ?? 0));
    const pos: number[] = [], other: number[] = [], side: number[] = [], tt: number[] = [], width: number[] = [], dur: number[] = [], phase: number[] = [];
    for (const r of this.routes) {
      const n = r.coords.length;
      if (n < 2) continue;
      // Heights in local metres at the place's scale: a Mercator metre grows away from the equator, so the arc's
      // height uses the same local scale as its ground (close enough at European distances).
      const pts = r.coords.map(([lng, lat], i) => { const [x, y] = toLocal(lng, lat); return { x, y, z: arcHeightM(i / (n - 1), r.km, this.look.height), t: i / (n - 1) }; });
      const w = arcWidth(r.passengers, max, this.look.width), d = Math.max(0.5, this.look.period * Math.max(0.2, r.km / 1000)), ph = phaseOf(r.id);
      for (let i = 0; i < n - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const quad: [typeof a, typeof b, number][] = [[a, b, -1], [a, b, 1], [b, a, 1], [a, b, -1], [b, a, 1], [b, a, -1]];
        for (const [p, q, s] of quad) { pos.push(p.x, p.y, p.z); other.push(q.x, q.y, q.z); side.push(p === a ? s : -s); tt.push(p.t); width.push(w); dur.push(d); phase.push(ph); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('aOther', new THREE.BufferAttribute(new Float32Array(other), 3));
    g.setAttribute('aSide', new THREE.BufferAttribute(new Float32Array(side), 1));
    g.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(tt), 1));
    g.setAttribute('aWidth', new THREE.BufferAttribute(new Float32Array(width), 1));
    g.setAttribute('aDur', new THREE.BufferAttribute(new Float32Array(dur), 1));
    g.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array(phase), 1));
    if (this.mesh) { this.mesh.geometry.dispose(); this.mesh.geometry = g; }
    else { this.mesh = new THREE.Mesh(g, this.material); this.mesh.frustumCulled = false; this.scene.add(this.mesh); }
    this.map?.triggerRepaint();
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.mesh || !this.routes.length) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    this.uniforms.uResolution.value.set(this.renderer.domElement.width, this.renderer.domElement.height);
    this.uniforms.uTime.value = this.still ? 0 : animSeconds();
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
    if (!this.still) this.map?.triggerRepaint();
  }
}
