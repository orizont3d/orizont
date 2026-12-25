// A human figure for scale, 1.7 m tall, standing on the ground at one point. Plain and neutral: legs, body, arms and a
// head in one dark matte colour, no face, no detail; true scale (its height in metres on the terrain's drawn ground).
// Drawn in the water's mirror too.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { drawMirrored, type MirrorSource } from './mirror-source';

export interface ScaleFigureLook { enabled: boolean; at: [number, number]; height: number; color: string;
  /** 'fish' = a fish the size of a car (`height` = its length, ~4.5 m) swimming at the water's surface, in place of the
   * person */
  shape?: 'person' | 'fish'; heading?: number }

/** The figure's parts for a height `h` (metres), each as [kind, width, depth, height, x, z-centre]: proportions of an
 *  adult (legs ~47 %, head ~13 %). Pure. */
export function figureParts(h: number): { part: string; w: number; d: number; ht: number; x: number; z: number }[] {
  const leg = 0.47 * h, body = 0.33 * h, head = 0.13 * h, neck = h - leg - body - head;
  return [
    { part: 'leg', w: 0.13 * h / 1.7, d: 0.14 * h / 1.7, ht: leg, x: -0.09 * h / 1.7, z: leg / 2 },
    { part: 'leg', w: 0.13 * h / 1.7, d: 0.14 * h / 1.7, ht: leg, x: 0.09 * h / 1.7, z: leg / 2 },
    { part: 'body', w: 0.38 * h / 1.7, d: 0.22 * h / 1.7, ht: body, x: 0, z: leg + body / 2 },
    { part: 'arm', w: 0.09 * h / 1.7, d: 0.1 * h / 1.7, ht: body * 0.95, x: -0.25 * h / 1.7, z: leg + body * 0.52 },
    { part: 'arm', w: 0.09 * h / 1.7, d: 0.1 * h / 1.7, ht: body * 0.95, x: 0.25 * h / 1.7, z: leg + body * 0.52 },
    { part: 'head', w: head * 0.78, d: head * 0.85, ht: head, x: 0, z: leg + body + neck + head / 2 },
  ];
}

export class ScaleFigureLayer implements CustomLayerInterface, MirrorSource {
  readonly id = 'three:scale-figure';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private mirrorCamera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private group = new THREE.Group();
  private mat = new THREE.MeshLambertMaterial({ color: '#2b2f36' });
  private look: ScaleFigureLook;
  constructor(look: ScaleFigureLook) {
    this.look = look;
    const sun = new THREE.DirectionalLight('#ffffff', 1.3); sun.position.set(-0.5, -0.4, 1);
    this.scene.add(sun, new THREE.AmbientLight('#ffffff', 0.8), this.group);
  }
  setLook(look: ScaleFigureLook) { this.look = look; this.build(); }
  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) { this.map = map; this.renderer = mapRenderer(map, gl); map.on('idle', this.build); this.build(); }
  onRemove() { this.map?.off('idle', this.build); this.group.children.forEach((c) => (c as THREE.Mesh).geometry.dispose()); this.mat.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; }
  private build = () => {
    const m = this.map;
    if (!m) return;
    this.group.children.slice().forEach((c) => { this.group.remove(c); c.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); });
    this.mat.color.set(this.look.color);
    const [lng, lat] = this.look.at;
    const toLocal = localFrame([lng, lat], this.origin);
    const [x0, y0] = toLocal(lng, lat);
    const g = m.queryTerrainElevation?.([lng, lat]) ?? 0;
    if (this.look.shape === 'fish') {
      // a car-sized fish (length = height): an ellipsoid body, a tail fin and a dorsal fin, half out of the water
      const L = this.look.height, fish = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14), this.mat); body.scale.set(L * 0.78, L * 0.22, L * 0.26); fish.add(body);
      const tailShape = new THREE.Shape(); tailShape.moveTo(0, 0); tailShape.lineTo(L * 0.22, L * 0.16); tailShape.lineTo(L * 0.22, -L * 0.16); tailShape.lineTo(0, 0);
      const tail = new THREE.Mesh(new THREE.ShapeGeometry(tailShape), this.mat); tail.rotation.x = Math.PI / 2; tail.position.x = L * 0.36; fish.add(tail);
      const finShape = new THREE.Shape(); finShape.moveTo(-L * 0.12, 0); finShape.lineTo(L * 0.1, 0); finShape.lineTo(L * 0.02, L * 0.14); finShape.lineTo(-L * 0.12, 0);
      const fin = new THREE.Mesh(new THREE.ShapeGeometry(finShape), this.mat); fin.rotation.x = Math.PI / 2; fin.position.z = L * 0.11; fish.add(fin);
      (this.mat as THREE.MeshLambertMaterial).side = THREE.DoubleSide;
      fish.rotation.z = ((this.look.heading ?? 0) * Math.PI) / 180;
      fish.position.set(x0, y0, g + L * 0.05);
      this.group.add(fish);
      m.triggerRepaint();
      return;
    }
    for (const p of figureParts(this.look.height)) {
      const geo = p.part === 'head' ? new THREE.SphereGeometry(0.5, 12, 10) : new THREE.BoxGeometry(1, 1, 1);
      const mesh = new THREE.Mesh(geo, this.mat);
      mesh.scale.set(p.w, p.d, p.ht); mesh.position.set(x0 + p.x, y0, g + p.z);
      this.group.add(mesh);
    }
    m.triggerRepaint();
  };
  drawMirror(renderer: THREE.WebGLRenderer, vpMirror: THREE.Matrix4) { if (this.group.children.length) drawMirrored(renderer, this.scene, this.mirrorCamera, vpMirror, this.origin); }
  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.group.children.length) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
