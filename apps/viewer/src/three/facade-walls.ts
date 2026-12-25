// The facade's walls as the volumes built them (three/volumes-layer.ts), for the layers that dress them in 3D, and the
// real plants on the storeys ("at the windows with vegetation, real 3D vegetation"):
// the SAME windows the facade shader picks (the block after "Plants on the storeys"), ported to TS with its float32
// hash, so a planter in 3D sits exactly where the shader paints one. Illustrative, like the shader's.
import type * as THREE from 'three';
import type { Map as MLMap } from 'maplibre-gl';

/** One wall of a building piece, in the volumes' local metres (x east, y north), its foot and top above the ground. */
export interface FacadeWall {
  x0: number; y0: number; x1: number; y1: number;
  /** The ground's height under the building (m, terrain), the wall's foot and top above it (m; the foot may be < 0). */
  ground: number; foot: number; top: number;
  /** The building's seed (walls.ts seedOf), the height its day openings reach (aLitDay), its material (aFacade.z). */
  seed: number; litDay: number; kind: number;
  /** The corner pier (m; -1 a party wall) and the wall's index (aEdge.z: i + ring * 97). */
  pier: number; index: number;
}

/** What the volumes hand over after a build: the walls, their origin, and the uniforms the shader reads. */
export interface FacadeWallsBuilt {
  map: MLMap;
  origin: THREE.Matrix4;
  walls: FacadeWall[];
  uniforms: { uCell: { value: THREE.Vector2 }; uPlants: { value: number }; uGlassFromH: { value: number }; uSun: { value: THREE.Vector3 } };
}

/** Listeners called after every volumes build with the facade on (an empty set: nothing is collected). */
export const facadeWallsHooks = new Set<(b: FacadeWallsBuilt) => void>();
/** The last walls handed over per map (a layer added after the build picks them up). */
export const lastFacadeWalls = new WeakMap<MLMap, FacadeWallsBuilt>();
export function emitFacadeWalls(b: FacadeWallsBuilt) { lastFacadeWalls.set(b.map, b); for (const f of facadeWallsHooks) f(b); }

const f32 = Math.fround;
const fract32 = (x: number) => f32(x - Math.floor(x));

/** The shader's hh (city-shaders.ts, Dave Hoskins' "Hash without Sine", MIT), step for step in float32. */
export function hh32(px: number, py: number): number {
  px = f32(px); py = f32(py);
  let a = fract32(f32(px * f32(0.1031))), b = fract32(f32(py * f32(0.1031))), c = fract32(f32(px * f32(0.1031)));
  // p3 += dot(p3, p3.yzx + 33.33)
  const k = f32(33.33);
  const d = f32(f32(f32(a * f32(b + k)) + f32(b * f32(c + k))) + f32(c * f32(a + k)));
  a = f32(a + d); b = f32(b + d); c = f32(c + d);
  return fract32(f32(f32(a + b) * c));
}

/** The shader's choice for one bay and storey: hh(vec2(cell.x, row) * 2.3 + seed * 17.0 + 11.0) <= uPlants. */
export function plantHash(cellX: number, row: number, seed: number): number {
  const s = f32(f32(f32(seed) * 17) + 11);
  return hh32(f32(f32(f32(cellX) * f32(2.3)) + s), f32(f32(f32(row) * f32(2.3)) + s));
}

export interface PlantParams { cellW: number; cellH: number; share: number; glassFromH: number }

/** A window with a planter: its wall, the bay's centre along the wall (m), its slab above the ground (m), the bay. */
export interface PlantSpot { wall: number; along: number; h: number; bayW: number; cellX: number; row: number }

/** Every planter the shader draws (windowGrid's bays, rows from the first floor up while (row + 0.25) storeys stay
 *  under litDay, no curtain wall, no party wall). */
export function plantSpots(walls: FacadeWall[], p: PlantParams): PlantSpot[] {
  const out: PlantSpot[] = [];
  if (!(p.share > 0.001) || !(p.cellW > 0) || !(p.cellH > 0)) return out;
  walls.forEach((w, wi) => {
    if (w.pier < 0) return;
    if (w.kind === 3 || (p.glassFromH > 0 && w.top >= p.glassFromH)) return;
    const len = Math.hypot(w.x1 - w.x0, w.y1 - w.y0);
    const pier = Math.min(Math.max(w.pier, 0), len * 0.2), inner = len - 2 * pier;
    if (inner < 1.2) return;
    const bays = Math.max(Math.floor(inner / p.cellW + 0.5), 1), bayW = inner / bays;
    for (let row = 1; (row + 0.25) * p.cellH <= w.litDay && row * p.cellH < w.top; row++) {
      for (let b = 0; b < bays; b++) {
        const cellX = b + w.index * 31;
        if (plantHash(cellX, row, w.seed) <= p.share) out.push({ wall: wi, along: pier + (b + 0.5) * bayW, h: row * p.cellH, bayW, cellX, row });
      }
    }
  });
  return out;
}

/** One instance in the wall's own frame: along it (m), out of it along its outward normal (m), above the ground (m),
 *  its half sizes (along, out, up), a tone 0..1. */
export interface PlantPiece { wall: number; along: number; out: number; z: number; sx: number; sy: number; sz: number; tone: number;
  /** A leaf piece's role (the shrub variant it takes, foliage-cards.ts shrubVariant): a bush on the planter, a trail
   *  over its edge, a climber beside the window. */
  role?: 'bush' | 'trail' | 'climber' }

export const PLANTER = { depth: 0.26, height: 0.26, gap: 0.01 };
/** No piece's centre further out than this (m), nor its outer side past OUT_MAX + 0.05. */
export const OUT_MAX = 1.2;

// A small integer hash for the plants' own variety (not the shader's: only the choice of windows must match).
function rnd(a: number, b: number, c: number) {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** The planter box and its 3 to 6 bushes, on some a trail hanging over its edge or a climber up beside the window. */
export function plantPieces(walls: FacadeWall[], s: PlantSpot): { planter: PlantPiece; leaves: PlantPiece[] } {
  const w = walls[s.wall];
  const seedI = Math.floor(w.seed * 100000);
  const r = (k: number) => rnd(s.cellX * 7 + k, s.row * 13 + k * 3, seedI);
  const half = Math.min(s.bayW * 0.4, 1.1);
  const D = PLANTER.depth, H = PLANTER.height;
  const planter: PlantPiece = { wall: s.wall, along: s.along, out: D / 2 + PLANTER.gap, z: w.ground + s.h + H / 2 - 0.04, sx: half, sy: D / 2, sz: H / 2, tone: r(1) };
  const top = w.ground + s.h + H - 0.04;
  const leaves: PlantPiece[] = [];
  const n = 3 + Math.floor(r(2) * 4);
  for (let i = 0; i < n; i++) {
    // Bigger bushes, 0.26-0.44 m round, standing clearly out of the facade
    const rad = 0.38 + 0.24 * r(10 + i);
    const along = s.along + (-half * 0.85 + (2 * half * 0.85) * ((i + 0.5) / n) + (r(20 + i) - 0.5) * 0.15);
    const out = Math.min(0.2 + 0.2 * r(30 + i), OUT_MAX - rad);
    const sz = rad * (1.1 + 0.4 * r(40 + i));
    leaves.push({ wall: s.wall, along, out, z: top + sz * 0.55, sx: rad, sy: rad, sz, tone: 0.55 + 0.45 * r(50 + i), role: 'bush' });
  }
  // a trail on ~60 % of the planters: 1 to 3 clusters hanging a little from its outer edge, at most 0.8 m below the slab
  if (r(3) < 0.6) {
    const k = 1 + Math.floor(r(4) * 3);
    for (let i = 0; i < k; i++) {
      const sz = 0.36 + 0.16 * r(60 + i);
      leaves.push({ wall: s.wall, along: s.along + (r(70 + i) - 0.5) * 1.6 * half, out: D + 0.04, z: top - 0.02 - 0.9 * sz, sx: 0.2, sy: 0.15, sz, tone: 0.35 + 0.3 * r(80 + i), role: 'trail' });
    }
  }
  // a climber on ~20 %: up beside the window from the planter's end, kept under the next slab and the wall's top
  if (r(5) < 0.2) {
    const room = Math.min(2.2, w.ground + w.top - 0.3 - top);
    if (room > 0.6) {
      const sz = Math.min(0.5 + 0.5 * r(90), room / 2);
      leaves.push({ wall: s.wall, along: s.along + (r(91) < 0.5 ? -1 : 1) * half * 0.9, out: 0.08, z: top + sz, sx: 0.12, sy: 0.07, sz, tone: 0.35 + 0.3 * r(92), role: 'climber' });
    }
  }
  return { planter, leaves };
}

/** The pieces near a point of view: the spots within `radius` of the segment from the camera's ground point to the
 *  view's centre (local metres), nearest first, until `cap` instances. */
export function plantsNear(walls: FacadeWall[], spots: PlantSpot[], from: [number, number], to: [number, number], radius: number, cap: number) {
  const [ax, ay] = from, bx = to[0] - ax, by = to[1] - ay, bb = bx * bx + by * by;
  const near: { s: PlantSpot; d: number }[] = [];
  for (const s of spots) {
    const w = walls[s.wall], len = Math.hypot(w.x1 - w.x0, w.y1 - w.y0) || 1;
    const x = w.x0 + (w.x1 - w.x0) * (s.along / len) - ax, y = w.y0 + (w.y1 - w.y0) * (s.along / len) - ay;
    const t = bb > 0 ? Math.min(1, Math.max(0, (x * bx + y * by) / bb)) : 0;
    const d = Math.hypot(x - t * bx, y - t * by);
    if (d <= radius) near.push({ s, d });
  }
  near.sort((p, q) => p.d - q.d);
  const planters: PlantPiece[] = [], leaves: PlantPiece[] = [];
  for (const { s } of near) {
    const p = plantPieces(walls, s);
    if (planters.length + leaves.length + 1 + p.leaves.length > cap) break;
    planters.push(p.planter); leaves.push(...p.leaves);
  }
  return { planters, leaves };
}

/** A piece's centre in the volumes' local metres (x, y, z) and its turn about z (radians, the wall's direction). */
export function placePiece(walls: FacadeWall[], p: PlantPiece): [number, number, number, number] {
  const w = walls[p.wall], dx = w.x1 - w.x0, dy = w.y1 - w.y0, len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len, nx = uy, ny = -ux; // outward: the right of the direction of travel (volumes-layer.ts)
  return [w.x0 + ux * p.along + nx * p.out, w.y0 + uy * p.along + ny * p.out, p.z, Math.atan2(dy, dx)];
}
