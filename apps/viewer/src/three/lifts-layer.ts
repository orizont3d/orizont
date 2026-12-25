// Cabins on the real aerialways in the map's WebGL context: each OSM line drawn as its two cables a few metres
// apart, hung `clearance` metres over the terrain at its vertices, and the cabins as small boxes in the accent
// colour moving along them on the animation clock (up on one cable, down on the other). The lines in view are
// rebuilt when the map comes to rest, round the view's centre; from zoom 11.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds, exporting } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { cabinsAt, LIFT_KINDS, type LiftKind, type LiftsLook } from '../core/lifts';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

export interface LiftLine { kind: LiftKind; coords: [number, number][] }
interface Built { kind: LiftKind; pts: THREE.Vector3[]; at: number[]; length: number; side: THREE.Vector3[] }

const MIN_ZOOM = 11;
/** Metres between the up and the down cable. */
const GAUGE = 5;

export class LiftsLayer implements CustomLayerInterface {
  readonly id = 'three:lifts';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private cables?: THREE.LineSegments;
  private cabins?: THREE.InstancedMesh;
  private built: Built[] = [];
  private cabinMat = new THREE.MeshBasicMaterial({ color: '#c62f36' });
  private cableMat = new THREE.LineBasicMaterial({ color: '#3b3b36', transparent: true, opacity: 0.7 });
  private lines: LiftLine[];
  private look: LiftsLook;
  private lastKey = '';

  constructor(lines: LiftLine[], look: LiftsLook, color: string) { this.lines = lines; this.look = look; this.cabinMat.color.set(color); }

  setLook(look: LiftsLook, color: string) {
    const again = look.clearance !== this.look.clearance;
    this.look = look;
    this.cabinMat.color.set(color);
    if (again) { this.lastKey = ''; this.rebuild(); }
    this.map?.triggerRepaint();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    map.on('idle', this.rebuild);
    this.rebuild();
  }

  onRemove() {
    this.map?.off('idle', this.rebuild);
    this.cables?.geometry.dispose(); this.cabins?.geometry.dispose();
    this.cabinMat.dispose(); this.cableMat.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  private rebuild = () => {
    const m = this.map;
    if (!m || m.getZoom() < MIN_ZOOM) return;
    const c = m.getCenter(), b = m.getBounds();
    const key = `${c.lng.toFixed(3)},${c.lat.toFixed(3)},${Math.floor(m.getZoom())}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    const padX = (b.getEast() - b.getWest()) * 0.3, padY = (b.getNorth() - b.getSouth()) * 0.3;
    const near = (l: LiftLine) => l.coords.some(([x, y]) => x > b.getWest() - padX && x < b.getEast() + padX && y > b.getSouth() - padY && y < b.getNorth() + padY);
    const toLocal = localFrame(c, this.origin);
    this.built = this.lines.filter(near).map((l) => {
      const pts = l.coords.map(([x, y]) => { const [lx, ly] = toLocal(x, y); return new THREE.Vector3(lx, ly, (m.queryTerrainElevation?.([x, y]) ?? 0) + this.look.clearance); });
      const at = [0];
      for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
      // The side offset of each leg: perpendicular to it, to the right going up.
      const side = pts.slice(1).map((p, i) => new THREE.Vector3(p.y - pts[i].y, -(p.x - pts[i].x), 0).normalize().multiplyScalar(GAUGE / 2));
      return { kind: l.kind, pts, at, length: at[at.length - 1], side };
    });
    this.build();
  };

  private build() {
    if (this.cables) { this.scene.remove(this.cables); this.cables.geometry.dispose(); }
    if (this.cabins) { this.scene.remove(this.cabins); this.cabins.geometry.dispose(); }
    const seg: number[] = [];
    for (const l of this.built) for (let i = 1; i < l.pts.length; i++) for (const sgn of [1, -1]) {
      const a = l.pts[i - 1].clone().addScaledVector(l.side[i - 1], sgn), z = l.pts[i].clone().addScaledVector(l.side[i - 1], sgn);
      seg.push(a.x, a.y, a.z, z.x, z.y, z.z);
    }
    this.cables = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(seg, 3)), this.cableMat);
    const n = this.built.reduce((s, l) => s + cabinsAt(l.kind, l.length, 0).length, 0);
    this.cabins = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, -0.5), this.cabinMat, Math.max(1, n));
    this.cabins.count = n;
    for (const x of [this.cables, this.cabins]) { x.frustumCulled = false; this.scene.add(x); }
    this.map?.triggerRepaint();
  }

  private place(t: number) {
    if (!this.cabins) return;
    const mtx = new THREE.Matrix4(), p = new THREE.Vector3();
    let k = 0;
    for (const l of this.built) {
      const size = LIFT_KINDS[l.kind].size;
      for (const cab of cabinsAt(l.kind, l.length, t, this.look.speed)) {
        let i = 1;
        while (i < l.at.length - 1 && l.at[i] < cab.s) i++;
        const u = (cab.s - l.at[i - 1]) / Math.max(1e-6, l.at[i] - l.at[i - 1]);
        p.lerpVectors(l.pts[i - 1], l.pts[i], Math.min(1, Math.max(0, u))).addScaledVector(l.side[i - 1], cab.side);
        // A cabin hangs below its cable on a short hanger.
        this.cabins.setMatrixAt(k++, mtx.makeTranslation(p.x, p.y, p.z - 0.8).multiply(new THREE.Matrix4().makeScale(size, size, size * 0.9)));
      }
    }
    this.cabins.instanceMatrix.needsUpdate = true;
  }

  // With reduced motion the layer stands still (and lets the map go idle); an export still animates.
  private still = prefersReducedMotion();
  private frozen() { return this.still && !exporting(); }
  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.cabins || !this.map || this.map.getZoom() < MIN_ZOOM || !this.built.length) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    this.place(this.frozen() ? 0 : animSeconds());
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
    if (!this.frozen()) this.map.triggerRepaint();
  }
}
