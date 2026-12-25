// The flock is stepped at a fixed 1/30 s on the export clock (animSeconds; live from the layer's start), the predator
// (the cursor) only live. Reduced motion: the flock stands at its start, wings still (an export still flies).
import * as THREE from 'three';
import { gpuTime } from './gpu-timer';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap, MapMouseEvent } from 'maplibre-gl';
import { animSeconds, exporting } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { createFlock, flockAt, mulberry32, type Anchor, type CrowsLook, type Flock } from '../core/crows';
import { drawLayer, localFrame, type ToLocal } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

const VERT = /* glsl */ `
attribute float aWing;
attribute float aPhase;
uniform float uTime;
uniform float uHz;
void main() {
  vec3 p = position;
  // The wing tips (aWing = 1) rise and fall; the body (0) does not.
  float beat = sin(6.28318530718 * (uHz * uTime + aPhase));
  // the tips rise and fall, and fold in a little at the top of the beat
  p.y += aWing * 0.35 * beat;
  p.x *= 1.0 - 0.12 * aWing * max(beat, 0.0);
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
}`;
const FRAG = /* glsl */ `
uniform vec3 uColor;
void main() { gl_FragColor = vec4(uColor, 1.0); }`;

/** A bird one unit across, flying along +z (lookAt's forward), wings in x, up in y: a rook's silhouette from above, two
 *  jointed wings (the root, the elbow, the tip: the tips beat the most), a tapering body, a head and a wedge tail
 *  ("mai realiste"; the beat is the vertex shader's, the same for every bird with its own phase). */
export function birdTriangles(): { v: number[]; wing: number[] } {
  const v: number[] = [], w: number[] = [];
  const tri = (a: [number, number, number, number], b: [number, number, number, number], c: [number, number, number, number]) => { for (const p of [a, b, c]) { v.push(p[0], p[1], p[2]); w.push(p[3]); } };
  for (const side of [-1, 1]) {
    const rootF: [number, number, number, number] = [0, 0, 0.14, 0], rootB: [number, number, number, number] = [0, 0, -0.2, 0];
    const elbF: [number, number, number, number] = [side * 0.2, 0, 0.12, 0.45], elbB: [number, number, number, number] = [side * 0.22, 0, -0.2, 0.45];
    const tipF: [number, number, number, number] = [side * 0.5, 0, 0.0, 1], tipB: [number, number, number, number] = [side * 0.46, 0, -0.2, 1];
    // the winding does not matter (DoubleSide)
    tri(rootF, elbF, rootB); tri(rootB, elbF, elbB); tri(elbF, tipF, elbB); tri(elbB, tipF, tipB);
  }
  // body: neck to tail, a head in front, a wedge tail behind
  const head: [number, number, number, number] = [0, 0.03, 0.44, 0], neckL: [number, number, number, number] = [-0.05, 0.02, 0.26, 0], neckR: [number, number, number, number] = [0.05, 0.02, 0.26, 0];
  const midL: [number, number, number, number] = [-0.08, 0, 0.0, 0], midR: [number, number, number, number] = [0.08, 0, 0.0, 0];
  const hipL: [number, number, number, number] = [-0.06, 0, -0.22, 0], hipR: [number, number, number, number] = [0.06, 0, -0.22, 0];
  const tailL: [number, number, number, number] = [-0.1, 0, -0.42, 0.1], tailR: [number, number, number, number] = [0.1, 0, -0.42, 0.1];
  tri(head, neckL, neckR); tri(neckL, midL, neckR); tri(neckR, midL, midR); tri(midL, hipL, midR); tri(midR, hipL, hipR); tri(hipL, tailL, hipR); tri(hipR, tailL, tailR);
  return { v, wing: w };
}

function birdGeometry(): THREE.BufferGeometry {
  const { v, wing } = birdTriangles();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('aWing', new THREE.Float32BufferAttribute(wing, 1));
  return g;
}

export class CrowsLayer implements CustomLayerInterface {
  readonly id: string;
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private mesh?: THREE.InstancedMesh;
  private flock: Flock | null = null;
  private ground = 0;
  private toLocal?: ToLocal;
  private predator: [number, number] | null = null;
  private start = animSeconds();
  private still = prefersReducedMotion();
  private paused = false;
  private dummy = new THREE.Object3D();
  private uniforms = { uTime: { value: 0 }, uHz: { value: 3.2 }, uColor: { value: new THREE.Color('#14161b') } };
  private material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, side: THREE.DoubleSide });
  private look: CrowsLook;
  private anchors: Anchor[];
  private home: [number, number];
  private onMove = (e: MapMouseEvent) => { if (this.toLocal) this.predator = this.toLocal(e.lngLat.lng, e.lngLat.lat); };
  private onOut = () => { this.predator = null; };

  /** `home` is the flock's local origin (lng / lat); `anchors` are in metres from it. */
  constructor(home: [number, number], anchors: Anchor[], look: CrowsLook, id = 'three:crows') {
    this.home = home; this.anchors = anchors; this.look = look; this.id = id;
  }

  setLook(look: CrowsLook, anchors?: Anchor[]) {
    const again = look.count !== this.look.count || look.seed !== this.look.seed || look.size !== this.look.size || !!anchors;
    this.look = look; if (anchors) this.anchors = anchors;
    this.uniforms.uColor.value.set(look.color); this.uniforms.uHz.value = look.flapHz;
    if (again) this.build(); else this.map?.triggerRepaint();
  }

  /** The keyboard's pause: the flock holds where it is. */
  setPaused(p: boolean) {
    if (p === this.paused) return;
    // Live, the clock skips the paused time, so the flock goes on from where it stopped.
    if (p) this.pausedAt = animSeconds(); else this.start += animSeconds() - this.pausedAt;
    this.paused = p; this.map?.triggerRepaint();
  }
  get isPaused() { return this.paused; }
  private pausedAt = 0;

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    map.on('mousemove', this.onMove); map.on('mouseout', this.onOut);
    this.build();
  }

  onRemove() {
    this.map?.off('mousemove', this.onMove); this.map?.off('mouseout', this.onOut);
    this.mesh?.geometry.dispose(); this.material.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; this.map = undefined;
  }

  private build() {
    const m = this.map;
    if (!m) return;
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); }
    this.toLocal = localFrame({ lng: this.home[0], lat: this.home[1] }, this.origin);
    this.ground = m.queryTerrainElevation?.(this.home) ?? 0;
    this.flock = createFlock(this.look, this.anchors);
    const geom = birdGeometry();
    const r = mulberry32(this.look.seed + 7), phase = new Float32Array(this.flock.n).map(() => r());
    geom.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
    this.mesh = new THREE.InstancedMesh(geom, this.material, Math.max(1, this.flock.n));
    this.mesh.count = this.flock.n;
    this.mesh.frustumCulled = false;
    this.uniforms.uColor.value.set(this.look.color); this.uniforms.uHz.value = this.look.flapHz;
    this.scene.add(this.mesh);
    this.place();
    m.triggerRepaint();
  }

  /** The instance matrices from the flock: at its position over the ground, turned along its velocity. */
  private place() {
    const f = this.flock, mesh = this.mesh;
    if (!f || !mesh) return;
    const d = this.dummy, s = this.look.size;
    for (let i = 0; i < f.n; i++) {
      const x = f.pos[i * 3], y = f.pos[i * 3 + 1], z = f.pos[i * 3 + 2] + this.ground;
      d.position.set(x, y, z);
      d.up.set(0, 0, 1);
      d.lookAt(x + f.vel[i * 3], y + f.vel[i * 3 + 1], z + f.vel[i * 3 + 2]);
      d.scale.set(s, s, s);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  private moving() { return !this.paused && (!this.still || exporting()); }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const m = this.map;
    if (!this.renderer || !this.mesh || !m || m.getZoom() < this.look.minZoom) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    if (this.moving()) {
      const t = exporting() ? animSeconds() : animSeconds() - this.start;
      const hunt = !exporting() && this.look.predator ? this.predator : null;
      this.flock = flockAt(this.look, this.anchors, t, this.flock, hunt);
      this.place();
      this.uniforms.uTime.value = t;
    }
    gpuTime(this.renderer.getContext(), this.id, () => drawLayer(this.renderer!, this.scene, this.camera, args, this.origin)); // &perf=1 (three/gpu-timer.ts)
    if (this.moving()) m.triggerRepaint();
  }
}
