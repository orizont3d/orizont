import { describe, expect, it } from 'vitest';
import { driveRamp, driveRampToLength, DRIVE_RAMP, runFromRecording, timerAt } from './drive-run';
import { toLngLat, type Recording, type Vehicle } from './drive';

const RATE = 20;
/** A drive from rest: accelerate to 15 m/s along heading 0 (north) for 20 s, a 90 degree right turn over 3 s, then 20 s east. */
function synthetic(): Recording {
  const frames: Vehicle[] = [];
  let x = 0, y = 0, heading = 0, speed = 0;
  const dt = 1 / RATE;
  for (let i = 0; i <= (3 + 20 + 3 + 20) * RATE; i++) {
    const t = i * dt;
    frames.push({ x, y, alt: 0, heading, speed });
    if (t < 3) speed = Math.min(15, speed + 5 * dt); else speed = 15;
    if (t >= 23 && t < 26) heading += (90 / 3) * dt;
    x += Math.sin((heading * Math.PI) / 180) * speed * dt;
    y += Math.cos((heading * Math.PI) / 180) * speed * dt;
  }
  return { origin: [23.5, 46.7], kind: 'car', rate: RATE, frames };
}
const rec = synthetic();
const last = rec.frames[rec.frames.length - 1];

describe('the race of a recording (the same rule as the live race)', () => {
  it('starts above 1 m/s, stops inside the gate, and measures the distance between the two', () => {
    const finish = toLngLat(rec.origin, last.x, last.y);
    const run = runFromRecording(rec, finish);
    expect(run.started && run.finished).toBe(true);
    expect(run.startAt!).toBeGreaterThan(0.1);
    expect(run.startAt!).toBeLessThan(0.5);
    // the gate is 30 m: the run ends 30 m before the last state
    expect(run.seconds!).toBeCloseTo(run.endAt! - run.startAt!, 6);
    expect(run.km).toBeGreaterThan(0.6);
    const total = rec.frames.slice(1).reduce((a, f, i) => a + Math.hypot(f.x - rec.frames[i].x, f.y - rec.frames[i].y), 0) / 1000;
    expect(run.km).toBeLessThan(total);
    expect(total - run.km).toBeLessThan(0.05); // the last 30 m plus the first instant
  });
  it('a recording that never reaches the gate has no time (null over wrong) but still has its distance', () => {
    const run = runFromRecording(rec, toLngLat(rec.origin, 5000, 5000));
    expect(run.finished).toBe(false);
    expect(run.seconds).toBeNull();
    expect(run.km).toBeGreaterThan(0.6);
  });
  it('a car that never moves has not started', () => {
    const still: Recording = { ...rec, frames: rec.frames.slice(0, 1).concat(Array.from({ length: 50 }, () => ({ ...rec.frames[0] }))) };
    expect(runFromRecording(still, [23.5, 46.7])).toMatchObject({ started: false, finished: false, seconds: null, km: 0 });
  });
});

describe('the drive time ramp: clip seconds to recording seconds', () => {
  const ramp = driveRamp(rec);
  const total = (rec.frames.length - 1) / RATE;
  it('is shorter than the recording, monotone, and covers it end to end', () => {
    expect(ramp.recordingAt(0)).toBe(0);
    expect(ramp.recordingAt(ramp.seconds)).toBeCloseTo(total, 6);
    expect(ramp.seconds).toBeLessThan(total * 0.8);
    expect(ramp.seconds).toBeGreaterThan(total / DRIVE_RAMP.fast);
    let prev = -1;
    for (let c = 0; c <= ramp.seconds; c += 0.05) { const r = ramp.recordingAt(c); expect(r).toBeGreaterThanOrEqual(prev); prev = r; }
  });
  it('runs fast along the straights and at the real pace through the turn and at the start', () => {
    expect(ramp.paceAt(12)).toBeGreaterThan(DRIVE_RAMP.fast - 0.2); // the north straight
    expect(ramp.paceAt(40)).toBeGreaterThan(DRIVE_RAMP.fast - 0.2); // the east straight
    expect(ramp.paceAt(24.5)).toBeLessThan(1.2); // the middle of the turn
    expect(ramp.paceAt(0)).toBeLessThan(1.6); // the start eases in: the car is still slow
    expect(ramp.paceAt(0)).toBeLessThan(ramp.paceAt(12));
    for (let r = 0; r <= total; r += 0.5) { expect(ramp.paceAt(r)).toBeGreaterThanOrEqual(1); expect(ramp.paceAt(r)).toBeLessThanOrEqual(DRIVE_RAMP.fast + 1e-9); }
  });
  it('the inverse maps back', () => {
    for (const r of [0, 3, 12.5, 24, 30, 45]) expect(ramp.recordingAt(ramp.clipAt(r))).toBeCloseTo(r, 3);
  });
  it('the stopwatch drawn is the real one: the recording clock, never sped up, held at the finish', () => {
    const run = runFromRecording(rec, toLngLat(rec.origin, last.x, last.y));
    expect(timerAt(ramp, run, 0)).toBe(0);
    const mid = ramp.clipAt(30);
    expect(timerAt(ramp, run, mid)).toBeCloseTo(30 - run.startAt!, 2); // 30 recording seconds in, not 30 clip seconds
    expect(timerAt(ramp, run, ramp.seconds)).toBeCloseTo(run.seconds!, 6);
    expect(run.seconds!).toBeGreaterThan(ramp.seconds); // a clip shorter than the real run, the timer still real
    const never = { ...run, startAt: null, endAt: null, seconds: null, started: false, finished: false };
    expect(timerAt(ramp, never, 5)).toBe(0);
  });
  it('a window of the recording: the ramped part starts at its own 0', () => {
    const part = driveRamp(rec, 10, 40);
    expect(part.recordingAt(0)).toBeCloseTo(10, 6);
    expect(part.recordingAt(part.seconds)).toBeCloseTo(40, 6);
  });
});

describe('a ramp to a given length', () => {
  const total = (rec.frames.length - 1) / RATE;
  it('finds the straights\' pace that makes the drive last the asked time, the turns still at the real pace', () => {
    const r = driveRampToLength(rec, 16);
    expect(r.reached).toBe(true);
    expect(r.ramp.seconds).toBeCloseTo(16, 1);
    expect(r.fast).toBeGreaterThan(DRIVE_RAMP.fast);
    expect(r.ramp.paceAt(24.5)).toBeLessThan(1.2);
    expect(r.ramp.recordingAt(r.ramp.seconds)).toBeCloseTo(total, 6);
  });
  it('says so when the turns alone take longer than the clip (the length or the turns\' pace has to give), and the floor', () => {
    const r = driveRampToLength(rec, 3);
    expect(r.reached).toBe(false);
    expect(r.floor).toBeGreaterThan(3);
    const faster = driveRampToLength(rec, r.floor * 0.7, 0, total, { turnPace: 2 });
    expect(faster.floor).toBeLessThan(r.floor);
  });
});
