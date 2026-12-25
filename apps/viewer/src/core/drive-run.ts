// What a recorded drive says about itself, and the pace it is shown at.
// 1) `runFromRecording`: the challenge's real time and distance, recomputed from the recorded states with the same rule
//    the live race uses (`stepRace`: the clock starts above 1 m/s, stops inside the finish gate), so a clip's stopwatch
//    and "km" come from the recording and never from words typed by hand. Pure.
// 2) `driveRamp`: the time ramp of the day's hero shot, as a function of the clip's clock: the film runs faster along
//    the straights and at the real pace through the turns and at the start and the stop. It maps the clip's seconds to
//    the recording's seconds (monotone, a pure function of the recording); the stopwatch drawn on the clip stays the
//    real one (`timerAt`, the recording's own clock), it is never remapped. The camera follows the car as recorded.
import { stepRace, type Race } from './drive-challenge';
import { toLocal, turn, type Recording } from './drive';

export interface RunStats {
  /** The clock started (the car passed 1 m/s). */
  started: boolean;
  /** The car entered the finish gate. */
  finished: boolean;
  /** Recording seconds at the start and at the finish (null before they happen). */
  startAt: number | null;
  endAt: number | null;
  /** The real time of the run (finish minus start), null until the gate is entered. */
  seconds: number | null;
  /** The distance driven between the start and the finish (the finish, or the last state if never reached), km. */
  km: number;
}

/** The race of a recording, state by state (the gate is GATE_M, as live); `finish` in lng / lat. */
export function runFromRecording(rec: Recording, finish: [number, number]): RunStats {
  const [fx, fy] = toLocal(rec.origin, finish[0], finish[1]);
  let race: Race = { phase: 'ready' } as Race;
  let startAt: number | null = null, endAt: number | null = null, metres = 0;
  for (let i = 0; i < rec.frames.length; i++) {
    const f = rec.frames[i], t = i / rec.rate;
    if (race.phase === 'running' && i > 0) metres += Math.hypot(f.x - rec.frames[i - 1].x, f.y - rec.frames[i - 1].y);
    race = stepRace(race, f.speed, Math.hypot(fx - f.x, fy - f.y), t);
    if (startAt === null && race.phase !== 'ready') startAt = t;
    if (race.phase === 'done') { endAt = t; break; }
  }
  return { started: startAt !== null, finished: endAt !== null, startAt, endAt, seconds: race.phase === 'done' ? race.seconds : null, km: metres / 1000 };
}

export interface RampOptions {
  /** Recording seconds shown per clip second along a straight (1 = the real pace). */
  fast: number;
  /** The same at the turns (1 = the real pace, the day's rule; raise it only when the clip's length asks for it). */
  turnPace: number;
  /** Turn rate (degrees per second, over `window`) at or under which a stretch counts as straight, and over `turnAbove` as a turn. */
  straightBelow: number;
  turnAbove: number;
  /** Seconds each side over which the turn rate is measured and the pace is smoothed. */
  window: number;
  /** Under this speed (m/s) the pace stays 1: the start and the stop are shown as they were. */
  minSpeed: number;
}
export const DRIVE_RAMP: Readonly<RampOptions> = { fast: 3, turnPace: 1, straightBelow: 4, turnAbove: 14, window: 0.75, minSpeed: 3 };

export interface DriveRamp {
  /** The clip's length in seconds for the ramped part. */
  seconds: number;
  /** Recording seconds shown `clipSeconds` into the ramped part (monotone, 0 at 0, the segment's length at `seconds`). */
  recordingAt: (clipSeconds: number) => number;
  /** The inverse. */
  clipAt: (recordingSeconds: number) => number;
  /** The pace (recording seconds per clip second) at a recording second. */
  paceAt: (recordingSeconds: number) => number;
}

const smooth = (x: number) => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c); };

/** The ramp over the recording's seconds `from` .. `to` (the whole recording by default). */
export function driveRamp(rec: Recording, from = 0, to = (rec.frames.length - 1) / rec.rate, o: RampOptions = DRIVE_RAMP): DriveRamp {
  const n = rec.frames.length, rate = rec.rate;
  const i0 = Math.max(0, Math.min(n - 1, Math.floor(from * rate))), i1 = Math.max(i0, Math.min(n - 1, Math.ceil(to * rate)));
  const w = Math.max(1, Math.round(o.window * rate));
  const raw = (i: number) => {
    const a = rec.frames[Math.max(0, i - w)], b = rec.frames[Math.min(n - 1, i + w)];
    const dt = (Math.min(n - 1, i + w) - Math.max(0, i - w)) / rate;
    if (dt <= 0 || rec.frames[i].speed < o.minSpeed) return 1; // the start and the stop at the real pace
    // The largest heading change across the window, as a rate (a swerve and back inside it still counts).
    let rateMax = Math.abs(turn(a.heading, b.heading)) / dt;
    for (let k = Math.max(0, i - w); k < Math.min(n - 1, i + w); k++) rateMax = Math.max(rateMax, Math.abs(turn(rec.frames[k].heading, rec.frames[k + 1].heading)) * rate);
    return o.turnPace + (o.fast - o.turnPace) * (1 - smooth((rateMax - o.straightBelow) / (o.turnAbove - o.straightBelow)));
  };
  const p: number[] = [];
  for (let i = i0; i <= i1; i++) p.push(raw(i));
  // Smooth the pace over the window (a moving average), so it eases into and out of a turn instead of jumping.
  const pace = p.map((_, k) => { let s = 0, c = 0; for (let j = Math.max(0, k - w); j <= Math.min(p.length - 1, k + w); j++) { s += p[j]; c++; } return s / c; });
  // Clip time at each recorded state: the integral of 1 / pace.
  const clip: number[] = [0];
  for (let k = 1; k < pace.length; k++) clip.push(clip[k - 1] + (1 / rate) / ((pace[k - 1] + pace[k]) / 2));
  const seconds = clip[clip.length - 1];
  const startRec = i0 / rate;
  const interp = (xs: number[], ys: number[], x: number) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[xs.length - 1]) return ys[ys.length - 1];
    let lo = 0, hi = xs.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m] <= x) lo = m; else hi = m; }
    return ys[lo] + ((ys[hi] - ys[lo]) * (x - xs[lo])) / (xs[hi] - xs[lo]);
  };
  const recT = pace.map((_, k) => k / rate);
  return {
    seconds,
    recordingAt: (c) => startRec + interp(clip, recT, c),
    clipAt: (r) => interp(recT, clip, r - startRec),
    paceAt: (r) => interp(recT, pace, r - startRec),
  };
}

/** The stopwatch a clip draws `clipSeconds` into the ramped part: the real time since the run started, held at the
 *  finish; 0 before the start. The clip's own clock never speeds it up. */
export function timerAt(ramp: DriveRamp, run: RunStats, clipSeconds: number): number {
  if (run.startAt === null) return 0;
  const r = ramp.recordingAt(clipSeconds);
  return Math.max(0, Math.min(r, run.endAt ?? r) - run.startAt);
}

/** The ramp that makes the part `from` .. `to` last `target` clip seconds: the straights' pace found by bisection
 *  (the turns at `o.turnPace`, 1 by default). `reached` is false when even the fastest straights (`maxFast`) leave the
 *  clip longer than `target`: the turns and the start alone take more than that at their pace, and the clip has to be
 *  longer or the turns faster (`turnPace`); `floor` says how long it then is at the very least. */
export function driveRampToLength(rec: Recording, target: number, from = 0, to = (rec.frames.length - 1) / rec.rate, o: Partial<RampOptions> = {}, maxFast = 60): { ramp: DriveRamp; fast: number; reached: boolean; floor: number } {
  const base = { ...DRIVE_RAMP, ...o };
  const at = (fast: number) => driveRamp(rec, from, to, { ...base, fast: Math.max(fast, base.turnPace) });
  const top = at(maxFast);
  if (top.seconds > target) return { ramp: top, fast: maxFast, reached: false, floor: top.seconds };
  let lo = base.turnPace, hi = maxFast;
  for (let k = 0; k < 40; k++) { const mid = (lo + hi) / 2; if (at(mid).seconds > target) lo = mid; else hi = mid; }
  const ramp = at(hi);
  return { ramp, fast: hi, reached: true, floor: top.seconds };
}
