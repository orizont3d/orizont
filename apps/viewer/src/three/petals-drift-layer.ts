// The petals of fx.petals in mode `drift` (core/petal-drift.ts) in the map's own WebGL context: one instanced quad per
// petal, facing the camera, in one flat color with an ink edge drawn on a canvas (no texture leaves the repo), never
// smaller than `minPx` pixels at the map's center. They are born only at the given source points and only in the
// months of each point, fall from the crown and travel along the wind. The time is the export clock while a clip is
// recorded (animSeconds minus the step's `startAt`), the seconds since the layer started otherwise. With reduced
// motion every petal lies where it would land. Drawn over the map without a depth test: a symbol, not an object.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds, exporting } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { drawInkPetal, petalAt, petalSide, type PetalDriftLook } from '../core/petal-drift';
import { metersPerPixel } from '../core/wind-flow';
import { qualityLevel } from '../map/quality';
import { drawLayer, localFrame } from './layer-camera';
import { discOf } from '../core/disc-clip';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { groundAt, groundsGone, groundsKnown, groundsLive, TerrainRevision, type GroundUser } from './terrain-ground';

/** The trees in flower in `month`: their own months, empty = always; a look's `onlyMonths` gates them all, so a
 *  tree recorded without months does not flower outside those. Pure. */
export function inFlowerNow(sources: PetalSource[], month: number, onlyMonths?: number[]): PetalSource[] {
  if (onlyMonths?.length && !onlyMonths.includes(month)) return [];
  return sources.filter((s) => !s.months.length || s.months.includes(month));
}

export interface PetalsDriftLook extends PetalDriftLook {
  /** The fill (the flowers' data color) and the edge ('' = none). */
  color: string;
  edge: string;
  /** The petal's size (1 = 0.46 m long, as the first petals) and its floor in pixels. */
  size: number;
  minPx: number;
  perTree: number;
  max: number;
  /** The story second the step starts at (the export's clock). */
  startAt: number;
  minZoom: number;
}

export interface PetalSource { lng: number; lat: number; /** The months (1-12) the tree flowers in; empty = always. */ months: number[] }

interface Placed { lng: number; lat: number; x: number; y: number; /** null while the terrain has no DEM data there: no petal leaves the tree. */ ground: number | null; /** Metres of ground height gained per metre travelled down the wind. */ slope: number; seed: number }

/** The share of the petals a quality level keeps (an export draws at level 0). */
const TIER = [1, 0.7, 0.45, 0.3];
/** How far down the wind the ground is sampled for the slope (m). */
const SLOPE_AT = 30;

export class PetalsDriftLayer implements CustomLayerInterface {
  readonly id = 'three:petals';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private mesh?: THREE.InstancedMesh;
  private material: THREE.MeshBasicMaterial;
  private look: PetalsDriftLook;
  private sources: PetalSource[] = [];
  private placed: Placed[] = [];
  private home: [number, number] = [0, 0];
  private month = 4;
  private hourWind: [number, number] = [0, 0];
  private seasonWind: [number, number] = [0, 0];
  private start = animSeconds();
  /** The terrain's tile changes, and the count at the last read of the grounds (three/terrain-ground.ts). */
  private terrainRev = new TerrainRevision();
  private groundsAt = -1;
  /** The export asks before each frame whether every tree in view has its ground. */
  private groundUser: GroundUser = { ready: () => this.groundsReady() };
  private still = prefersReducedMotion();
  private perTree = 1;
  private mtx = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private qa = new THREE.Quaternion();
  private pos = new THREE.Vector3();
  private scl = new THREE.Vector3();
  private zAxis = new THREE.Vector3(0, 0, 1);
  private xAxis = new THREE.Vector3(1, 0, 0);

  constructor(look: PetalsDriftLook) {
    this.look = look;
    this.material = new THREE.MeshBasicMaterial({ map: this.texture(look), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, depthWrite: false, depthTest: false });
  }

  private texture(look: PetalsDriftLook): THREE.Texture {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    drawInkPetal(c.getContext('2d')!, 64, look.color, look.edge);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  setLook(look: PetalsDriftLook) {
    const redraw = look.color !== this.look.color || look.edge !== this.look.edge;
    this.look = look;
    if (redraw) { this.material.map?.dispose(); this.material.map = this.texture(look); this.material.needsUpdate = true; }
    this.rebuild();
  }

  /** The trees the petals may leave from (all months; the clock's month picks among them). */
  setSources(sources: PetalSource[]) { this.sources = sources; this.start = animSeconds(); this.rebuild(); }

  /** The wind of the season (m/s toward east, north), used while the hour has none. */
  setSeasonWind(wind: [number, number]) { this.seasonWind = wind; this.rebuild(); }

  /** The clock's date (the month picks the trees in flower) and the hour's wind in m/s (east, north; zero = not known). */
  setMoment(date: string, wind: [number, number]) {
    const month = Number(date.slice(5, 7)) || this.month, changed = month !== this.month;
    this.month = month; this.hourWind = wind;
    if (changed) this.rebuild(); else this.map?.triggerRepaint();
  }

  /** The wind the petals take now: the hour's when it has one, else the season's. */
  private wind(): [number, number] { return this.hourWind[0] || this.hourWind[1] ? this.hourWind : this.seasonWind; }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    this.start = animSeconds();
    map.on('idle', this.settle);
    this.terrainRev.watch(map);
    groundsLive(map, this.groundUser);
    this.rebuild();
  }

  onRemove() {
    this.map?.off('idle', this.settle);
    this.terrainRev.unwatch();
    if (this.map) groundsGone(this.map, this.groundUser);
    this.clear();
    this.material.map?.dispose(); this.material.dispose();
    releaseMapRenderer(this.renderer); this.renderer = undefined; this.map = undefined;
  }

  private clear() { if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh = undefined; } }

  /** The ground under each tree and its slope down the wind, read again when the map rests (the terrain's tiles may
   *  have arrived since). */
  private settle = () => this.readGroundsIfDue(true);

  /** The grounds read again before a frame when the terrain's tiles changed since the last read (all of them)
   *  or while some are unknown (those); nothing to do otherwise. Not only at 'idle', which a moving map never sends. */
  private readGroundsIfDue(force = false) {
    const m = this.map;
    if (!m || !this.placed.length) return;
    const all = force || this.groundsAt !== this.terrainRev.value;
    if (!all && this.placed.every((p) => p.ground !== null)) return;
    this.groundsAt = this.terrainRev.value;
    const w = this.wind(), speed = Math.hypot(w[0], w[1]);
    const dLng = speed > 1e-6 ? (w[0] / speed) * SLOPE_AT / (111320 * Math.cos((this.home[1] * Math.PI) / 180)) : 0, dLat = speed > 1e-6 ? (w[1] / speed) * SLOPE_AT / 111320 : 0;
    let changed = false;
    this.placed.forEach((p) => {
      if (!all && p.ground !== null) return;
      const g = groundAt(m, p.lng, p.lat);
      if (g === null) { if (p.ground !== null) { p.ground = null; changed = true; } return; }
      const g2 = speed > 1e-6 ? groundAt(m, p.lng + dLng, p.lat + dLat) ?? g : g;
      const slope = (g2 - g) / SLOPE_AT;
      if (p.ground === null || Math.abs(g - p.ground) > 0.05 || Math.abs(slope - p.slope) > 0.002) { p.ground = g; p.slope = slope; changed = true; }
    });
    if (changed) m.triggerRepaint();
  }

  /** Every tree in view has its ground (or the layer draws none now). */
  private groundsReady(): boolean {
    const m = this.map;
    if (!m || !this.mesh || m.getZoom() < this.look.minZoom || m.getLayoutProperty(this.id, 'visibility') === 'none') return true;
    this.readGroundsIfDue();
    const b = m.getBounds();
    return groundsKnown(this.placed, (lng, lat) => b.contains([lng, lat]));
  }

  /** The sources in flower this month, cut to what the look and the quality tier allow (an even pick, stable). */
  private active(): PetalSource[] {
    // A look may name the months petals fall in at all (`onlyMonths`), so a tree recorded without months ("always")
    // does not flower in January
    const inFlower = inFlowerNow(this.sources, this.month, (this.look as { onlyMonths?: number[] }).onlyMonths);
    const cap = Math.max(1, Math.floor((this.look.max * (TIER[qualityLevel(this.map)] ?? 1)) / this.perTree));
    if (inFlower.length <= cap) return inFlower;
    const step = inFlower.length / cap;
    return Array.from({ length: cap }, (_, i) => inFlower[Math.floor(i * step)]);
  }

  private rebuild = () => {
    const m = this.map;
    if (!m) return;
    this.clear();
    this.perTree = Math.max(1, Math.round(this.look.perTree));
    const active = this.active();
    if (!active.length) { this.placed = []; m.triggerRepaint(); return; }
    // The frame is anchored to the trees themselves (their mean), so a camera move never rebuilds it.
    this.home = [active.reduce((s, p) => s + p.lng, 0) / active.length, active.reduce((s, p) => s + p.lat, 0) / active.length];
    const toLocal = localFrame({ lng: this.home[0], lat: this.home[1] }, this.origin);
    this.placed = active.map((s) => { const [x, y] = toLocal(s.lng, s.lat); return { lng: s.lng, lat: s.lat, x, y, ground: null, slope: 0, seed: Math.abs(Math.round(s.lng * 1e5) * 31 + Math.round(s.lat * 1e5)) % 100003 }; });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), this.material, this.placed.length * this.perTree);
    this.mesh.count = 0; this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    this.settle();
    m.triggerRepaint();
  };

  private place(t: number, grounded: boolean, side: number, bearing: number, pitch: number) {
    const mesh = this.mesh;
    if (!mesh) return;
    const { mtx, q, qa, pos, scl, zAxis, xAxis } = this;
    // A clock before the step's own start (a cut that plays the step earlier than `startAt` says): the fall is already
    // under way, nothing waits for `after`.
    const look = t < 0 ? { ...this.look, after: -Infinity } : this.look;
    const wind = this.wind(), speed = Math.hypot(wind[0], wind[1]);
    const face = new THREE.Quaternion().setFromAxisAngle(zAxis, (-bearing * Math.PI) / 180).multiply(qa.setFromAxisAngle(xAxis, (pitch * Math.PI) / 180));
    // No petal beyond the disc's radius, carried by the wind or not
    const disc = this.map ? discOf(this.map) : null;
    const dc = disc ? localFrame({ lng: this.home[0], lat: this.home[1] })(disc.centre[0], disc.centre[1]) : null;
    let n = 0;
    for (const tree of this.placed) {
      // A tree whose ground is not known yet lets no petal go (null over wrong: not at 0, under the relief).
      if (tree.ground === null) continue;
      for (let i = 0; i < this.perTree; i++) {
        const p = petalAt(i, tree.seed, t, wind, look, grounded);
        if (!p || p.scale <= 0.01) continue;
        // The ground under a petal: the tree's own, plus the slope times how far down the wind it has gone.
        const along = speed > 1e-6 ? (p.x * wind[0] + p.y * wind[1]) / speed : 0;
        q.copy(face).multiply(qa.setFromAxisAngle(zAxis, p.spin)).multiply(qa.setFromAxisAngle(xAxis, p.flutter));
        const s = side * p.scale;
        if (disc && dc && Math.hypot(tree.x + p.x - dc[0], tree.y + p.y - dc[1]) > disc.radius) continue;
        mtx.compose(pos.set(tree.x + p.x, tree.y + p.y, tree.ground + tree.slope * along + p.z), q, scl.set(s * 0.78, s, s));
        mesh.setMatrixAt(n++, mtx);
      }
    }
    mesh.count = n; mesh.instanceMatrix.needsUpdate = true;
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const m = this.map;
    if (!this.renderer || !m || !this.mesh || !this.placed.length) return;
    if (args.defaultProjectionData.projectionTransition > 0.01 || m.getZoom() < this.look.minZoom) return;
    const frozen = this.still && !exporting();
    const t = exporting() ? animSeconds() - this.look.startAt : animSeconds() - this.start;
    // The symbols shrink away over the half zoom level above `minZoom`, so a pull-back never pops them off.
    const zf = Math.min(1, Math.max(0, (m.getZoom() - this.look.minZoom) / 0.5));
    this.readGroundsIfDue();
    const side = petalSide(0.46 * this.look.size, this.look.minPx, metersPerPixel(m.getCenter().lat, m.getZoom())) * zf * zf * (3 - 2 * zf);
    this.place(frozen ? 0 : t, frozen, side, m.getBearing(), m.getPitch());
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
    if (!frozen) m.triggerRepaint();
  }
}
