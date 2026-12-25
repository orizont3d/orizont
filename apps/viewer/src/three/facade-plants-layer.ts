// Real 3D plants at the windows the facade shader dresses with vegetation: a
// slim concrete planter on the storey's slab under the window, 3 to 6 shrubs on it, a trail over the edge or a
// climber beside the window on some., realism: the shrubs are the city trees' foliage at shrub size
// (foliage-cards.ts: crossed alpha-tested ez-tree leaf cards, normals bent outward, a fake occlusion low down, a wind
// sway on the clip's clock), four variants (round box shrub, tall grass, trailing creeper, flowering), each turned,
// scaled +/-25 % and tinted by its seed, a near and a far level of detail. Built from the walls the volumes just built
// (facade-walls.ts hook), never per frame; drawn only on close views (zoom >= 17; below it the shader's painting is
// the plants) and within 250 m of the view, at most 6000 instances, one draw per variant and level (at most 9).
// Illustrative, as the shader's plants are.
import { mapTransform } from '../map/map-transform';
import * as THREE from 'three';
import { MercatorCoordinate, type CustomLayerInterface, type CustomRenderMethodInput, type Map as MLMap } from 'maplibre-gl';
import { drawLayer } from './layer-camera';
import { releaseSharedRenderer, sharedMapRenderer } from './shared-renderer';
import { facadeWallsHooks, lastFacadeWalls, placePiece, plantSpots, plantsNear, type FacadeWallsBuilt, type PlantPiece } from './facade-walls';
import { fxOf } from '../core/fx';
import { prefersReducedMotion } from '../core/motion';
import { nextFrame } from '../map/frame-cap';
import { foliageClock, foliageMaterial, foliageUniforms, instanceJitter, planterMaterial, seed01, PLANTER_GREYS, SHRUB_KINDS, shrubGeometry, shrubVariant, type Lod, type ShrubKind } from './foliage-cards';
import type { Theme } from '../core/types';

export const FACADE_PLANTS_3D = { minZoom: 17, radius: 250, cap: 6000, near: 90 };
const ID = 'three:facade-plants';

// Fresh greens like the day's trees (lightened towards #9ccf5a); Color.set takes sRGB hex to linear, and the
// renderer's sRGB output takes it back, so the hex is what is seen under a white light.
const LEAF_DARK = new THREE.Color('#5fa84a'), LEAF_LIGHT = new THREE.Color('#a8d862'); // Lighter, as the park lawn
const POTS = PLANTER_GREYS.map((h) => new THREE.Color(h));

/** A leaf piece's seed (its wall, its place along it and its height, to the centimetre): the variant, the turn, the
 *  scale and the tint come from it, the same on every build. */
export function pieceSeed(p: PlantPiece): [number, number, number] { return [p.wall, Math.round(p.along * 100), Math.round(p.z * 100)]; }
/** A leaf piece's shrub variant (deterministic by its seed and its role). */
export const pieceVariant = (p: PlantPiece): ShrubKind => shrubVariant(seed01(...pieceSeed(p)), p.role);

export class FacadePlantsLayer implements CustomLayerInterface {
  readonly id = ID;
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private gl?: WebGLRenderingContext | WebGL2RenderingContext;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private built?: FacadeWallsBuilt;
  private key = '';
  private pots?: THREE.InstancedMesh;
  /** One mesh per shrub variant and level of detail that has pieces. */
  private leaves: THREE.InstancedMesh[] = [];
  private potGeom = new THREE.BoxGeometry(2, 2, 2);
  private leafGeoms = new Map<string, THREE.BufferGeometry>();
  private still = prefersReducedMotion();
  private leafU = foliageUniforms(1, 0.35);
  private potMat = planterMaterial();
  private leafMat = foliageMaterial(this.leafU);
  private sun = new THREE.DirectionalLight('#fff6e8', 1.6);
  private sky = new THREE.HemisphereLight('#dfeaff', '#5b5141', 1.1);
  private hook = (b: FacadeWallsBuilt) => { if (b.map !== this.map) return; this.built = b; this.origin.copy(b.origin); this.key = ''; this.map?.triggerRepaint(); };
  /** Instances and draw calls of the last build (for the report and the tests). */
  stats = { planters: 0, leaves: 0, draws: 0 };

  constructor() { this.scene.add(this.sun, this.sun.target, this.sky); }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map; this.gl = gl; this.renderer = sharedMapRenderer(map, gl);
    facadeWallsHooks.add(this.hook);
    const last = lastFacadeWalls.get(map);
    if (last) this.hook(last);
  }

  onRemove() {
    facadeWallsHooks.delete(this.hook);
    this.clear();
    this.potGeom.dispose(); for (const g of this.leafGeoms.values()) g.dispose(); this.leafGeoms.clear();
    this.potMat.dispose(); this.leafMat.dispose();
    releaseSharedRenderer(this.gl); this.renderer = undefined; this.gl = undefined; this.map = undefined;
  }

  private clear() {
    for (const m of [this.pots, ...this.leaves]) if (m) { this.scene.remove(m); m.dispose(); }
    this.pots = undefined; this.leaves = [];
    this.stats = { planters: 0, leaves: 0, draws: 0 };
  }

  private leafGeom(kind: ShrubKind, lod: Lod) {
    const k = `${kind}|${lod}`;
    let g = this.leafGeoms.get(k);
    if (!g) { g = shrubGeometry(kind, lod); this.leafGeoms.set(k, g); }
    return g;
  }

  /** The instances for the walls last built and the shader's current choice (uCell, uPlants, uGlassFromH). */
  private build(m: MLMap, b: FacadeWallsBuilt) {
    this.clear();
    const u = b.uniforms;
    const spots = plantSpots(b.walls, { cellW: u.uCell.value.x, cellH: u.uCell.value.y, share: u.uPlants.value, glassFromH: u.uGlassFromH.value });
    if (!spots.length) return;
    // the camera's ground point and the view's centre, in the volumes' local metres
    const inv = this.origin.clone().invert();
    const local = (c: MercatorCoordinate) => { const v = new THREE.Vector3(c.x, c.y, 0).applyMatrix4(inv); return [v.x, v.y] as [number, number]; };
    const centre = local(MercatorCoordinate.fromLngLat(m.getCenter(), 0));
    let from = centre;
    try { const ll = mapTransform(m).getCameraLngLat(); if (ll) from = local(MercatorCoordinate.fromLngLat(ll, 0)); } catch { /* the centre alone */ }
    const { planters, leaves } = plantsNear(b.walls, spots, from, centre, FACADE_PLANTS_3D.radius, FACADE_PLANTS_3D.cap);
    this.pots = this.instanced(this.potGeom, this.potMat, b, planters, false, (t, c) => c.copy(POTS[Math.min(POTS.length - 1, Math.floor(t * POTS.length))]));
    // the leaves by variant and level of detail (near within FACADE_PLANTS_3D.near of the view's centre)
    const groups = new Map<string, PlantPiece[]>();
    for (const p of leaves) {
      const [x, y] = placePiece(b.walls, p);
      const lod: Lod = Math.hypot(x - centre[0], y - centre[1]) <= FACADE_PLANTS_3D.near ? 'near' : 'far';
      const k = `${pieceVariant(p)}|${lod}`;
      const g = groups.get(k); if (g) g.push(p); else groups.set(k, [p]);
    }
    for (const kind of SHRUB_KINDS) for (const lod of ['near', 'far'] as Lod[]) {
      const ps = groups.get(`${kind}|${lod}`);
      const mesh = ps && this.instanced(this.leafGeom(kind, lod), this.leafMat, b, ps, true, (t, c, tint) => c.copy(LEAF_DARK).lerp(LEAF_LIGHT, 0.45 + 0.55 * (0.6 * t + 0.4 * tint)));
      if (mesh) this.leaves.push(mesh);
    }
    this.stats = { planters: planters.length, leaves: leaves.length, draws: (planters.length ? 1 : 0) + this.leaves.length };
  }

  private instanced(geom: THREE.BufferGeometry, mat: THREE.Material, b: FacadeWallsBuilt, pieces: PlantPiece[], jitter: boolean, tint: (t: number, c: THREE.Color, k: number) => void) {
    if (!pieces.length) return undefined;
    const mesh = new THREE.InstancedMesh(geom, mat, pieces.length);
    const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), z = new THREE.Vector3(0, 0, 1), c = new THREE.Color();
    pieces.forEach((piece, i) => {
      const [x, y, h, a] = placePiece(b.walls, piece);
      // the foot stays on the soil (a trail: its top on the rim)
      // per leaf piece: a turn (a flip and a small yaw, the piece stays inside its box), a scale +/-25 % (never further
      // out of the wall than its box), a tint, all by its seed
      const j = jitter ? instanceJitter(...pieceSeed(piece)) : { turn: 0, scale: 1, tint: 0 };
      const turn = jitter ? (j.turn > Math.PI ? Math.PI : 0) + (j.turn / Math.PI - Math.floor(j.turn / Math.PI) - 0.5) * 0.5 : 0;
      mesh.setMatrixAt(i, mx.compose(p.set(x, y, h + (jitter ? (piece.role === 'trail' ? -1 : 1) * piece.sz * (j.scale - 1) : 0)), q.setFromAxisAngle(z, a + turn), s.set(piece.sx * j.scale, piece.sy * Math.min(1, j.scale), piece.sz * j.scale)));
      tint(piece.tone, c, j.tint); mesh.setColorAt(i, c);
    });
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    return mesh;
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const m = this.map, b = this.built;
    if (!this.renderer || !m || !b || m.getZoom() < FACADE_PLANTS_3D.minZoom) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    const u = b.uniforms;
    const key = `${u.uCell.value.x},${u.uCell.value.y},${u.uPlants.value},${u.uGlassFromH.value}`;
    if (key !== this.key) { this.key = key; this.build(m, b); }
    if (!this.pots && !this.leaves.length) return;
    this.leafU.uTime.value = foliageClock(this.still);
    this.leafU.uWind.value = this.still ? 0 : 1;
    // the same sun as the walls (volumes' uSun, local frame), softer sky at night
    const sv = u.uSun.value, up = Math.min(Math.max(sv.z * 6, 0), 1);
    this.sun.position.copy(sv).multiplyScalar(100); this.sun.intensity = 1.6 * up;
    this.sky.intensity = 0.25 + 0.85 * up;
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
    // the wind asks for the next frame (on the export's own frames while exporting)
    if (!this.still && this.leaves.length) nextFrame(m);
  }
}

const layerOf = new WeakMap<MLMap, FacadePlantsLayer>();
/** On while fx.facadePlants is on with real3d; the volumes must be drawn (they hand over the walls). */
export async function setFacadePlants(m: MLMap, theme: Theme, before?: string) {
  const fx = fxOf(theme);
  const want = fx.facadePlants.enabled && fx.facadePlants.real3d && fx.extrusion.shader;
  const has = layerOf.get(m);
  if (!want) { if (has && m.getLayer(ID)) m.removeLayer(ID); layerOf.delete(m); return; }
  if (has) { if (!m.getLayer(ID) && m.getStyle()) m.addLayer(has, before); return; }
  if (!m.getStyle()) return;
  const layer = new FacadePlantsLayer();
  m.addLayer(layer, before);
  layerOf.set(m, layer);
}
