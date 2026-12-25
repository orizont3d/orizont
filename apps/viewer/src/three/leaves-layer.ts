// Autumn leaves and bare branches in the map's own WebGL context: around each tree the trees
// layer draws in view (OSM, the street tree census; the evergreens left out), leaves fall, sway and lie on the ground
// in the autumn of the clock's date; in the bare season the trees stand as branches drawn on a canvas, facing the
// camera. Rebuilt when the map rests; from zoom 15. With reduced motion every leaf lies on the ground.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds, exporting } from '../core/anim-clock';
import { BRANCH_COLOUR, LEAF_COLOURS, PETAL_COLOURS, drawBranches, drawLeaf, drawPetal, hash, leafAt, leavesParts, sheds, type LeavesLook, type LeavesSeason } from '../core/leaves';
import { prefersReducedMotion } from '../core/motion';
import { thinPoints } from '../core/gloss-spheres';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

const MIN_ZOOM = 15;
const BRANCH_W = 5.2, BRANCH_H = 7.6;

interface Tree { x: number; y: number; z: number; seed: number }

function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.Texture {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** `leaves`: around the trees layer's trees, by the season. `petals`: around the smell module's flowering
 *  trees, only in their months, in each genus' colour, always falling. */
export type LeavesMode = 'leaves' | 'petals';

export class LeavesLayer implements CustomLayerInterface {
  readonly id: string;
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private trees: Tree[] = [];
  /** One instanced mesh per leaf colour; a leaf's colour is its seed's. */
  private leaves: THREE.InstancedMesh[] = [];
  private branches: THREE.InstancedMesh[] = [];
  private leafMats: THREE.MeshBasicMaterial[];
  private branchMats: THREE.MeshBasicMaterial[];
  private look: LeavesLook;
  private date = '2026-11-01';
  private wind: [number, number] = [0, 0];
  private still = prefersReducedMotion();
  private lastBearing = NaN;
  private mtx = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private pos = new THREE.Vector3();
  private one = new THREE.Vector3(1, 1, 1);

  private mode: LeavesMode;
  private genera = Object.keys(PETAL_COLOURS);
  private treeGenus: number[] = [];

  constructor(look: LeavesLook, mode: LeavesMode = 'leaves') {
    this.look = look;
    this.mode = mode;
    this.id = mode === 'petals' ? 'three:petals' : 'three:leaves';
    this.leafMats = mode === 'petals'
      ? this.genera.map((g) => new THREE.MeshBasicMaterial({ map: canvasTexture(48, 48, (ctx) => drawPetal(ctx, 48, PETAL_COLOURS[g])), transparent: true, alphaTest: 0.25, side: THREE.DoubleSide, depthWrite: false }))
      : LEAF_COLOURS.map((colour, i) => new THREE.MeshBasicMaterial({ map: canvasTexture(64, 64, (ctx) => drawLeaf(ctx, 64, colour, i + 1)), transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, depthWrite: false }));
    this.branchMats = [0, 1].map((i) => new THREE.MeshBasicMaterial({ map: canvasTexture(128, 192, (ctx) => drawBranches(ctx, 128, 192, BRANCH_COLOUR, 17 + i * 31)), transparent: true, alphaTest: 0.35, side: THREE.DoubleSide }));
  }

  /** Trees given by the caller (the OSM trees' positions; null = the trees layer's points) and the season the step
   *  asks; kept until the next setLook / setMoment / idle rebuild (no rebuild here, the caller sets the look next). */
  private given: [number, number][] | null = null;
  private stepSeason?: LeavesSeason;
  setSource(trees: [number, number][] | null, season?: LeavesSeason) { this.given = trees; this.stepSeason = season; }

  setLook(look: LeavesLook) { this.look = look; this.rebuild(); }
  /** The clock's date (the season) and the wind near the ground in m/s (east, north). */
  setMoment(date: string, wind: [number, number]) { const changed = date.slice(0, 10) !== this.date; this.date = date.slice(0, 10); this.wind = wind; if (changed) this.rebuild(); else this.map?.triggerRepaint(); }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    map.on('idle', this.rebuild);
    this.rebuild();
  }

  onRemove() {
    this.map?.off('idle', this.rebuild);
    this.clear();
    for (const m of [...this.leafMats, ...this.branchMats]) { m.map?.dispose(); m.dispose(); }
    releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  private clear() {
    for (const x of [...this.leaves, ...this.branches]) { this.scene.remove(x); x.geometry.dispose(); }
    this.leaves = []; this.branches = [];
  }

  private rebuild = () => {
    const m = this.map;
    if (!m) return;
    this.clear();
    const parts = this.parts();
    if (m.getZoom() < (this.look.minZoom ?? MIN_ZOOM) || (!parts.ground && !parts.branches && !parts.falling)) { m.triggerRepaint(); return; }
    const layers = (this.mode === 'petals' ? ['od:miros', 'od:miros-flori'] : ['od:copaci']).filter((l) => m.getLayer(l));
    const pts: [number, number][] = [];
    const genusOf = new Map<string, number>();
    const month = Number(this.date.slice(5, 7));
    if (this.mode === 'leaves' && this.given) pts.push(...this.given);
    else for (const f of layers.length ? m.queryRenderedFeatures({ layers }) : []) {
      if (f.geometry.type !== 'Point') continue;
      const p = f.properties as { species?: string | null; family?: string; genus?: string; months?: string | number[] };
      if (this.mode === 'petals') {
        // The flowering trees in their months (MapLibre hands arrays back as JSON strings).
        const months: number[] = typeof p.months === 'string' ? JSON.parse(p.months) : (p.months ?? []);
        if (p.family !== 'flowers' || !months.includes(month)) continue;
        const c = f.geometry.coordinates as [number, number];
        genusOf.set(`${c[0].toFixed(6)},${c[1].toFixed(6)}`, Math.max(0, this.genera.indexOf(p.genus ?? '')));
        pts.push(c);
      } else if (sheds(p.species)) pts.push(f.geometry.coordinates as [number, number]);
    }
    const perTree = Math.max(1, Math.round(this.look.perTree));
    const list = thinPoints(pts, Math.max(1, Math.floor(this.look.max / perTree)));
    if (!list.length) { m.triggerRepaint(); return; }
    const toLocal = localFrame(m.getCenter(), this.origin);
    this.trees = list.map(([lng, lat]) => { const [x, y] = toLocal(lng, lat); return { x, y, z: m.queryTerrainElevation?.([lng, lat]) ?? 0, seed: Math.abs(Math.round(lng * 1e5 + lat * 1e3)) % 100000 }; });
    this.treeGenus = list.map(([lng, lat]) => genusOf.get(`${lng.toFixed(6)},${lat.toFixed(6)}`) ?? 0);
    const total = this.trees.length * perTree;
    if (parts.ground || parts.falling) {
      const s = this.look.size;
      const geo = new THREE.PlaneGeometry(0.34 * s, 0.46 * s);
      // Leaves per colour: each leaf picks its colour by seed, so every mesh gets about a quarter (allocated in full).
      this.leaves = this.leafMats.map((mat) => { const im = new THREE.InstancedMesh(geo, mat, total); im.count = 0; im.frustumCulled = false; return im; });
      this.scene.add(...this.leaves);
    }
    if (parts.branches) {
      const geo = new THREE.PlaneGeometry(BRANCH_W, BRANCH_H).translate(0, BRANCH_H / 2, 0).rotateX(Math.PI / 2);
      this.branches = this.branchMats.map((mat) => { const im = new THREE.InstancedMesh(geo, mat, this.trees.length); im.count = 0; im.frustumCulled = false; return im; });
      this.scene.add(...this.branches);
      this.lastBearing = NaN;
    }
    m.triggerRepaint();
  };

  /** What to draw: the season's parts for the leaves; the petals always fall (their months are checked per tree). */
  private parts() { return this.mode === 'petals' ? { season: 'spring' as const, falling: true, ground: true, branches: false } : leavesParts(this.date, this.look, this.stepSeason); }

  private placeLeaves(t: number, grounded: boolean) {
    if (!this.leaves.length) return;
    const perTree = Math.max(1, Math.round(this.look.perTree));
    const counts = this.leaves.map(() => 0);
    const { mtx, q, e, pos, one } = this;
    this.trees.forEach((tree, ti) => {
      for (let i = 0; i < perTree; i++) {
        const k = this.mode === 'petals' ? this.treeGenus[ti] ?? 0 : Math.floor(hash(tree.seed, i + 0.5) * this.leaves.length) % this.leaves.length;
        const leaf = leafAt(i, tree.seed, t, this.wind, grounded);
        e.set(leaf.tilt, 0, leaf.spin);
        q.setFromEuler(e);
        mtx.compose(pos.set(tree.x + leaf.x, tree.y + leaf.y, tree.z + leaf.z), q, one);
        this.leaves[k].setMatrixAt(counts[k]++, mtx);
      }
    });
    this.leaves.forEach((im, k) => { im.count = counts[k]; im.instanceMatrix.needsUpdate = true; });
  }

  /** The branch sprites face the camera: turned with the map's bearing, once per bearing. */
  private placeBranches(bearing: number) {
    if (!this.branches.length || bearing === this.lastBearing) return;
    this.lastBearing = bearing;
    const { mtx, q, pos, one } = this;
    const counts = this.branches.map(() => 0);
    q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), (-bearing * Math.PI) / 180);
    for (const tree of this.trees) {
      const k = tree.seed % this.branches.length;
      mtx.compose(pos.set(tree.x, tree.y, tree.z), q, one);
      this.branches[k].setMatrixAt(counts[k]++, mtx);
    }
    this.branches.forEach((im, k) => { im.count = counts[k]; im.instanceMatrix.needsUpdate = true; });
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.map || !this.trees.length || (!this.leaves.length && !this.branches.length)) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    const parts = this.parts();
    const frozen = this.still && !exporting();
    this.placeLeaves(frozen ? 0 : animSeconds(), frozen || !parts.falling);
    this.placeBranches(this.map.getBearing());
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
    if (parts.falling && !frozen) this.map.triggerRepaint();
  }
}
