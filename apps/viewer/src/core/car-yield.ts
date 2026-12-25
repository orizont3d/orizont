// Pure numbers in local metres (x east, y north), a function of the frame's time only, so an export is the same as
// Play.
// - The bike's lane: the ride's line, the bike FOLLOW_LANE_M right of it. A car runs in it when it travels the same
//   way (its heading within ~45 degrees of the line's) and sits within YIELD.corridor metres of the bike's lane.
// - A car in the bike's lane that was ahead of the bike when the step began is taken out of that lane for the whole
//   step (the spawn rule: the bike is not an overtaking engine yet, v2), so the bike never drives through it.
// - A car in the bike's lane behind it keeps a safe gap that grows with its speed (the two half lengths, a margin and
//   one second of its own travel); when its free run would close the gap it waits there, the cars behind it queue
//   one car length and a margin apart.
// - Cars in the other lanes (the opposite direction, a second lane the same way) pass normally; as a last guard, no
//   car's footprint may overlap the bike's (with the margin): such a car is not drawn on that frame.
import { CAR_HALF, laneAt, type Lane } from './car-lanes';
import { carAt } from './cars';
import { FOLLOW_LANE_M } from './follow';
import { platoonShare, slotJitter } from './transit';

/** The ridden two-wheeler's half length and half width (m; the Cirrus is ~2.4 m long, the rider's elbows ~0.9 m). */
export const BIKE_HALF = { len: 1.2, wid: 0.5 };
export const YIELD = {
  /** Metres either side of the bike's lane that count as its lane. */
  corridor: 2.2,
  /** Metres kept clear between the car's and the bike's footprints. */
  margin: 0.6,
  /** Seconds of the car's own travel added to the gap (it scales with speed). */
  reaction: 1,
  /** cos of the largest angle between a car's heading and the line's for "the same way". */
  align: 0.7,
};
/** The gap (centre to centre, m) a car at `v` m/s keeps behind the bike. */
export const safeGap = (v: number) => BIKE_HALF.len + CAR_HALF.len + YIELD.margin + YIELD.reaction * Math.max(0, v);

/** The ride at this frame: its line (lng / lat, the direction of travel), where the bike is, how far it has come
 *  along the line and the seconds since the step began. Set by the ride each frame (map/ride-bike.ts). */
export interface RideNow { line: [number, number][]; lng: number; lat: number; bearing: number; distance: number; elapsed: number }
let now: RideNow | null = null;
export const setRideNow = (r: RideNow | null) => { now = r; };
export const rideNow = () => now;

/** The ride in local metres: the line with its running length, the bike's pose and its place along the line. */
export interface RideFrame { pts: [number, number][]; at: number[]; L: number; bx: number; by: number; hx: number; hy: number; sb: number; start: number; elapsed: number; lane: number }

export function rideFrame(r: RideNow, toLocal: (lng: number, lat: number) => [number, number]): RideFrame {
  const pts = r.line.map(([x, y]) => toLocal(x, y));
  const at = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const [bx, by] = toLocal(r.lng, r.lat);
  const b = (r.bearing * Math.PI) / 180;
  const f: RideFrame = { pts, at, L: at[at.length - 1], bx, by, hx: Math.sin(b), hy: Math.cos(b), sb: 0, start: 0, elapsed: Math.max(0, r.elapsed), lane: FOLLOW_LANE_M };
  f.sb = project(f, bx, by).s;
  f.start = f.sb - Math.max(0, r.distance);
  return f;
}

/** The point of the line nearest (x, y): metres along it, metres right of it (signed), the line's direction there, and
 *  whether the nearest point is inside the line (not one of its two ends). */
export function project(f: Pick<RideFrame, 'pts' | 'at'>, x: number, y: number): { s: number; r: number; tx: number; ty: number; inside: boolean; d: number } {
  let best = { s: 0, r: 0, tx: 0, ty: 1, inside: false, d: Infinity };
  const last = f.pts.length - 2;
  for (let i = 0; i <= last; i++) {
    const [ax, ay] = f.pts[i], [bx, by] = f.pts[i + 1];
    const len = Math.hypot(bx - ax, by - ay);
    if (len < 1e-6) continue;
    const tx = (bx - ax) / len, ty = (by - ay) / len;
    const raw = (x - ax) * tx + (y - ay) * ty, u = Math.max(0, Math.min(len, raw));
    const px = ax + tx * u, py = ay + ty * u, d = Math.hypot(x - px, y - py);
    if (d < best.d) best = { s: f.at[i] + u, r: (x - px) * ty - (y - py) * tx, tx, ty, inside: !((i === 0 && raw < 0) || (i === last && raw > len)), d };
  }
  return best;
}

export type Yield = { act: 'keep' } | { act: 'drop' } | { act: 'queue'; s: number };

/** What a car (centre x, y, unit heading hx, hy, speed v m/s) does about the bike this frame. */
export function yieldCar(f: RideFrame, x: number, y: number, hx: number, hy: number, v: number): Yield {
  const p = project(f, x, y);
  const same = hx * p.tx + hy * p.ty > YIELD.align;
  if (!same || !p.inside || Math.abs(p.r - f.lane) > YIELD.corridor) return { act: 'keep' };
  // Where it was when the step began (its pace is constant: core/cars.ts carAt): level with or ahead of the bike's
  // start, it is out of the bike's lane for the step.
  const s0 = p.s - v * f.elapsed;
  if (s0 > f.start - BIKE_HALF.len - CAR_HALF.len - YIELD.margin) return { act: 'drop' };
  return { act: 'queue', s: p.s };
}

/** The cars behind the bike in its lane (metres along the line): how far each is held back so the first keeps `gap`
 *  behind the bike at `sb` and each next one `spacing` behind the one before; 0 for a car that runs free. In the
 *  order given. */
export function queueBehind(ss: number[], sb: number, gap: number, spacing = 2 * CAR_HALF.len + YIELD.margin + 1): number[] {
  const order = ss.map((s, i) => [s, i] as const).sort((a, b) => b[0] - a[0]);
  const back = new Array<number>(ss.length).fill(0);
  let limit = sb - gap;
  for (const [s, i] of order) {
    const held = Math.min(s, limit);
    back[i] = s - held;
    limit = held - spacing;
  }
  return back;
}

/** Whether a car's footprint (centre, unit heading; `half` its half length and width, a bus's too) comes within
 *  `margin` of the bike's (separating axes of the two rectangles, each grown by half the margin). */
export function clashes(cx: number, cy: number, chx: number, chy: number, bx: number, by: number, bhx: number, bhy: number, margin = YIELD.margin, half = CAR_HALF): boolean {
  const m = margin / 2;
  const A = { x: cx, y: cy, u: [chx, chy], e: [half.len + m, half.wid + m] };
  const B = { x: bx, y: by, u: [bhx, bhy], e: [BIKE_HALF.len + m, BIKE_HALF.wid + m] };
  const dx = B.x - A.x, dy = B.y - A.y;
  for (const [ax, ay] of [[A.u[0], A.u[1]], [-A.u[1], A.u[0]], [B.u[0], B.u[1]], [-B.u[1], B.u[0]]]) {
    const ra = A.e[0] * Math.abs(A.u[0] * ax + A.u[1] * ay) + A.e[1] * Math.abs(-A.u[1] * ax + A.u[0] * ay);
    const rb = B.e[0] * Math.abs(B.u[0] * ax + B.u[1] * ay) + B.e[1] * Math.abs(-B.u[1] * ax + B.u[0] * ay);
    if (Math.abs(dx * ax + dy * ay) > ra + rb) return false;
  }
  return true;
}

const hash = (a: number, b: number) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
export interface PlaceOpts { slot: number; pace: number; speed: number; share: number; real: boolean; max: number }
export type CarPose = { x: number; y: number; z: number; hx: number; hy: number };

/** The model's cars at time `t` on the lanes (core/cars.ts carAt; W7's groups and jitter with `real`), each handed to
 *  `emit` with its seed, at most `max - first`; with a ride, kept out of the bike's lane, queued behind it and never on
 *  it (above); `skip` drops a car for another reason (the followed car's 7 m). A pure function of its arguments.
 *  Returns how many were emitted. */
export function placeCars(lanes: Lane[], t: number, o: PlaceOpts, ride: RideFrame | null, emit: (p: CarPose, seed: number) => void, first = 0, skip?: (p: CarPose) => boolean): number {
  let n = first;
  const v = o.speed * o.pace;
  const queued: { l: Lane; along: number; seed: number; s: number }[] = [];
  for (const l of lanes) {
    const slots = Math.floor(l.length / o.slot);
    for (let i = 0; i < slots && n < o.max; i++) {
      const seed = hash(l.seed * 97 + i, l.offset);
      // In groups with gaps, each car a little off the middle of its slot (realistic look only).
      const along0 = carAt(i, o.slot, l.length, t + l.seed * 50, o.speed, o.pace, o.real ? platoonShare(l.seed, i, o.share) : o.share, seed);
      if (along0 === null) continue;
      const along = o.real ? Math.min(l.length, Math.max(0, along0 + slotJitter(seed, o.slot))) : along0;
      const p = laneAt(l, along);
      if (skip?.(p)) continue;
      if (ride) {
        const y = yieldCar(ride, p.x, p.y, p.hx, p.hy, v);
        if (y.act === 'drop') continue;
        if (y.act === 'queue') { queued.push({ l, along, seed, s: y.s }); continue; }
        if (clashes(p.x, p.y, p.hx, p.hy, ride.bx, ride.by, ride.hx, ride.hy)) continue;
      }
      emit(p, seed); n++;
    }
  }
  if (ride && queued.length) {
    const back = queueBehind(queued.map((c) => c.s), ride.sb, safeGap(v));
    queued.forEach((c, k) => {
      if (n >= o.max) return;
      const p = laneAt(c.l, c.along - back[k]);
      if (clashes(p.x, p.y, p.hx, p.hy, ride.bx, ride.by, ride.hx, ride.hy)) return;
      emit(p, c.seed); n++;
    });
  }
  return n - first;
}
