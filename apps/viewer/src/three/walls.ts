// Walls of buildings for the lit windows: footprints become vertical quads in local metres around an
// origin, with UVs in metres (u = distance along the wall, v = height), so the shader can draw floors and windows at
// real sizes. Pure geometry, no Three.js; tested.

export type Ring = [number, number][]; // local metres, x east, y north

export interface WallBuffers { positions: Float32Array; uvs: Float32Array; seeds: Float32Array; floors: Float32Array; normals: Float32Array; edges: Float32Array; count: number } // normals: outward, x y per vertex; edges: see buildWalls

/** Signed area: positive when counter-clockwise. */
export function ringArea(ring: Ring): number {
  let a = 0;
  for (let i = 0; i < ring.length - 1; i++) a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  return a / 2;
}

/**
 * Two triangles per edge, pushed `offset` metres outward so they sit just in front of the map's own extrusion.
 * `lit` is the height (m) the windows may reach: the full height when it is known, the ground floor otherwise. `base`
 * (a building part's, m) lifts the wall's foot; v stays the height above the ground, so storeys line up across parts.
 * `edges` holds per vertex the wall's own frame, so a shader can fit whole bays between its corners: the distance from
 * the wall's first corner, the wall's length, its index in the ring and `pier` (m of plain masonry at each corner),
 * or -1 for a wall in `party` (the indices of the ring's edges shared with a neighbour: no windows there).
 */
export function buildWalls(buildings: { ring: Ring; height: number; lit: number; seed: number; base?: number; pier?: number; party?: Set<number>; /** The ground's height under the building (3D terrain), added to z; the uvs stay heights above the base. */ ground?: number; /** Per edge, on its tile's clip line (no wall there; the along-wall coordinate runs on). */ cut?: boolean[]; /** The shortest edge given a wall (0.5 m when missing; a bollard's 0.2 m faces need less). */ minEdge?: number }[], offset = 0.25): WallBuffers {
  const pos: number[] = [], uv: number[] = [], seed: number[] = [], floors: number[] = [], nrm: number[] = [], edges: number[] = [];
  for (const b of buildings) {
    const r = b.ring;
    if (r.length < 4) continue;
    const ccw = ringArea(r) > 0 ? 1 : -1;
    let along = 0;
    for (let i = 0; i < r.length - 1; i++) {
      const [x0, y0] = r[i], [x1, y1] = r[i + 1];
      const dx = x1 - x0, dy = y1 - y0;
      const len = Math.hypot(dx, dy);
      if (len < (b.minEdge ?? 0.5)) continue;
      if (b.cut?.[i]) { along += len; continue; }
      // outward normal: right of the edge for a counter-clockwise ring
      const nx = (dy / len) * ccw * offset, ny = (-dx / len) * ccw * offset;
      const a = [x0 + nx, y0 + ny], c = [x1 + nx, y1 + ny];
      const h = b.height, z = b.base ?? 0, g = b.ground ?? 0;
      const quad = [[a[0], a[1], z + g, along, z], [c[0], c[1], z + g, along + len, z], [c[0], c[1], h + g, along + len, h],
        [a[0], a[1], z + g, along, z], [c[0], c[1], h + g, along + len, h], [a[0], a[1], h + g, along, h]];
      for (const [x, y, z, u, v] of quad) { pos.push(x, y, z); uv.push(u, v); seed.push(b.seed); floors.push(b.lit); nrm.push((dy / len) * ccw, (-dx / len) * ccw); edges.push(u - along, len, i, b.party?.has(i) ? -1 : b.pier ?? 0); }
      along += len;
    }
  }
  return { positions: new Float32Array(pos), uvs: new Float32Array(uv), seeds: new Float32Array(seed), floors: new Float32Array(floors), normals: new Float32Array(nrm), edges: new Float32Array(edges), count: pos.length / 3 };
}

/**
 * The party walls (after slop-newyork's lot-line walls, MIT, here from the real footprints): an edge of one ring
 * that lies along an edge of another ring, within `tol` metres and nearly parallel, over most of its length, is a wall
 * shared with the neighbour, so it has no windows (the terraced houses of a city centre). Returns, per ring, the indices
 * of its shared edges. Edges are bucketed on a grid so the check stays near linear.
 */
export function partyWalls(rings: Ring[], tol = 0.3): Set<number>[] {
  const CELL = 20;
  const grid = new Map<string, [number, number][]>(); // cell -> [ring, edge]
  const key = (x: number, y: number) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
  rings.forEach((r, ri) => {
    for (let i = 0; i < r.length - 1; i++) {
      const x0 = Math.min(r[i][0], r[i + 1][0]) - tol, x1 = Math.max(r[i][0], r[i + 1][0]) + tol;
      const y0 = Math.min(r[i][1], r[i + 1][1]) - tol, y1 = Math.max(r[i][1], r[i + 1][1]) + tol;
      for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) for (let cy = Math.floor(y0 / CELL); cy <= Math.floor(y1 / CELL); cy++) {
        const k = `${cx},${cy}`;
        let list = grid.get(k);
        if (!list) grid.set(k, (list = []));
        list.push([ri, i]);
      }
    }
  });
  // Distance from p to the segment a-b.
  const toSeg = (px: number, py: number, a: [number, number], b: [number, number]) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / l2)) : 0;
    return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy);
  };
  return rings.map((r, ri) => {
    const out = new Set<number>();
    for (let i = 0; i < r.length - 1; i++) {
      const a = r[i], b = r[i + 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.5) continue;
      // Three points along the edge (a quarter, the middle, three quarters) must all touch the same neighbouring edge.
      const pts = [0.25, 0.5, 0.75].map((t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] as const);
      const near = grid.get(key(pts[1][0], pts[1][1])) ?? [];
      for (const [rj, j] of near) {
        if (rj === ri) continue;
        const c = rings[rj][j], d = rings[rj][j + 1];
        const l2 = Math.hypot(d[0] - c[0], d[1] - c[1]);
        if (l2 < 0.5) continue;
        const cos = Math.abs(((b[0] - a[0]) * (d[0] - c[0]) + (b[1] - a[1]) * (d[1] - c[1])) / (len * l2));
        if (cos < 0.98) continue;
        if (pts.every(([x, y]) => toSeg(x, y, c, d) <= tol)) { out.add(i); break; }
      }
    }
    return out;
  });
}

/** The TypeScript twin of the bay fit in WINDOW_FRAG (city-shaders.ts), for the tests: the corner pier actually used,
 *  the whole number of bays between the piers and their width. */
export function fitBays(len: number, pier: number, spacing: number): { pier: number; bays: number; width: number } {
  const p = Math.min(Math.max(pier, 0), len * 0.2);
  const inner = len - 2 * p;
  const bays = Math.max(Math.floor(inner / spacing + 0.5), 1);
  return { pier: p, bays, width: inner / bays };
}

/** A stable number in [0, 1) from a building id, so a window keeps its light between frames and reloads. */
export function seedOf(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 100000) / 100000;
}

/** Share of windows lit at a local hour: the evening peak, the late night low, the early risers (a model, labelled so). */
export function litShare(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 7 && h < 16) return 0.06;
  if (h >= 16 && h < 19) return 0.06 + (h - 16) / 3 * 0.5;
  if (h >= 19 && h < 23) return 0.56 - (h - 19) / 4 * 0.16;
  if (h >= 23 || h < 2) return 0.4 - ((h >= 23 ? h - 23 : h + 1) / 3) * 0.25;
  if (h < 5) return 0.15 - (h - 2) / 3 * 0.07;
  return 0.08 + (h - 5) / 2 * 0.17;
}

/** The edges of the buildings as line segments: every corner from the ground to the roof, and the roof outline. */
/** `cut`: per edge of the ring, whether it lies on its tile's clip line
 *  (core/tile-cut.ts): no roof outline along it and no corner line at its ends (the cut points are no corners). */
export function buildEdges(buildings: { ring: Ring; height: number; ground?: number; cut?: boolean[] }[]): Float32Array {
  const out: number[] = [];
  for (const b of buildings) {
    const r = b.ring, g = b.ground ?? 0;
    if (r.length < 4) continue;
    for (let i = 0; i < r.length - 1; i++) {
      const [x0, y0] = r[i], [x1, y1] = r[i + 1];
      const cut = b.cut?.[i], before = b.cut?.[i === 0 ? r.length - 2 : i - 1];
      if (!cut && !before) out.push(x0, y0, g, x0, y0, b.height + g);
      if (!cut) out.push(x0, y0, b.height + g, x1, y1, b.height + g);
    }
  }
  return new Float32Array(out);
}
