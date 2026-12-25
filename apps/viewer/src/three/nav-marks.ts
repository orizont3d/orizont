// The painted marks of the streets: lane lines where OSM gives the number of lanes (and not lane_markings=no), zebras
// where a crossing is tagged painted, turn arrows where a way has turn:lanes, painted before its end in the direction
// of travel. Flat triangles in local metres (x east, y north); pure, tested. Lanes are 3.2 m wide (a model of their
// width: OSM gives the count, not the size). Each vertex also carries its side (the offset from the line's centre, m)
// and its paint (metres along, dash period, share painted; period 0 = solid): the shader widens a line to at least
// 1.5 px, fading it to match, and cuts the dashes itself, box-filtered (after slop-newyork's road paint, MIT), so a
// far line neither vanishes nor flickers and a dashed line is one strip.

/** The marks' vertices: positions (x y), sides (x y) and paint (along, period, duty), three per triangle. */
export interface Marks { pos: number[]; side: number[]; paint: number[] }
export const marks = (): Marks => ({ pos: [], side: [], paint: [] });

export type Pt = [number, number];
export const LANE_M = 3.2;

const RAD = Math.PI / 180;
type V = [x: number, y: number, sx: number, sy: number, along: number];
const vert = (out: Marks, [x, y, sx, sy, along]: V, period: number, duty: number) => { out.pos.push(x, y); out.side.push(sx, sy); out.paint.push(along, period, duty); };
/** A quad a b c d (two triangles), solid unless a dash period is given. */
const quad = (out: Marks, a: V, b: V, c: V, d: V, period = 0, duty = 1) => { for (const v of [a, b, c, a, c, d]) vert(out, v, period, duty); };
const flatQuad = (out: Marks, a: Pt, b: Pt, c: Pt, d: Pt) => quad(out, [...a, 0, 0, 0], [...b, 0, 0, 0], [...c, 0, 0, 0], [...d, 0, 0, 0]);

/** A polyline moved `o` metres to its right (negative: left), each vertex along the mean of its segments' normals. */
export function offsetLine(pts: Pt[], o: number): Pt[] {
  if (!o) return pts.slice();
  const nrm = (a: Pt, b: Pt): Pt => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; };
  return pts.map((p, i) => {
    const n0 = i > 0 ? nrm(pts[i - 1], p) : nrm(p, pts[i + 1]);
    const n1 = i < pts.length - 1 ? nrm(p, pts[i + 1]) : n0;
    let nx = n0[0] + n1[0], ny = n0[1] + n1[1];
    const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    // Keep the offset distance at a bend (a miter, capped at 2x).
    const k = Math.min(2, 1 / Math.max(0.5, nx * n0[0] + ny * n0[1]));
    return [p[0] + nx * o * k, p[1] + ny * o * k];
  });
}

/** A strip of `width` along a polyline, one quad per segment: solid (`off` 0) or, in the shader, dashes of `on` metres
 *  every `on + off` starting with a dash. */
export function strips(pts: Pt[], width: number, on: number, off: number, out: Marks = marks()): Marks {
  const period = off > 0 ? on + off : 0, duty = off > 0 ? on / period : 1;
  let along = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    const len = Math.hypot(bx - ax, by - ay);
    if (len < 1e-6) continue;
    const ux = (bx - ax) / len, uy = (by - ay) / len, nx = uy * width / 2, ny = -ux * width / 2;
    quad(out, [ax - nx, ay - ny, -nx, -ny, along], [bx - nx, by - ny, -nx, -ny, along + len], [bx + nx, by + ny, nx, ny, along + len], [ax + nx, ay + ny, nx, ny, along], period, duty);
    along += len;
  }
  return out;
}

/** The lane lines of a way of `lanes` lanes: the centre solid on a two-way road, the others dashed (3 m every 9). */
export function laneLines(pts: Pt[], lanes: number, oneway: boolean, out: Marks = marks()): Marks {
  for (let i = 1; i < lanes; i++) {
    const o = (i - lanes / 2) * LANE_M;
    const centre = !oneway && Math.abs(o) < 1e-6;
    strips(offsetLine(pts, o), 0.15, centre ? 0 : 3, centre ? 0 : 6, out);
  }
  return out;
}

/** A zebra at (x, y) on a road running along (dx, dy), `width` metres across: bars of 0.5 m every 1 m, 3 m long. */
export function zebra(x: number, y: number, dx: number, dy: number, width: number, out: Marks = marks()): Marks {
  const l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, nx = uy, ny = -ux;
  for (let s = -width / 2 + 0.25; s <= width / 2 - 0.25; s += 1) {
    const cx = x + nx * s, cy = y + ny * s;
    flatQuad(out, [cx - ux * 1.5 - nx * 0.25, cy - uy * 1.5 - ny * 0.25], [cx + ux * 1.5 - nx * 0.25, cy + uy * 1.5 - ny * 0.25], [cx + ux * 1.5 + nx * 0.25, cy + uy * 1.5 + ny * 0.25], [cx - ux * 1.5 + nx * 0.25, cy - uy * 1.5 + ny * 0.25]);
  }
  return out;
}

const TURN: Record<string, number> = { through: 0, slight_left: 35, left: 80, sharp_left: 125, slight_right: -35, right: -80, sharp_right: -125, merge_to_left: 20, merge_to_right: -20 };

/** One painted arrow at (x, y) heading along (ux, uy): a 2.5 m shaft, then a 1.6 m stroke turned by `deg` (left +),
 *  ending in a head. */
export function arrow(x: number, y: number, ux: number, uy: number, deg: number, out: Marks = marks()): Marks {
  const w = 0.22;
  strips([[x, y], [x + ux * 2.5, y + uy * 2.5]], w, 1e9, 0, out);
  const a = deg * RAD, vx = ux * Math.cos(a) - uy * Math.sin(a), vy = ux * Math.sin(a) + uy * Math.cos(a);
  const sx = x + ux * 2.5, sy = y + uy * 2.5, ex = sx + vx * 1.6, ey = sy + vy * 1.6;
  if (deg) strips([[sx, sy], [ex, ey]], w, 1e9, 0, out);
  const hx = deg ? ex : sx, hy = deg ? ey : sy, px = vy, py = -vx;
  for (const p of [[hx + px * 0.55, hy + py * 0.55], [hx + vx * 1.1, hy + vy * 1.1], [hx - px * 0.55, hy - py * 0.55]]) vert(out, [p[0], p[1], 0, 0, 0], 0, 1);
  return out;
}

/** The turn arrows of a way's turn:lanes, painted 15 m before its end (its start if it is drawn against the traffic),
 *  one per lane and value; a two-way way's lanes are its forward ones, right of the centre. */
export function turnArrows(pts: Pt[], turnLanes: string, oneway: boolean, reverse = false, out: Marks = marks()): Marks {
  const line = reverse ? pts.slice().reverse() : pts;
  if (line.length < 2) return out;
  const b = line[line.length - 1], a = line[line.length - 2];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len < 20) return out;
  const ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len, nx = uy, ny = -ux;
  const lanes = turnLanes.split('|');
  lanes.forEach((lane, i) => {
    const o = oneway ? (i + 0.5 - lanes.length / 2) * LANE_M : (i + 0.5) * LANE_M;
    const x = b[0] - ux * 15 + nx * o, y = b[1] - uy * 15 + ny * o;
    for (const v of lane.split(';')) { const d = TURN[v.trim()]; if (d !== undefined) arrow(x, y, ux, uy, d, out); }
  });
  return out;
}
