// The cars' lanes as pure
// numbers, so the cars layer (three/cars-layer.ts) and its tests share them.
// 1. Only the carriageway: the classes that carry cars and have a drawn width (three/roads.ts ROAD_METRES: motorway to
//    minor); service ways (car park aisles, driveways), tracks, paths, footways, cycleways and tunnels carry none.
//    A two-way street keeps its lanes right of the centre line for each direction (right-hand traffic, laneLayout); a
//    one-way street (OpenMapTiles oneway 1 / -1) spreads its lanes over the whole width in its one direction.
// 2. On the drawn road: the lanes are densified (~6 m) and the ground is sampled under every point, at the centre and
//    at both outer edges of the street as the street surface samples it (three/street-surface-layer.ts), so a lane's
//    height follows the slope along and across the street; plus the surface's own lift when it is drawn. Before, a
//    whole lane (a tile's way, often hundreds of metres) stood at the height of its first point: on Cluj-Napoca's
//    slopes the cars floated metres over the road downhill of it (and sank uphill).
import { chordGround } from './drape';
import { DRAPE_FLAG } from './drape-flag';
import { laneLayout, ROAD_METRES } from '../three/roads';
import { densify, STREET_SURFACE } from './street-surface';
import { keepOutsidePark, type ParkPolygon } from './inside-park';

/** The classes cars drive on (OpenMapTiles transportation): the rest (service, track, path, ...) carries none. */
export const CAR_CLASSES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor'];

/** A car's half length and half width (m), as the sedan model is built (three/transit-models.ts sedanGeometry). */
export const CAR_HALF = { len: 2.22, wid: 0.9 };

/** The lanes of a street of class `cls`: each lane's offset right of its direction of travel (m) and its direction
 *  along the line (1 = as drawn, -1 = against it). Empty for a class that carries no cars. */
export function carLanes(cls: string, oneway = 0, own?: { width?: number; lanes?: number[] }): { offset: number; dir: 1 | -1 }[] {
  if (!CAR_CLASSES.includes(cls)) return [];
  const width = own?.width ?? ROAD_METRES[cls];
  // A profile's own lanes (offsets right of the axis, the same each way; one way only on a one-way street).
  if (own?.lanes?.length) return (oneway === 1 || oneway === -1 ? [oneway as 1 | -1] : ([1, -1] as const)).flatMap((dir) => own.lanes!.map((offset) => ({ offset, dir: dir as 1 | -1 })));
  if (oneway === 1 || oneway === -1) {
    const count = Math.max(1, Math.floor(width / 2.75)), w = width / count;
    return Array.from({ length: count }, (_, k) => ({ offset: -width / 2 + w / 2 + k * w, dir: oneway as 1 | -1 }));
  }
  const lay = laneLayout(width / 2);
  const out: { offset: number; dir: 1 | -1 }[] = [];
  for (const dir of [1, -1] as const) for (let k = 0; k < lay.count; k++) out.push({ offset: lay.first + k * lay.width, dir });
  return out;
}

/** The ground's height at a lane `left` metres left of the centre line (signed; - = right), between the centre's
 *  height and the outer edge's on that side, `reach` metres out (linear, as the street surface lays its quads). */
export function acrossHeight(zc: number, zLeft: number, zRight: number, left: number, reach: number): number {
  if (reach <= 0) return zc;
  return zc + ((left >= 0 ? zLeft : zRight) - zc) * Math.min(1, Math.abs(left) / reach);
}

export interface Lane {
  pts: [number, number][]; at: number[]; z: number[]; length: number; offset: number; dir: 1 | -1; seed: number;
  /** The merged graph (buildLaneGraph): the lane's own key from its place (end nodes, side, offset), the same whatever
   *  else is loaded; the lanes a car may take at its end (no U turn but at a dead end); its line in lng / lat. */
  key?: string; next?: number[]; ll?: [number, number][];
}
export interface CarRoad { cls: string; oneway?: number; /** The carriageway's width and the lanes' offsets per direction, over the class's. */ width?: number; lanes?: number[]; brunnel?: string; coords: [number, number][]; /** OpenMapTiles `service` (parking_aisle, driveway, ...). */ service?: string }

const hash = (a: number, b: number) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };

/** The lanes of the roads: points in local metres (`toLocal`), the height of the drawn road under every point (`ground`
 *  in metres above the sea, `lift` the surface's own lift over it). The seed from the road's own place (lng / lat), so
 *  the same road keeps the same cars when the lanes are rebuilt under a moving camera. */
export function buildLanes(roads: CarRoad[], toLocal: (lng: number, lat: number) => [number, number], ground: (lng: number, lat: number) => number, lift = 0, cap = 3000): Lane[] {
  const out: Lane[] = [];
  for (const r of roads) {
    if (r.brunnel === 'tunnel' || r.coords.length < 2) continue;
    const lanes = carLanes(r.cls, r.oneway, r);
    if (!lanes.length) continue;
    const ll = densify(r.coords, 6 / 111320);
    const pts = ll.map(([x, y]) => toLocal(x, y));
    const at = [0];
    for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const length = at[at.length - 1];
    if (length < 1) continue;
    // The ground at the centre and at both outer edges (the carriageway and the footway), as the street surface.
    const reach = (r.width ?? ROAD_METRES[r.cls]) / 2 + STREET_SURFACE.walkWidth;
    const zc: number[] = [], zl: number[] = [], zr: number[] = [];
    const kx = 1 / (111320 * Math.cos((ll[0][1] * Math.PI) / 180)), ky = 1 / 111320;
    for (let i = 0; i < ll.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len; // left of the line
      const [lng, lat] = ll[i];
      zc.push(ground(lng, lat));
      zl.push(ground(lng + nx * reach * kx, lat + ny * reach * ky));
      zr.push(ground(lng - nx * reach * kx, lat - ny * reach * ky));
    }
    lanes.forEach(({ offset, dir }, k) => {
      const left = -offset * dir; // right of the travel direction, as metres left of the drawn line
      const z = zc.map((c, i) => acrossHeight(c, zl[i], zr[i], left, reach) + lift);
      out.push({ pts, at, z, length, offset, dir, seed: hash(length, k * dir + r.coords[0][0] * 1e4 + r.coords[0][1] * 1e3) });
    });
    if (out.length > cap) break;
  }
  return out;
}

/** A point `s` metres along a lane's line (its own direction of travel decides the side): the position in its lane,
 *  the drawn road's height there and the direction of travel (unit). */
export function laneAt(l: Lane, along: number): { x: number; y: number; z: number; hx: number; hy: number } {
  const s = Math.max(0, Math.min(l.length, l.dir === 1 ? along : l.length - along));
  let j = 1;
  while (j < l.at.length - 1 && l.at[j] < s) j++;
  const [ax, ay] = l.pts[j - 1], [bx, by] = l.pts[j], seg = Math.max(1e-6, l.at[j] - l.at[j - 1]), u = Math.min(1, Math.max(0, (s - l.at[j - 1]) / seg));
  const dx = (bx - ax) / seg, dy = (by - ay) / seg;
  // Right of the direction of travel (dx, dy) * dir is (dy, -dx) * dir.
  const nx = dy * l.dir, ny = -dx * l.dir;
  return { x: ax + (bx - ax) * u + nx * l.offset, y: ay + (by - ay) * u + ny * l.offset, z: l.z[j - 1] + (l.z[j] - l.z[j - 1]) * u, hx: dx * l.dir, hy: dy * l.dir };
}

// The tiles cut a way into pieces (and overlap by their buffer), and OpenMapTiles splits it where its tags change:
// the pieces are merged by their shared vertices (a vertex is the same lng / lat in two tiles of a zoom), cut only at
// junctions (a vertex two ways share, or an end), each stretch kept once. A car at a lane's end goes on onto a lane
// leaving that node (core/car-flow.ts), never back the way it came but at a dead end.

/** A node's key: lng / lat to ~0.5 m, so the same vertex in two tile pieces is one node. */
export const nodeKey = (lng: number, lat: number) => `${Math.round(lng * 2e5)},${Math.round(lat * 2e5)}`;

/** The roads cut into stretches between junctions, merged across tile pieces and ways, each stretch once (the
 *  duplicates of the tiles' overlap dropped, and the stubs the overlap leaves: a dead end that runs on top of another
 *  stretch from the same node). */
export function mergeRoads(roads: CarRoad[]): (CarRoad & { a: string; b: string })[] {
  const use = new Map<string, number>();
  const kept = roads.filter((r) => r.brunnel !== 'tunnel' && r.coords.length >= 2 && carLanes(r.cls, r.oneway).length);
  for (const r of kept) {
    const seen = new Set<string>();
    r.coords.forEach(([x, y], i) => {
      const k = nodeKey(x, y);
      if (seen.has(k)) return;
      seen.add(k);
      use.set(k, (use.get(k) ?? 0) + (i === 0 || i === r.coords.length - 1 ? 2 : 1));
    });
  }
  const out: (CarRoad & { a: string; b: string })[] = [];
  const done = new Set<string>();
  for (const r of kept) {
    let piece: [number, number][] = [r.coords[0]];
    for (let i = 1; i < r.coords.length; i++) {
      const c = r.coords[i];
      if (nodeKey(c[0], c[1]) === nodeKey(piece[piece.length - 1][0], piece[piece.length - 1][1])) continue;
      piece.push(c);
      const k = nodeKey(c[0], c[1]);
      if (i === r.coords.length - 1 || (use.get(k) ?? 0) > 1) {
        const a = nodeKey(piece[0][0], piece[0][1]), mid = piece[Math.floor(piece.length / 2)];
        // The same stretch from another tile: the same two ends and the same middle (in either direction).
        const id = [a, k].sort().join('|') + '|' + (piece.length > 2 ? nodeKey(mid[0], mid[1]) : '') ;
        const idr = [a, k].sort().join('|') + '|' + (piece.length > 2 ? nodeKey(piece[Math.ceil(piece.length / 2) - 1][0], piece[Math.ceil(piece.length / 2) - 1][1]) : '');
        if (!done.has(id) && !done.has(idr) && a !== k) { done.add(id); done.add(idr); out.push({ ...r, coords: piece, a, b: k }); }
        piece = [c];
      }
    }
  }
  // The stubs: a stretch with a dead end whose first metres from its other node run along another stretch.
  const deg = new Map<string, number>();
  for (const e of out) { deg.set(e.a, (deg.get(e.a) ?? 0) + 1); deg.set(e.b, (deg.get(e.b) ?? 0) + 1); }
  const head = (e: { coords: [number, number][]; a: string }, from: string) => {
    const c = from === e.a ? e.coords : e.coords.slice().reverse();
    return Math.atan2(c[1][1] - c[0][1], (c[1][0] - c[0][0]) * Math.cos((c[0][1] * Math.PI) / 180));
  };
  return out.filter((e) => {
    const dead = deg.get(e.a) === 1 ? e.b : deg.get(e.b) === 1 ? e.a : null;
    if (!dead) return true;
    const h = head(e, dead);
    return !out.some((o) => o !== e && (o.a === dead || o.b === dead) && Math.abs(Math.atan2(Math.sin(head(o, dead) - h), Math.cos(head(o, dead) - h))) < 0.05);
  });
}

/** The lanes of the merged roads as a graph: each lane with its key and the lanes a car may take at its end. `park`:
 *  on a step where a car park is a park, its footprint; the ways inside it carry no cars (core/inside-park.ts). */
export function buildLaneGraph(roads: CarRoad[], toLocal: (lng: number, lat: number) => [number, number], ground: (lng: number, lat: number) => number, lift = 0, cap = 6000, park: ParkPolygon[] = [], uTurn = true): Lane[] {
  const edges = mergeRoads(park.length ? keepOutsidePark(roads, park) : roads);
  const lanes: Lane[] = [];
  const from: string[] = [], to: string[] = [], edge: number[] = [];
  edges.forEach((e, ei) => {
    if (lanes.length > cap) return;
    // On a bridge the lanes run between the ground at its ends (core/drape.ts), not on the river under it
    const built = buildLanes([e], toLocal, DRAPE_FLAG.enabled && e.brunnel === 'bridge' && e.coords.length >= 2 ? chordGround(e.coords, ground) : ground, lift, Infinity);
    const ll = densify(e.coords, 6 / 111320);
    for (const l of built) {
      const f = l.dir === 1 ? e.a : e.b, t = l.dir === 1 ? e.b : e.a;
      l.key = `${f}>${t}@${l.offset.toFixed(2)}`;
      l.seed = hash(seedOf(l.key), 1.7);
      l.ll = ll;
      lanes.push(l); from.push(f); to.push(t); edge.push(ei);
    }
  });
  const leaving = new Map<string, number[]>();
  from.forEach((f, i) => { const a = leaving.get(f); if (a) a.push(i); else leaving.set(f, [i]); });
  lanes.forEach((l, i) => {
    const all = leaving.get(to[i]) ?? [];
    const on = all.filter((j) => edge[j] !== edge[i]);
    // a dead end: the only way on is back; without U turns (fx.cars.uTurn false) the graph ends there and the car leaves
    l.next = on.length ? on : uTurn ? all.filter((j) => j !== i) : [];
  });
  return lanes;
}

/** A number from a string (for the seeds of the lanes' keys). */
export function seedOf(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967296;
}
