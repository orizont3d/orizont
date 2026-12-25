// A challenge's recording as the clip's hero shot: the time ramp (faster on the straights, real at the turns, the
// start and the stop), the REAL stopwatch and km (recomputed from the recording, never remapped by the ramp) and the
// keys really held. Pure; ui/VideoExport.tsx draws it, ui/draw-race.ts paints the numbers and the capsule.
import { inputAt, stateAt, toLocal, type Input, type Recording } from './drive';
import { driveRampToLength, runFromRecording, timerAt, type DriveRamp, type RunStats } from './drive-run';

export interface RaceClip {
  /** The clip's length (seconds) of the ramped run. */
  seconds: number;
  /** Recording seconds shown at clip second `c`. */
  recordingAt: (c: number) => number;
  /** The real stopwatch at clip second `c` (0 before the start, held at the finish). */
  timer: (c: number) => number;
  /** The real km driven since the start at clip second `c`. */
  km: (c: number) => number;
  /** The keys held at clip second `c` (null for a recording without them). */
  keys: (c: number) => Input | null;
  run: RunStats;
  ramp: DriveRamp;
  /** The ramp reached the target length (false: the turns alone are longer; the clip is `seconds` long). */
  reached: boolean;
}

/** Seconds kept before the start (the car still, the clock at 0) and after the finish (the arrival). */
export const LEAD_S = 0.8, TAIL_S = 1.2;

/** The run of a challenge's recording, ramped to `target` clip seconds when the turns allow it (they stay at the real
 *  pace; when they alone are too long, the turns go at up to 2x, then the shortest clip is kept). Null when the
 *  recording has no finish or the run never started. */
export function raceClip(rec: Recording, target: number): RaceClip | null {
  if (!rec.finish) return null;
  const run = runFromRecording(rec, rec.finish);
  if (run.startAt === null) return null;
  const last = (rec.frames.length - 1) / rec.rate;
  const from = Math.max(0, run.startAt - LEAD_S), to = Math.min(last, (run.endAt ?? last) + TAIL_S);
  let r = driveRampToLength(rec, target, from, to);
  if (!r.reached) r = driveRampToLength(rec, target, from, to, { turnPace: 2 });
  const ramp = r.ramp;
  // Metres since the start, per recorded state (the same sum as runFromRecording).
  const cum: number[] = [0];
  for (let i = 1; i < rec.frames.length; i++) {
    const a = rec.frames[i - 1], b = rec.frames[i], t = i / rec.rate;
    const on = t > run.startAt && (run.endAt === null || t <= run.endAt);
    cum.push(cum[i - 1] + (on ? Math.hypot(b.x - a.x, b.y - a.y) : 0));
  }
  const kmAtRec = (t: number) => cum[Math.max(0, Math.min(cum.length - 1, Math.floor(t * rec.rate)))] / 1000;
  return {
    seconds: ramp.seconds,
    recordingAt: ramp.recordingAt,
    timer: (c) => timerAt(ramp, run, c),
    km: (c) => kmAtRec(ramp.recordingAt(c)),
    keys: (c) => inputAt(rec, ramp.recordingAt(c)),
    run, ramp, reached: r.reached,
  };
}

/** The stopwatch as shown: m:ss.s. */
export const formatTimer = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

/** The finish's distance from the car at recording second `t`, metres (for the arrival test). */
export function toFinishAt(rec: Recording, t: number): number | null {
  const v = stateAt(rec, t);
  if (!v || !rec.finish) return null;
  const [fx, fy] = toLocal(rec.origin, rec.finish[0], rec.finish[1]);
  return Math.hypot(fx - v.x, fy - v.y);
}
