// The spices GATHER. On the history step the mounds turn into the open cabbage (core/taste-relief.ts formState) and
// the beads let go of their coordinates: each one falls and comes to rest where a bead would on that form, in a fold
// of the inverted cabbage (the hollow behind a leaf's lip, the heart) or on the plate's floor near the rim. From
// there on the dish is DRAWN: a gathered bead's place is not its coordinate (its color is still its kind). On the
// step back every bead rises to its own coordinate again. Where a bead rests is computed once from the form itself:
// it rolls down the open cabbage's own heights (steepest descent on the mesh's grid) until a hollow holds it, or off
// the outer leaf onto the floor and on, outward, until near the rim (the rim is a wall) or the foot of another leaf.
// Beads that end close together are laid as one small heap (a sunflower's packing, a low pile). The flight is a
// closed form of the clip's seconds: a parabola under gravity from the mound to the landing point, two damped
// bounces, then rest. Seeded by the bead's index. Pure: no map, no clock, no random.
import { cabbageHeights, sampleField, slopes, type CabbageField } from './taste-relief';

const clamp01 = (x: number) => Math.min(1, Math.max(0, Number.isFinite(x) ? x : 0));
const smooth = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
const seed = (i: number, k: number) => (((i + 1) * k) % 1 + 1) % 1;

export const GATHER = {
  /** How long one bead is in the air, as a share of the whole gathering (the rest is the wait for its turn). */
  air: 0.45,
  /** Under this height (m) a point of the open cabbage is the plate's floor. */
  floor: 1,
  /** On the floor a bead stops between these shares of the plate's radius (its own, seeded); no resting place is
   *  farther out than `rim` (the rim is a wall). */
  floorStop: [0.86, 0.94] as [number, number],
  rim: 0.955,
  /** Beads that come to rest within this share of the radius of each other make one heap; in a heap the beads lie
   *  `spacing` (a share of the radius) apart, piled `pile` of that higher per bead rank. */
  cluster: 0.085,
  spacing: 0.0115,
  pile: 0.2,
  /** The flight's beats, as shares of it: the fall ends, the first bounce ends (the second ends at 1); how far along
   *  the way home each lands. */
  beats: [0.55, 0.82] as [number, number],
  way: [0.72, 0.93] as [number, number],
};

export interface GatherPlan {
  n: number;
  /** Per bead, in grid units (x east, y north, cells): its own coordinate and its resting place. */
  start: Float32Array;
  rest: Float32Array;
  /** 0 = it stays on its coordinate (already on the plate's floor, or off the grid), 1 = it rests in a fold or a
   *  hollow of the cabbage, 2 = on the plate's floor. */
  where: Uint8Array;
  /** Its height over the surface at rest (m): its rank in its heap's pile. */
  pile: Float32Array;
  /** Its turn (0..1) and its small hop (m), seeded by its index. */
  turn: Float32Array;
  hop: Float32Array;
  /** The length of its way (m). */
  way: Float32Array;
  heaps: number;
}

/** Where every bead rests on the open cabbage of `field` (all leaves open, `height` m). `starts`: the beads' own
 *  coordinates in grid units (x, y per bead); `center` the plate's center in grid units, `plateR` its radius (m). */
export function gatherPlan(field: CabbageField, starts: ArrayLike<number>, o: { height: number; center: readonly [number, number]; plateR: number }): GatherPlan {
  const n = Math.floor(starts.length / 2), { cols, rows, cell } = field, G = GATHER;
  const z = cabbageHeights(field, [1, 1, 1, 1], o.height), { gx, gy } = slopes(z, cols, rows, cell);
  const at = (f: ArrayLike<number>, x: number, y: number) => sampleField(f, cols, rows, x, y);
  const start = new Float32Array(n * 2), rest = new Float32Array(n * 2), where = new Uint8Array(n), pile = new Float32Array(n), turn = new Float32Array(n), hop = new Float32Array(n), way = new Float32Array(n);
  const R = o.plateR / cell, [cx, cy] = o.center, STEP = 0.5;
  for (let i = 0; i < n; i++) {
    let x = starts[i * 2], y = starts[i * 2 + 1];
    start[i * 2] = rest[i * 2] = x; start[i * 2 + 1] = rest[i * 2 + 1] = y;
    turn[i] = seed(i, 0.7548776662466927); hop[i] = 40 + 70 * seed(i, 0.5698402909980532);
    if (!(x >= 0 && y >= 0 && x <= cols - 1 && y <= rows - 1) || Math.hypot(x - cx, y - cy) > R) continue;
    let zc = at(z, x, y);
    if (zc < G.floor) continue;
    // down the open cabbage: the steepest way, half a cell at a time, until a hollow holds it or it reaches the floor
    let dx = x - cx, dy = y - cy, onFloor = false;
    for (let k = 0; k < 800; k++) {
      const sx = at(gx, x, y), sy = at(gy, x, y), mag = Math.hypot(sx, sy);
      if (mag < 1e-4) break;
      const nx = x - (STEP * sx) / mag, ny = y - (STEP * sy) / mag, zn = at(z, nx, ny);
      if (zn >= zc - 1e-4) break;
      dx = -sx / mag; dy = -sy / mag; x = nx; y = ny; zc = zn;
      if (zc < G.floor) { onFloor = true; break; }
    }
    if (onFloor) {
      // on the floor: straight on, until its own stopping radius, the foot of another leaf, or the wall of the rim
      const stop = R * (G.floorStop[0] + (G.floorStop[1] - G.floorStop[0]) * seed(i, 0.3819660112501051));
      for (let k = 0; k < 2000 && Math.hypot(x - cx, y - cy) < stop; k++) {
        const nx = x + STEP * dx, ny = y + STEP * dy;
        if (at(z, nx, ny) >= G.floor || Math.hypot(nx - cx, ny - cy) > G.rim * R) break;
        x = nx; y = ny;
      }
    }
    where[i] = onFloor ? 2 : 1; rest[i * 2] = x; rest[i * 2 + 1] = y;
  }
  // the heaps: beads resting close together (the same kind of place: a fold, the floor) are laid around their middle
  const q = G.cluster * R, groups = new Map<string, number[]>();
  for (let i = 0; i < n; i++) if (where[i]) { const key = `${where[i]}:${Math.floor(rest[i * 2] / q)}:${Math.floor(rest[i * 2 + 1] / q)}`; const g = groups.get(key); if (g) g.push(i); else groups.set(key, [i]); }
  const s = G.spacing * R, GOLDEN_ANGLE = 2.399963229728653;
  let h = 0;
  for (const members of groups.values()) {
    let mx = 0, my = 0;
    for (const i of members) { mx += rest[i * 2]; my += rest[i * 2 + 1]; }
    mx /= members.length; my /= members.length;
    const turn0 = 2 * Math.PI * seed(h++, 0.6180339887498949), top = Math.sqrt(members.length);
    members.forEach((i, k) => {
      const r = 0.62 * s * Math.sqrt(k), a = turn0 + k * GOLDEN_ANGLE;
      let x = mx + r * Math.cos(a), y = my + r * Math.sin(a);
      // never past the rim: pulled back inside along its own radius
      const out = Math.hypot(x - cx, y - cy);
      if (out > G.rim * R) { x = cx + ((x - cx) * G.rim * R) / out; y = cy + ((y - cy) * G.rim * R) / out; }
      rest[i * 2] = x; rest[i * 2 + 1] = y;
      pile[i] = G.pile * s * cell * (top - Math.sqrt(k));
    });
  }
  for (let i = 0; i < n; i++) way[i] = Math.hypot(rest[i * 2] - start[i * 2], rest[i * 2 + 1] - start[i * 2 + 1]) * cell;
  return { n, start, rest, where, pile, turn, hop, way, heaps: groups.size };
}

/** A bead's own flight at the gathering's `k` (core/taste-relief.ts gatherState), linear in time: 0 until its turn,
 *  1 at rest. */
export const gatherP = (k: number, turn: number, air = GATHER.air) => (k >= 1 ? 1 : clamp01((clamp01(k) - (1 - air) * clamp01(turn)) / air));
/** The gathering's `k` at which a bead's flight is at `p`. */
export const gatherKAt = (p: number, turn: number, air = GATHER.air) => (1 - air) * clamp01(turn) + air * clamp01(p);

export interface GatherEnv {
  /** The surface's height (m) at a point of the grid (grid units) with the leaves as they stand, at a form (0 mounds .. 1 inverted). */
  surface(x: number, y: number, form: number): number;
  /** The form at this frame, and the form at another `k` of the gathering (the same clock: a bead leaves one form and
   *  lands on another). */
  form: number;
  formAt(k: number): number;
}
export interface GatherBead {
  /** How far along its way it is, 0 (its own coordinate) .. 1 (its resting place), and that point in grid units. */
  w: number;
  x: number;
  y: number;
  /** Its height (m): never under the surface as it stands at this frame. */
  z: number;
}

/** Bead `i` at the gathering's `k`. Null: the bead is on its own coordinate (it stays there, it has not left yet, or
 *  on the way back it is home again) and rides the surface as every bead does.
 *  Gathering: it leaves the mound at its turn on a parabola (gravity: from rest when it falls, a small hop when its
 *  landing point is higher), lands 72 % of the way, bounces twice, lower each time, and lies at its resting place on
 *  its heap. Its way on the ground is one straight line between two points of the plate's disc: it never leaves it.
 *  `back`: from its heap to its coordinate on one soft arc, landing with no speed. */
export function gatherBead(plan: GatherPlan, i: number, k: number, back: boolean, env: GatherEnv): GatherBead | null {
  if (!(i >= 0 && i < plan.n) || !plan.where[i]) return null;
  const G = GATHER, p = gatherP(k, plan.turn[i]), sx = plan.start[i * 2], sy = plan.start[i * 2 + 1], rx = plan.rest[i * 2], ry = plan.rest[i * 2 + 1];
  const on = (w: number, z: (x: number, y: number) => number): GatherBead => { const x = sx + (rx - sx) * w, y = sy + (ry - sy) * w; return { w, x, y, z: z(x, y) }; };
  const now = env.form, ground = (x: number, y: number) => env.surface(x, y, now);
  if (back) {
    if (p >= 1) return null;
    const lift = Math.min(420, Math.max(60, 0.3 * plan.way[i]));
    return on(1 - smooth(p), (x, y) => ground(x, y) + plan.pile[i] * (1 - p) + lift * 4 * p * (1 - p));
  }
  if (p <= 0) return null;
  if (p >= 1) return on(1, (x, y) => ground(x, y) + plan.pile[i]);
  const [b1, b2] = G.beats, [w1, w2] = G.way;
  // the two ends of the fall: where it leaves (the form at its turn) and where it lands (the form at that moment)
  const zA = env.surface(sx, sy, env.formAt(gatherKAt(0, plan.turn[i]))), zL = env.surface(sx + (rx - sx) * w1, sy + (ry - sy) * w1, env.formAt(gatherKAt(b1, plan.turn[i])));
  if (p < b1) {
    // a parabola through both ends: its arc is the free fall's own (a quarter of the drop) or the bead's small hop
    const q = p / b1, arc = Math.max(plan.hop[i], (zA - zL) / 4);
    return on(w1 * q, (x, y) => Math.max(ground(x, y), zA + (zL - zA) * q + arc * 4 * q * (1 - q)));
  }
  const bounce = Math.min(110, Math.max(25, 0.18 * Math.abs(zA - zL)));
  if (p < b2) { const q = (p - b1) / (b2 - b1); return on(w1 + (w2 - w1) * q, (x, y) => ground(x, y) + bounce * 4 * q * (1 - q)); }
  const q = (p - b2) / (1 - b2);
  return on(w2 + (1 - w2) * q, (x, y) => ground(x, y) + 0.3 * bounce * 4 * q * (1 - q) + plan.pile[i] * q);
}
