// The voxel board on the map (core/voxels.ts): six instanced meshes, one per material (the terrain and the five height
// sources), so six draw calls whatever the view. An instance is a column (x, y, base, height) of a unit box without its
// bottom face; the joints between the cubes of a column are drawn in the fragment shader, on the board's own meters, so
// they hold still. The top face is the material's color as it is (never shaded); the sides are the same color under a
// neutral light fixed to the board (two tones by the wall's direction), so the colors mean the same at every hour and
// from every side. Unknown heights are hatched on every face. Nothing here depends on time: a frame is a function of
// the camera (the chunks round its target, the cube size of its zoom), computed in the frame that draws it.
// It draws on MapLibre's own WebGL context, as every layer on the map does (a WebGPU renderer cannot share it).
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { INSTANCE_FLOATS, VOXEL_KINDS, mergeKind, viewCounts, type KindCounts, type VoxelChunk, type VoxelKind } from '../core/voxels';
import { drawLayer, localFrame, type ToLocal } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

export const VOXEL_VERT = /* glsl */ `
attribute vec4 aI;   // x, y (the cell's south-west corner, local meters), the column's base, its height
uniform float uSize;
varying vec3 vP; varying vec3 vN; varying vec2 vCell;
void main() {
  vec3 pos = vec3(aI.xy + position.xy * uSize, aI.z + position.z * aI.w);
  vP = pos; vN = normal; vCell = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}`;

export const VOXEL_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uSize; uniform float uHatch; uniform float uJoint; uniform vec2 uShade;
varying vec3 vP; varying vec3 vN; varying vec2 vCell;
void main() {
  bool top = vN.z > 0.5;
  // Along the wall: x on the walls that face north or south, y on the others.
  float along = abs(vN.x) > 0.5 ? vP.y : vP.x;
  vec3 c = top ? uColor : uColor * (abs(vN.x) > 0.5 ? uShade.x : uShade.y);
  // The joints: the cell's outline on the top, every cube's edge on the walls. Derivatives outside the branches.
  vec2 q = top ? vCell : vec2(fract(along / uSize), fract(vP.z / uSize));
  vec2 w = max(fwidth(top ? vCell : vec2(along, vP.z) / uSize) * 1.2, vec2(1e-4));
  vec2 e = min(q, 1.0 - q);
  float line = 1.0 - min(smoothstep(0.0, w.x, e.x), smoothstep(0.0, w.y, e.y));
  // Unknown: diagonal stripes, three to a cube, on every face.
  float s = top ? (vP.x + vP.y) : (along + vP.z);
  float stripe = step(0.5, fract(s / (uSize * 0.3334)));
  c = mix(c, c * 0.62, uHatch * stripe);
  c = mix(c, c * uJoint, line);
  gl_FragColor = vec4(c, 1.0);
}`;

/** A unit box (0..1 on each axis) without its bottom: 5 faces, flat normals. */
export function boxTemplate(): THREE.BufferGeometry {
  const f: [number[], number[][]][] = [
    [[0, 0, 1], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]],
    [[1, 0, 0], [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]],
    [[-1, 0, 0], [[0, 1, 0], [0, 0, 0], [0, 0, 1], [0, 1, 1]]],
    [[0, 1, 0], [[1, 1, 0], [0, 1, 0], [0, 1, 1], [1, 1, 1]]],
    [[0, -1, 0], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]],
  ];
  const pos: number[] = [], nrm: number[] = [], idx: number[] = [];
  f.forEach(([n, quad], k) => { for (const p of quad) { pos.push(...p); nrm.push(...n); } idx.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3); });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nrm), 3));
  g.setIndex(idx);
  return g;
}

export interface VoxelLook { colors: Record<VoxelKind, string>; }
/** What the layer asks for each frame: the chunks of this camera (built or cached by map/voxels.ts) and their cube. */
export type ChunksAt = (x: number, y: number, zoom: number) => { key: string; size: number; chunks: VoxelChunk[] };

const raw = (hex: string) => { const c = new THREE.Color(); c.setStyle(hex, THREE.LinearSRGBColorSpace); return c; };

export class VoxelLayer implements CustomLayerInterface {
  readonly id: string;
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private toLocal: ToLocal;
  private template?: THREE.BufferGeometry;
  private parts = new Map<VoxelKind, { mesh: THREE.Mesh; geo: THREE.InstancedBufferGeometry; mat: THREE.ShaderMaterial; array: Float32Array }>();
  private key = '';
  private counts: { instances: KindCounts; cubes: KindCounts; total: number; flat: number } | null = null;
  private size = 0;
  private warned = false;
  /** False once the layer could not draw (map/voxels.ts then takes it away). */
  ok = true;
  /** Told when the view's chunks change (the panel's numbers). */
  onView?: (size: number, counts: NonNullable<VoxelLayer['counts']>) => void;

  private chunksAt: ChunksAt;
  private look: VoxelLook;

  constructor(id: string, center: [number, number], chunksAt: ChunksAt, look: VoxelLook) {
    this.id = id; this.chunksAt = chunksAt; this.look = look;
    this.toLocal = localFrame(center, this.origin);
  }

  /** Another cube size or theme: the next frame reads its chunks again. */
  set(chunksAt: ChunksAt, look: VoxelLook) {
    this.chunksAt = chunksAt; this.look = look; this.key = '';
    for (const [kind, p] of this.parts) p.mat.uniforms.uColor.value = raw(look.colors[kind]);
    this.map?.triggerRepaint();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    try { this.renderer = mapRenderer(map, gl); } catch { this.ok = false; return; }
    this.template = boxTemplate();
    for (const kind of VOXEL_KINDS) {
      const geo = new THREE.InstancedBufferGeometry();
      geo.setAttribute('position', this.template.getAttribute('position'));
      geo.setAttribute('normal', this.template.getAttribute('normal'));
      geo.setIndex(this.template.getIndex());
      geo.instanceCount = 0;
      const mat = new THREE.ShaderMaterial({
        vertexShader: VOXEL_VERT, fragmentShader: VOXEL_FRAG, side: THREE.DoubleSide, depthWrite: true,
        uniforms: { uSize: { value: 10 }, uColor: { value: raw(this.look.colors[kind]) }, uHatch: { value: kind === 'unknown' ? 1 : 0 }, uJoint: { value: kind === 'terrain' ? 0.9 : 0.72 }, uShade: { value: new THREE.Vector2(0.86, 0.72) } },
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false; mesh.visible = false;
      this.scene.add(mesh);
      this.parts.set(kind, { mesh, geo, mat, array: new Float32Array(0) });
    }
    this.key = '';
  }

  onRemove() {
    for (const p of this.parts.values()) { this.scene.remove(p.mesh); p.geo.dispose(); p.mat.dispose(); }
    this.parts.clear();
    this.template?.dispose(); this.template = undefined;
    releaseMapRenderer(this.renderer); this.renderer = undefined; this.map = undefined;
  }

  /** The instances of this camera, written only when the chunks or the cube change. */
  private fill(map: MLMap) {
    const c = map.getCenter(), [x, y] = this.toLocal(c.lng, c.lat);
    const view = this.chunksAt(x, y, map.getZoom());
    if (view.key === this.key) return;
    this.key = view.key; this.size = view.size;
    for (const [kind, p] of this.parts) {
      const m = mergeKind(view.chunks, kind, p.array);
      if (m.array !== p.array) {
        p.array = m.array;
        const attr = new THREE.InstancedBufferAttribute(m.array, INSTANCE_FLOATS);
        attr.setUsage(THREE.DynamicDrawUsage);
        // A larger array is a new GL buffer: the geometry's old buffers are let go first (dispose), then made again.
        p.geo.dispose();
        p.geo.setAttribute('aI', attr);
      } else {
        const attr = p.geo.getAttribute('aI') as THREE.InstancedBufferAttribute;
        attr.clearUpdateRanges(); attr.addUpdateRange(0, m.count * INSTANCE_FLOATS); attr.needsUpdate = true;
      }
      p.geo.instanceCount = m.count;
      p.mesh.visible = m.count > 0;
      p.mat.uniforms.uSize.value = view.size;
    }
    this.counts = viewCounts(view.chunks);
    this.onView?.(view.size, this.counts);
  }

  /** For the checks: what the layer draws now. */
  stats() { return this.counts ? { size: this.size, ...this.counts, draws: [...this.parts.values()].filter((p) => p.mesh.visible).length } : null; }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.ok || !this.map) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) { if (!this.warned) { this.warned = true; console.info('voxels: not drawn while the globe projection is on'); } return; }
    try { this.fill(this.map); drawLayer(this.renderer, this.scene, this.camera, args, this.origin); } catch { this.ok = false; }
  }
}
