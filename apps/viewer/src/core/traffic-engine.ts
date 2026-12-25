// The minimal game engine as pure numbers, a function of the clock: stepped at a fixed 1/30 s (sub-steps), so the
// same frame time gives the same state in Play and in the export; a jump back in time places everything again
// (core/car-flow.ts). Reduced motion freezes the clock upstream, nothing moves. After the car-following model of
// Treiber's IDM (the idea: a desired gap of a minimum plus a time headway, even braking when it closes; Treiber,
// Hennecke, Helbing 2000, public formula) and the overtaking rule of the road (left, dashed line, free space); the
// steering and the camera are the ride's own. Nothing here is a measurement.
export interface EngineLook {
  enabled: boolean;
  /** The gap kept bumper to bumper at rest (m) and the time headway (s) added per m/s of own speed. */
  gapMin: number; headway: number;
  /** Comfortable braking and acceleration (m/s^2); a car never brakes harder than `brakeMax`. */
  brake: number; accel: number; brakeMax: number;
}
export const ENGINE: EngineLook = { enabled: false, gapMin: 2.5, headway: 1.2, brake: 2.5, accel: 1.4, brakeMax: 6 };
/** The fixed sub-step (s): 30 a second, as the crows and the grass. */
export const DT = 1 / 30;
export const CAR_LEN = 4.4;

/** The gap a vehicle wants to its leader at speed v (bumper to bumper, m). */
export const wantedGap = (v: number, e: Pick<EngineLook, 'gapMin' | 'headway'> = ENGINE) => e.gapMin + e.headway * Math.max(0, v);

/** One vehicle's speed after one sub-step behind a leader `gap` metres ahead (bumper to bumper; Infinity = free road)
 *  travelling at `vLead`: it brakes evenly when its wanted gap is not there (harder, up to brakeMax, when the gap is
 *  closing fast), speeds up towards `vMax` otherwise. Never negative. */
export function followSpeed(v: number, gap: number, vLead: number, vMax: number, e: EngineLook = ENGINE, dt = DT): number {
  if (!Number.isFinite(gap)) return Math.min(vMax, v + e.accel * dt);
  const want = wantedGap(v, e), closing = Math.max(0, v - vLead);
  if (gap <= want) {
    // the braking needed to stop closing within the gap left (v^2 / 2 s), at least the comfortable one
    const need = gap > 0.3 ? (closing * closing) / (2 * Math.max(0.3, gap - e.gapMin * 0.5)) : e.brakeMax;
    return Math.max(0, v - Math.min(e.brakeMax, Math.max(e.brake, need)) * dt);
  }
  // room ahead: speed up, but not into the leader (its speed plus what the spare gap allows)
  const spare = gap - want;
  return Math.min(vMax, v + e.accel * dt, vLead + spare / Math.max(dt, e.headway));
}

export interface LaneCar { s: number; v: number }
/** The cars of ONE lane (any order) moved by one sub-step: each follows the next one ahead on the lane (the last one
 *  sees `ahead`: the gap to the first car of the next lane, Infinity when free). Returns them in place, sorted along. */
export function stepLane(cars: LaneCar[], vMax: number, e: EngineLook = ENGINE, dt = DT, ahead: { gap: number; v: number } = { gap: Infinity, v: vMax }): LaneCar[] {
  cars.sort((a, b) => a.s - b.s);
  const next = cars.map((c) => c.v);
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i], lead = cars[i + 1];
    const gap = lead ? lead.s - c.s - CAR_LEN : ahead.gap;
    next[i] = followSpeed(c.v, gap, lead ? lead.v : ahead.v, vMax, e, dt);
  }
  for (let i = 0; i < cars.length; i++) { cars[i].v = next[i]; cars[i].s += next[i] * dt; }
  // never through the leader (a numerical slip): clamp to its bumper
  for (let i = cars.length - 2; i >= 0; i--) if (cars[i].s > cars[i + 1].s - CAR_LEN) { cars[i].s = cars[i + 1].s - CAR_LEN; cars[i].v = Math.min(cars[i].v, cars[i + 1].v); }
  return cars;
}

/** The number of whole sub-steps between two clock times, and the time left over (carried to the next frame). */
export function subSteps(from: number, to: number, dt = DT): { n: number; rest: number } {
  const d = Math.max(0, to - from);
  const n = Math.floor(d / dt + 1e-9);
  return { n, rest: d - n * dt };
}

// ---- overtaking (the ridden two-wheeler; v2 of core/car-yield.ts' "the bike is not an overtaking engine yet") ----
export interface OvertakeAsk {
  /** The rider's speed and the leader's (m/s), the gap to it (m, bumper to bumper). */
  v: number; vLead: number; gap: number;
  /** Is the centre line continuous here (core/street-surface.ts centreSolid)? No overtaking on it. */
  solid: boolean;
  /** The nearest oncoming vehicle's distance on the left lane (m; Infinity = none) and its speed (m/s). */
  oncoming: number; vOncoming: number;
  /** Is the left lane free beside the leader (no car alongside)? */
  leftFree: boolean;
}
export type Overtake = { act: 'follow'; gap: number } | { act: 'overtake'; metres: number; seconds: number };
/** The rule of the road: overtake only on the left, only on a dashed line, only with the left lane free and the oncoming
 *  traffic far enough for the whole manoeuvre (the metres to pass a car length plus two gaps at the closing speed, with
 *  a 1.5 x margin); otherwise follow at the wanted gap. A leader as fast as the rider is never overtaken. */
export function overtake(a: OvertakeAsk, e: EngineLook = ENGINE): Overtake {
  const follow: Overtake = { act: 'follow', gap: wantedGap(a.v, e) };
  if (a.solid || !a.leftFree) return follow;
  const closing = a.v - a.vLead;
  if (closing < 1) return follow;
  const metres = a.gap + CAR_LEN + 2 * wantedGap(a.v, e);
  const seconds = metres / closing;
  const needed = (a.v + Math.max(0, a.vOncoming)) * seconds * 1.5;
  if (a.oncoming < needed) return follow;
  return { act: 'overtake', metres: a.v * seconds, seconds };
}

/** The rider's lateral place on the road while overtaking: from its lane (`lane` m right of the axis) to the left lane
 *  (-lane) and back, a smooth bump over the manoeuvre's seconds, 0..1 of the way through it. */
export function overtakeOffset(progress: number, lane: number): number {
  const t = Math.max(0, Math.min(1, progress));
  const bump = Math.sin(Math.PI * t);
  return lane - 2 * lane * bump;
}
