// The frames a 3D Tiles set crosses on its way to MapLibre's clip space, when it is drawn in the map's own WebGL
// context (tiles-gl-layer.ts):
//   1. the TILESET frame: earth-centered (ECEF, meters) for a georeferenced set, or the set's own east-north-up meters
//      (z up, the 3D Tiles convention) for one without a georeference, stood at an anchor;
//   2. the layer's SCENE: meters around the layer's origin, x east, y north, z up (three/layer-camera.ts localFrame);
//      ECEF goes there through the inverse of the east-north-up frame at the set's center (placement.ts ecefToLocal);
//   3. MERCATOR, MapLibre's world: the origin matrix (a translation and one Mercator meter, y flipped) then the map's
//      main matrix, to clip space.
// Heights: the scene stays metric (the tileset renderer measures distances in it to pick tiles; a stretched axis would
// bias every pick). A vertical exaggeration is put in the CAMERA's matrix (main x origin x stretch), not in the
// tiles' model matrix, so the tile group keeps a uniform scale; the LOD camera is measured from that same product
// (clip-camera.ts) and sees the stretched scene exactly.
// Two vertical modes:
//   - 'lift' (default, objects: buildings, monuments, a point cloud of a street): the set keeps its true heights; its
//     lowest point is stood on the ground at its anchor (the terrain's height there, which MapLibre gives already
//     exaggerated, or 0 on a flat map). Like MapLibre's own extrusions, which sit on the exaggerated terrain without
//     being stretched.
//   - 'stretch' (ground-like sets: a terrain mesh, a riverbed survey): heights above sea level times the exaggeration,
//     as the terrain is drawn; heights above the ellipsoid minus `geoid` (the geoid's height there, ~40 m around Cluj;
//     0 when unknown: said on the layer's line). On a flat map the set's lowest point sits at 0, as in 'lift'.
// Pure math on `three` (frames.test.ts).
import { Box3, Matrix4, Vector3 } from 'three';
import { ecefToLocal } from '../gpu/placement';

export type VerticalMode = 'lift' | 'stretch';

export interface VerticalInput {
  mode: VerticalMode;
  /** The map's terrain, or null with the terrain off. */
  terrain: { exaggeration: number } | null;
  /** The terrain's height at the set's anchor as MapLibre gives it (already times the exaggeration); null when the
   *  terrain is off or its tile has not loaded yet. */
  groundExaggerated: number | null;
  /** The set's lowest point, in its own vertical (meters above the ellipsoid for a georeferenced set). */
  base: number;
  /** The geoid's height above the ellipsoid at the set (meters); 0 when unknown. */
  geoid: number;
  /** Extra meters up (the link's `tiles-at` third value), real meters. */
  lift: number;
}

/** Where the set's vertical goes in the scene: scene z = stretch x (u + offset), u its own height. */
export interface VerticalPlacement { offset: number; stretch: number }

export function verticalPlacement(i: VerticalInput): VerticalPlacement {
  const e = i.terrain && Number.isFinite(i.terrain.exaggeration) && i.terrain.exaggeration > 0 ? i.terrain.exaggeration : null;
  if (i.mode === 'stretch' && e !== null) return { offset: -i.geoid + i.lift / e, stretch: e };
  const ground = e !== null && i.groundExaggerated !== null && Number.isFinite(i.groundExaggerated) ? i.groundExaggerated : 0;
  return { offset: ground - i.base + i.lift, stretch: 1 };
}

/** The vertical stretch as a matrix (scene z times `s`). */
export const stretchMatrix = (s: number, out = new Matrix4()) => out.makeScale(1, 1, s);

/** The tileset frame to the scene, the set's center falling at `at` (scene meters east, north) with its vertical moved
 *  by `offset`. `enu`: the east-north-up frame at the set's center at height 0 (ENU to ECEF), for a georeferenced set;
 *  null for a set in its own east-north-up meters. */
export function tilesetToScene(enu: Matrix4 | null, at: [number, number], offset: number, out = new Matrix4()): Matrix4 {
  return enu ? ecefToLocal(enu, [at[0], at[1], offset], out) : out.makeTranslation(at[0], at[1], offset);
}

/** MapLibre's Mercator is on a sphere (radius 6,371,008.8 m); the ENU meters of a georeferenced set are on the WGS84
 *  ellipsoid, where a meter east at the set's latitude is a little shorter in longitude (prime vertical radius N) and
 *  a meter north in latitude (meridian radius M). Without this, a set drawn by its ENU meters is ~0.3 % too large
 *  across at Cluj's latitude (0.4 m on 150 m: a facade off its footprint). [east, north] factors, scene meters to the
 *  sphere's; 1 for a local set. */
export function sphereScale(latDeg: number): [number, number] {
  const A = 6378137, E2 = 0.00669437999014, R = 6371008.8;
  const s = Math.sin(latDeg * Math.PI / 180), w = 1 - E2 * s * s;
  const N = A / Math.sqrt(w), Mr = (A * (1 - E2)) / (w * Math.sqrt(w));
  return [R / N, R / Mr];
}

/** The camera matrix the layer draws with and measures its LOD camera from: main (Mercator to clip) x origin (scene
 *  meters to Mercator) x [the ellipsoid-to-sphere factors east, north (sphereScale)] x the vertical stretch. The tile
 *  group's own matrix stays rigid (uniform scale), as 3d-tiles-renderer expects for its error metric. */
export function sceneToClip(main: ArrayLike<number>, origin: Matrix4, stretch: number, out = new Matrix4(), sphere: [number, number] = [1, 1]): Matrix4 {
  return out.fromArray(main as number[]).multiply(origin).multiply(S.makeScale(sphere[0], sphere[1], stretch));
}
const S = new Matrix4();

const CORNER = new Vector3();
const TO_UP = new Matrix4();
/** The lowest of a box's eight corners in a vertical frame: `box` in its own frame `boxMatrix` (3d-tiles-renderer's
 *  oriented bounding box of the root), `toUp` from the tileset frame to one whose z is up (the inverse of the ENU frame
 *  for a georeferenced set, identity for a local one). */
export function lowestUp(box: Box3, boxMatrix: Matrix4, toUp: Matrix4 | null): number {
  TO_UP.copy(toUp ?? IDENTITY).multiply(boxMatrix);
  let low = Infinity;
  for (let c = 0; c < 8; c++) {
    CORNER.set(c & 1 ? box.max.x : box.min.x, c & 2 ? box.max.y : box.min.y, c & 4 ? box.max.z : box.min.z).applyMatrix4(TO_UP);
    low = Math.min(low, CORNER.z);
  }
  return low;
}
const IDENTITY = new Matrix4();
