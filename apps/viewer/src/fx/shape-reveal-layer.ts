// The veil with the zone's hole (fx/shape-reveal.ts): a 40 km square around the zone with the ring, scaled
// about its centroid, as its hole; triangulated again when the scale changes (a few dozen points), drawn flat at the
// centroid's ground height over everything (no depth: the frame outside the shape is veiled). One draw call.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { drawLayer, localFrame } from '../three/layer-camera';
import { mapRenderer, releaseMapRenderer } from '../three/renderers';
import { scaleRing, shapeRevealNow } from './shape-reveal';

const R = 20000;

export class ShapeRevealLayer implements CustomLayerInterface {
  readonly id = 'look:shape-reveal';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private material = new THREE.MeshBasicMaterial({ color: '#05070b', transparent: true, opacity: 0, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  private mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
  private ring: [number, number][] = [];
  private ground = 0;
  private scale = -1;
  drawCalls = 1;

  private ringLngLat: [number, number][];

  constructor(ringLngLat: [number, number][]) {
    this.ringLngLat = ringLngLat;
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 999;
    this.scene.add(this.mesh);
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.renderer = mapRenderer(map, gl);
    const n = this.ringLngLat.length;
    const c: [number, number] = [this.ringLngLat.reduce((a, p) => a + p[0], 0) / n, this.ringLngLat.reduce((a, p) => a + p[1], 0) / n];
    const toLocal = localFrame(c, this.origin);
    this.ring = this.ringLngLat.map(([lng, lat]) => toLocal(lng, lat));
    this.ground = map.queryTerrainElevation?.(c) ?? 0;
  }
  onRemove() { this.mesh.geometry.dispose(); this.material.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  private build(k: number) {
    const hole = scaleRing(this.ring, k).map(([x, y]) => new THREE.Vector2(x, y));
    if (hole.length > 1 && hole[0].equals(hole[hole.length - 1])) hole.pop();
    const outer = [new THREE.Vector2(-R, -R), new THREE.Vector2(R, -R), new THREE.Vector2(R, R), new THREE.Vector2(-R, R)];
    const tris = THREE.ShapeUtils.triangulateShape(outer, [hole]);
    const pts = [...outer, ...hole];
    const pos = new Float32Array(pts.length * 3);
    pts.forEach((p, i) => pos.set([p.x, p.y, this.ground], i * 3));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(tris.flat());
    this.mesh.geometry.dispose();
    this.mesh.geometry = g;
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const s = shapeRevealNow();
    if (!this.renderer || !s || s.opacity <= 0.002 || this.ring.length < 3) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    const k = Math.round(s.scale * 100) / 100;
    if (k !== this.scale) { this.scale = k; this.build(k); }
    this.material.color.set(s.color); this.material.opacity = s.opacity;
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
