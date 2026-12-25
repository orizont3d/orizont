// A building that crosses a vector tile's edge comes in pieces, one per tile, each cut along its tile's clip line
// (the tile's bound plus its buffer, so two pieces overlap in a strip). Built piece by piece, the cut shows: a wall
// along the clip line, the facade's windows starting again, the roof grid changing, two roofs fighting in the strip
// ("ai grija unde sunt taiate tileurile pe harta, sa nu apara muchii"). Here the pieces are put
// back together: each is cut to its own tile exactly (no overlap, the cut edges flagged), then the edges that are not
// cuts are chained into the building's rings again. Pure; the volumes layer feeds it.
import { tileUnits } from './tile-cut';

export type Pt = [number, number];

/** Tile units (x east, y south) back to longitude and latitude at zoom z. */
export function fromTileUnits(u: number, v: number, z: number): Pt {
  const n = 2 ** z;
  return [(u / n) * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - (2 * v) / n))) * 180) / Math.PI];
}

/** One ring (closed, lng/lat) of a piece from tile (z, x, y), cut to the tile's own square (Sutherland-Hodgman, in
 *  tile units, so the cut lies exactly on the bound). `cut[i]`: the edge from point i to i + 1 lies on the tile's
 *  bound (a clip edge, never a wall). A ring wholly inside its tile comes back as it was, nothing flagged. */
export function clipRingToTile(ring: Pt[], z: number, x: number, y: number): { ring: Pt[]; cut: boolean[] } {
  let pts = ring.slice(0, -1).map(([lng, lat]) => tileUnits(lng, lat, z));
  const inside = pts.every(([u, v]) => u >= x && u <= x + 1 && v >= y && v <= y + 1);
  if (inside) return { ring, cut: new Array(Math.max(0, ring.length - 1)).fill(false) };
  const edges: [0 | 1, number, 1 | -1][] = [[0, x, 1], [0, x + 1, -1], [1, y, 1], [1, y + 1, -1]];
  for (const [axis, bound, sign] of edges) {
    const out: Pt[] = [];
    const inS = (p: Pt) => (p[axis] - bound) * sign >= 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const ia = inS(a), ib = inS(b);
      if (ia) out.push(a);
      if (ia !== ib) {
        const t = (bound - a[axis]) / (b[axis] - a[axis]);
        const p: Pt = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        p[axis] = bound; // exactly on the bound
        out.push(p);
      }
    }
    pts = out;
    if (pts.length < 3) return { ring: [], cut: [] };
  }
  const onBound = (a: Pt, b: Pt) => (a[0] === b[0] && (a[0] === x || a[0] === x + 1)) || (a[1] === b[1] && (a[1] === y || a[1] === y + 1));
  const cut = pts.map((a, i) => onBound(a, pts[(i + 1) % pts.length]));
  const back = pts.map(([u, v]) => fromTileUnits(u, v, z));
  return { ring: [...back, back[0]], cut };
}

/** A piece's ring in local metres (closed, oriented: outer counter-clockwise, holes clockwise) with its cut flags. */
export interface CutRing { ring: Pt[]; cut: boolean[] }

const area = (r: Pt[]) => { let s = 0; for (let i = 0; i < r.length - 1; i++) s += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; return s / 2; };

/** The edges that are not cuts, chained end to start (within `eps` metres: the two tiles' cuts of one wall meet at
 *  nearly the same point) into closed rings. Null when a chain does not close (a piece missing, a tile not loaded):
 *  the caller keeps the pieces then. */
export function stitchRings(rings: CutRing[], eps = 0.6): Pt[][] | null {
  const edges: { a: Pt; b: Pt; used: boolean }[] = [];
  for (const { ring, cut } of rings) for (let i = 0; i < ring.length - 1; i++) if (!cut[i]) edges.push({ a: ring[i], b: ring[i + 1], used: false });
  if (!edges.length) return null;
  const out: Pt[][] = [];
  for (const start of edges) {
    if (start.used) continue;
    start.used = true;
    const r: Pt[] = [start.a, start.b];
    let end = start.b;
    for (let guard = 0; guard <= edges.length; guard++) {
      if (Math.hypot(end[0] - start.a[0], end[1] - start.a[1]) <= eps && r.length > 3) break;
      let best = -1, bestD = eps;
      for (let k = 0; k < edges.length; k++) {
        if (edges[k].used) continue;
        const d = Math.hypot(edges[k].a[0] - end[0], edges[k].a[1] - end[1]);
        if (d <= bestD) { bestD = d; best = k; }
      }
      if (best < 0) return null;
      edges[best].used = true;
      if (bestD > 1e-9) r[r.length - 1] = [(end[0] + edges[best].a[0]) / 2, (end[1] + edges[best].a[1]) / 2];
      r.push(edges[best].b);
      end = edges[best].b;
    }
    if (Math.hypot(end[0] - start.a[0], end[1] - start.a[1]) > eps) return null;
    r[r.length - 1] = r[0];
    out.push(dropCollinear(r));
  }
  return out;
}

/** A closed ring without the points where it runs straight on (the cut points left on a wall): one wall, one
 *  along-wall coordinate, its corner piers at its real corners. */
export function dropCollinear(r: Pt[], tol = 0.02): Pt[] {
  const p = r.slice(0, -1);
  for (let i = 0; p.length > 3 && i < p.length;) {
    const a = p[(i + p.length - 1) % p.length], b = p[i], c = p[(i + 1) % p.length];
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const off = len > 0 ? Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / len : 0;
    const between = (b[0] - a[0]) * (c[0] - a[0]) + (b[1] - a[1]) * (c[1] - a[1]) >= 0 && (b[0] - c[0]) * (a[0] - c[0]) + (b[1] - c[1]) * (a[1] - c[1]) >= 0;
    if (off < tol && between) p.splice(i, 1); else i++;
  }
  return [...p, p[0]];
}

/** A building's pieces put back together: its polygons, each its outer ring then its holes (oriented as given), with
 *  no cut flagged; or, when they do not stitch, the pieces as they came (their cuts still flagged, so no wall is
 *  drawn there). */
export function mergePieces(polys: CutRing[][]): CutRing[][] {
  if (polys.length < 2 && !polys.some((p) => p.some((r) => r.cut.some(Boolean)))) return polys;
  const rings = stitchRings(polys.flat());
  if (!rings) return polys;
  const outers = rings.filter((r) => area(r) > 0), holes = rings.filter((r) => area(r) <= 0);
  if (!outers.length) return polys;
  const inRing = (p: Pt, r: Pt[]) => {
    let c = false;
    for (let i = 0, j = r.length - 2; i < r.length - 1; j = i++) {
      if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
    }
    return c;
  };
  const flat = (r: Pt[]): CutRing => ({ ring: r, cut: new Array(r.length - 1).fill(false) });
  const out = outers.map((o) => [flat(o)]);
  for (const h of holes) { const k = outers.findIndex((o) => inRing(h[0], o)); if (k >= 0) out[k].push(flat(h)); }
  return out;
}
