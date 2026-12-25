// Before, each lane (one per tile piece of a way) carried its own slots that wrapped round its length: a car
// vanished at the lane's end and came back at its start, mid-frame; a rebuild (tiles loading, the view moving) gave
// the lanes new seeds and a new order, and every car jumped. Now the cars are vehicles on the merged lane graph
// (core/car-lanes.ts buildLaneGraph):
// - placed once, by the hour's model as before (core/cars.ts: one slot of `slot` metres per car, the slot's own seed
//   against the share, W7's groups and jitter with `real`), so the density is the model's;
// - driven on at `speed` x `pace`; at a lane's end a car takes one of the lanes leaving that node, chosen by its own
//   seed and the lane's (rendezvous: a lane added at a node takes only the cars that now pick it), never back the way
//   it came but at a dead end; a car leaves only where the graph ends (the loaded data, past the frame);
// - kept by their lane's key when the graph is built again: a lane added later gets its own cars only where the
//   frame does not see them (`hidden`), and no other car moves.
// The state follows the clock forward; a clock that goes back (an export starting at 0) places the cars again, so an
// export is a function of the clip's time and the graph.
import { laneAt, type Lane } from './car-lanes';
import { clashes, queueBehind, safeGap, yieldCar, type CarPose, type RideFrame } from './car-yield';
import { DT, stepLane, subSteps, type EngineLook } from './traffic-engine';
import { carAt } from './cars';
import { platoonShare, slotJitter } from './transit';

export interface FlowOpts { slot: number; pace: number; speed: number; share: number; real: boolean; /** The following engine (core/traffic-engine.ts), off = the flow as before. */ engine?: EngineLook }
export interface FlowCar { id: number; lane: number; s: number; seed: number; hops: number; /** The lane it came from (the turn's curve), -1 when placed. */ prev?: number; /** Its own speed (m/s) under the engine. */ v?: number }

const hash = (a: number, b: number) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };

/** The lane a car takes at the end of `lane` (an index into `lanes`), -1 when the graph ends there. */
export function nextLane(lanes: Lane[], lane: number, seed: number, hops: number): number {
  const next = lanes[lane].next ?? [];
  let best = -1, top = -1;
  for (const j of next) {
    const w = hash(seed * 1000 + hops * 0.618, lanes[j].seed);
    if (w > top) { top = w; best = j; }
  }
  return best;
}

export class CarFlow {
  lanes: Lane[] = [];
  cars: FlowCar[] = [];
  private t = NaN;
  private optKey = '';
  private nextId = 0;
  private o: FlowOpts;
  constructor(o: FlowOpts) { this.o = o; }

  get speed() { return this.o.speed * this.o.pace; }

  /** The cars of one lane as the model places them (at the clock's `t`, so a reset is the frame's own). */
  private seedLane(li: number, t: number, hidden?: (l: Lane, s: number) => boolean) {
    const l = this.lanes[li], o = this.o;
    const slots = Math.floor(l.length / o.slot);
    for (let i = 0; i < slots; i++) {
      const seed = hash(l.seed * 97 + i, l.offset);
      const along0 = carAt(i, o.slot, l.length, t + l.seed * 50, o.speed, o.pace, o.real ? platoonShare(l.seed, i, o.share) : o.share, seed);
      if (along0 === null) continue;
      const s = o.real ? Math.min(l.length, Math.max(0, along0 + slotJitter(seed, o.slot))) : along0;
      if (hidden && !hidden(l, s)) continue;
      this.cars.push({ id: this.nextId++, lane: li, s, seed, hops: 0 });
    }
  }

  /** The model's options (the hour's share, the look): a change places the cars again. */
  setOpts(o: FlowOpts) {
    const k = `${o.slot}|${o.pace}|${o.speed}|${o.share}|${o.real}`;
    this.o = o;
    if (k !== this.optKey) { this.optKey = k; this.t = NaN; }
  }

  /** A new graph: the cars on lanes it keeps (by key) stay where they are; a new lane's cars only where `hidden`
   *  (out of the frame); cars on a lane it lost are gone (it was out of the loaded data). */
  setGraph(lanes: Lane[], hidden?: (l: Lane, s: number) => boolean) {
    const old = this.lanes;
    this.lanes = lanes;
    if (Number.isNaN(this.t)) return;
    const byKey = new Map<string, number>();
    lanes.forEach((l, i) => { if (l.key) byKey.set(l.key, i); });
    const had = new Set<string>();
    const kept: FlowCar[] = [];
    for (const c of this.cars) {
      const k = old[c.lane]?.key;
      const j = k !== undefined ? byKey.get(k) : undefined;
      if (j === undefined) continue;
      const pk = c.prev !== undefined && c.prev >= 0 ? old[c.prev]?.key : undefined;
      const pj = pk !== undefined ? byKey.get(pk) : undefined;
      kept.push({ ...c, lane: j, s: Math.min(c.s, lanes[j].length), prev: pj ?? -1 });
    }
    for (const l of old) if (l.key) had.add(l.key);
    this.cars = kept;
    lanes.forEach((l, i) => { if (!l.key || !had.has(l.key)) this.seedLane(i, this.t, hidden ?? (() => false)); });
  }

  /** The cars at time `t` (seconds of the animation clock). */
  step(t: number): FlowCar[] {
    if (Number.isNaN(this.t) || t < this.t || t - this.t > 600) {
      this.cars = []; this.nextId = 0;
      this.lanes.forEach((_, i) => this.seedLane(i, t));
      this.t = t;
      return this.cars;
    }
    // Each car follows the one ahead on its lane (core/traffic-engine.ts), in fixed sub-steps
    // on the clock, so the same frame time gives the same state; the lane changes below stay the flow's.
    if (this.o.engine?.enabled) {
      const { n, rest } = subSteps(this.t, t);
      this.t = t - rest;
      if (n <= 0) return this.cars;
      const byLane = new Map<number, FlowCar[]>();
      for (const c of this.cars) { if (c.v === undefined) c.v = this.speed; const l = byLane.get(c.lane) ?? []; l.push(c); byLane.set(c.lane, l); }
      for (let k = 0; k < Math.min(n, 60); k++) for (const [li, cars] of byLane) {
        // the first car of the lane ahead (the car nearest the start of any next lane) is the last car's leader
        const nexts = this.lanes[li].next ?? [];
        let gap = Infinity, v = this.speed;
        for (const j of nexts) for (const o of byLane.get(j) ?? []) { const g = this.lanes[li].length - (cars[cars.length - 1]?.s ?? 0) + o.s - 4.4; if (g < gap) { gap = g; v = o.v ?? this.speed; } }
        stepLane(cars as { s: number; v: number }[], this.speed, this.o.engine, DT, { gap, v });
      }
      const out: FlowCar[] = [];
      for (const c of this.cars) {
        let alive = true;
        for (let guard = 0; c.s > this.lanes[c.lane].length && guard < 200; guard++) {
          const j = nextLane(this.lanes, c.lane, c.seed, c.hops);
          if (j < 0) { alive = false; break; }
          c.s -= this.lanes[c.lane].length; c.prev = c.lane; c.lane = j; c.hops++;
        }
        if (alive) out.push(c);
      }
      this.cars = out;
      return out;
    }
    const d = (t - this.t) * this.speed;
    this.t = t;
    if (d <= 0) return this.cars;
    const out: FlowCar[] = [];
    for (const c of this.cars) {
      c.s += d;
      let alive = true;
      for (let guard = 0; c.s > this.lanes[c.lane].length && guard < 200; guard++) {
        const j = nextLane(this.lanes, c.lane, c.seed, c.hops);
        if (j < 0) { alive = false; break; }
        c.s -= this.lanes[c.lane].length; c.prev = c.lane; c.lane = j; c.hops++;
      }
      if (alive) out.push(c);
    }
    this.cars = out;
    return out;
  }
}

/** The flow's cars at this frame handed to `emit` (pose, seed), at most `max - first`; the ride's rules as placeCars
 *  (core/car-yield.ts): out of the bike's lane, queued behind it, never on it; `skip` drops one (the followed car). */
export function emitFlow(flow: CarFlow, cars: FlowCar[], ride: RideFrame | null, emit: (p: CarPose, seed: number) => void, first: number, max: number, skip?: (p: CarPose) => boolean): number {
  let n = first;
  const v = flow.speed;
  const queued: { l: Lane; s: number; seed: number; at: number }[] = [];
  for (const c of cars) {
    if (n >= max) break;
    const l = flow.lanes[c.lane];
    const p = carPose(flow.lanes, c);
    if (skip?.(p)) continue;
    if (ride) {
      const y = yieldCar(ride, p.x, p.y, p.hx, p.hy, v);
      if (y.act === 'drop') continue;
      if (y.act === 'queue') { queued.push({ l, s: c.s, seed: c.seed, at: y.s }); continue; }
      if (clashes(p.x, p.y, p.hx, p.hy, ride.bx, ride.by, ride.hx, ride.hy)) continue;
    }
    emit(p, c.seed); n++;
  }
  if (ride && queued.length) {
    const back = queueBehind(queued.map((c) => c.at), ride.sb, safeGap(v));
    queued.forEach((c, k) => {
      if (n >= max) return;
      const p = laneAt(c.l, c.s - back[k]);
      if (clashes(p.x, p.y, p.hx, p.hy, ride.bx, ride.by, ride.hx, ride.hy)) return;
      emit(p, c.seed); n++;
    });
  }
  return n - first;
}

/** The metres before and after a node over which a
 *  car changes lanes on a curve: at most TURN_M each side, at most half of either lane. */
export const TURN_M = 6;
const turnHalf = (a: Lane, b: Lane) => Math.min(TURN_M, a.length / 2, b.length / 2);

/** A quadratic Bezier from the old lane `h` metres before its end to the new lane `h` metres after its start, through
 *  the corner between the two (the midpoint of the old lane's end and the new one's start), at u in [0, 1]. */
function turnPose(a: Lane, b: Lane, h: number, u: number): CarPose {
  const p0 = laneAt(a, a.length - h), pa = laneAt(a, a.length), pb = laneAt(b, 0), p2 = laneAt(b, h);
  const cx = (pa.x + pb.x) / 2, cy = (pa.y + pb.y) / 2, cz = (pa.z + pb.z) / 2, w = 1 - u;
  const x = w * w * p0.x + 2 * w * u * cx + u * u * p2.x, y = w * w * p0.y + 2 * w * u * cy + u * u * p2.y, z = w * w * p0.z + 2 * w * u * cz + u * u * p2.z;
  let hx = 2 * w * (cx - p0.x) + 2 * u * (p2.x - cx), hy = 2 * w * (cy - p0.y) + 2 * u * (p2.y - cy);
  const n = Math.hypot(hx, hy);
  if (n < 1e-6) { hx = p2.hx; hy = p2.hy; } else { hx /= n; hy /= n; }
  return { x, y, z, hx, hy };
}

/** Where a car is drawn: on its lane, or on the curve over the node in the last metres of a lane (towards the lane it
 *  will take, known by its seed) and the first metres of the next (from the lane it came from). A function of the
 *  car's state, so of the clock. */
export function carPose(lanes: Lane[], c: FlowCar): CarPose {
  const l = lanes[c.lane];
  if (c.prev !== undefined && c.prev >= 0 && lanes[c.prev]) {
    const a = lanes[c.prev], h = turnHalf(a, l);
    if (h > 0.5 && c.s < h) return turnPose(a, l, h, (h + c.s) / (2 * h));
  }
  const j = nextLane(lanes, c.lane, c.seed, c.hops);
  if (j >= 0) {
    const b = lanes[j], h = turnHalf(l, b);
    if (h > 0.5 && c.s > l.length - h) return turnPose(l, b, h, (c.s - (l.length - h)) / (2 * h));
  }
  return laneAt(l, c.s);
}
