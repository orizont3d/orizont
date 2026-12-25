// Rings flat on the ground (pulses, waves, ripples) in the map's WebGL context, one instanced draw call for all of
// them. The effect gives a `fill` that writes each ring's centre (local metres around the anchor), radius, width and
// colour for the time and the park's stage, and returns how many to draw; zero draws nothing. The clock is the
// export's frame time while exporting; still (time 0) under reduced motion.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds } from '../core/anim-clock';
import { parkGrowNow } from '../core/park-grow';
import { prefersReducedMotion } from '../core/motion';
import { stageOf, type Stage } from '../core/park-fx-common';
import { drawLayer, localFrame, type ToLocal } from './layer-camera';
import { nextFrame } from '../map/frame-cap';
import { mapRenderer, releaseMapRenderer } from './renderers';

const SEG = 72;
export interface RingsOut { ring: Float32Array; col: Float32Array; z: Float32Array }
/** Writes ring i as ring[i*4..] = x, y, radius, width (m), col[i*4..] = r, g, b, a and z[i] (m over the ground at the
 *  anchor, or above sea level with `absolute`); returns the count drawn. */
export type RingsFill = (t: number, stage: Stage, out: RingsOut, toLocal: ToLocal) => number;

export class FxRingsLayer implements CustomLayerInterface {
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  readonly id: string;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private mesh: THREE.Mesh;
  private geo: THREE.InstancedBufferGeometry;
  private out: RingsOut;
  private toLocal?: ToLocal;
  private z = { value: 0 };
  private still = prefersReducedMotion();
  fill: RingsFill;
  readonly anchor: [number, number];

  private absolute: boolean;

  constructor(id: string, anchor: [number, number], max: number, fill: RingsFill, opts: { additive?: boolean; absolute?: boolean } = {}) {
    const additive = opts.additive ?? true;
    this.id = id; this.anchor = anchor; this.fill = fill; this.absolute = !!opts.absolute;
    const g = new THREE.InstancedBufferGeometry();
    const pos: number[] = [], a: number[] = [], s: number[] = [], idx: number[] = [];
    for (let i = 0; i <= SEG; i++) for (const side of [0, 1]) { pos.push(0, 0, 0); a.push((i / SEG) * Math.PI * 2); s.push(side); }
    for (let i = 0; i < SEG; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('ang', new THREE.Float32BufferAttribute(a, 1));
    g.setAttribute('side', new THREE.Float32BufferAttribute(s, 1));
    g.setIndex(idx);
    this.out = { ring: new Float32Array(max * 4), col: new Float32Array(max * 4), z: new Float32Array(max) };
    g.setAttribute('ring', new THREE.InstancedBufferAttribute(this.out.ring, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('col', new THREE.InstancedBufferAttribute(this.out.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('rz', new THREE.InstancedBufferAttribute(this.out.z, 1).setUsage(THREE.DynamicDrawUsage));
    g.instanceCount = 0;
    this.geo = g;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uZ: this.z },
      vertexShader: /* glsl */ `
        attribute float ang; attribute float side; attribute vec4 ring; attribute vec4 col; attribute float rz; uniform float uZ;
        varying vec4 vC; varying float vS;
        void main() {
          float r = max(0.0, ring.z + (side - 0.5) * ring.w);
          vec3 p = vec3(ring.xy + vec2(cos(ang), sin(ang)) * r, uZ + rz + 0.6);
          vC = col; vS = side;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec4 vC; varying float vS;
        void main() { float e = 1.0 - abs(vS - 0.5) * 2.0; gl_FragColor = vec4(vC.rgb, vC.a * (0.35 + 0.65 * e)); }`,
    });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map; this.renderer = mapRenderer(map, gl);
    this.toLocal = localFrame({ lng: this.anchor[0], lat: this.anchor[1] }, this.origin);
  }
  onRemove() { this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; this.map = undefined; }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.toLocal) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    const n = this.fill(this.still ? 0 : animSeconds(), stageOf(parkGrowNow()), this.out, this.toLocal);
    if (n <= 0) return;
    if (!this.still) nextFrame(this.map);
    this.geo.instanceCount = n;
    (this.geo.getAttribute('ring') as THREE.InstancedBufferAttribute).needsUpdate = true;
    (this.geo.getAttribute('col') as THREE.InstancedBufferAttribute).needsUpdate = true;
    (this.geo.getAttribute('rz') as THREE.InstancedBufferAttribute).needsUpdate = true;
    this.z.value = this.absolute ? 0 : this.map?.queryTerrainElevation?.(this.anchor) ?? this.z.value;
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
