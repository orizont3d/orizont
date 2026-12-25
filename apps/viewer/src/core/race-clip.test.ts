import { describe, expect, it } from 'vitest';
import { formatTimer, raceClip } from './race-clip';
import { parseRecording, recordingFileName } from './drive-file';
import { recordFrame, toLngLat, type Input, type Recording, type Vehicle } from './drive';
import { litKeys } from '../ui/draw-race';

const RATE = 20;
/** Still 1 s, then W held: up to 15 m/s north for 20 s, D held for a 90 degree right turn over 3 s, then 20 s east. */
function synthetic(): Recording {
  const rec: Recording = { origin: [23.5, 46.7], kind: 'car', rate: RATE, frames: [] };
  let x = 0, y = 0, heading = 0, speed = 0;
  const dt = 1 / RATE;
  for (let i = 0; i <= (1 + 3 + 20 + 3 + 20) * RATE; i++) {
    const t = i * dt;
    const input: Input = { throttle: t >= 1 ? 1 : 0, steer: t >= 24 && t < 27 ? 1 : 0, brake: false, climb: 0 };
    recordFrame(rec, { x, y, alt: 0, heading, speed } as Vehicle, t, input);
    if (t >= 1) speed = Math.min(15, speed + 5 * dt);
    if (t >= 24 && t < 27) heading += (90 / 3) * dt;
    x += Math.sin((heading * Math.PI) / 180) * speed * dt;
    y += Math.cos((heading * Math.PI) / 180) * speed * dt;
  }
  const lastF = rec.frames[rec.frames.length - 1];
  rec.finish = toLngLat(rec.origin, lastF.x, lastF.y);
  return rec;
}

describe('the challenge as the clip hero shot', () => {
  const rec = synthetic();
  const rc = raceClip(rec, 8)!;
  it('keeps the held keys with each recorded state', () => {
    expect(rec.inputs!.length).toBe(rec.frames.length);
  });
  it('is shorter than the recording (ramped) and never shorter than the turn at its pace', () => {
    expect(rc).not.toBeNull();
    expect(rc.seconds).toBeLessThan(40);
    expect(rc.seconds).toBeGreaterThan(3);
  });
  it('the stopwatch is the REAL time: at the end it equals the run time, not the clip time', () => {
    expect(rc.timer(rc.seconds)).toBeCloseTo(rc.run.seconds!, 3);
    expect(rc.run.seconds!).toBeGreaterThan(rc.seconds);
    expect(rc.timer(0)).toBe(0);
  });
  it('the stopwatch and the km only go up', () => {
    let t = -1, k = -1;
    for (let c = 0; c <= rc.seconds; c += 0.1) {
      expect(rc.timer(c)).toBeGreaterThanOrEqual(t - 1e-9);
      expect(rc.km(c)).toBeGreaterThanOrEqual(k - 1e-9);
      t = rc.timer(c); k = rc.km(c);
    }
    expect(rc.km(rc.seconds)).toBeCloseTo(rc.run.km, 2);
  });
  it('lights the keys really held: W on the straight, D in the turn', () => {
    const turnClip = rc.ramp.clipAt(25.5);
    expect(litKeys(rc.keys(turnClip))).toEqual(new Set(['W', 'D']));
    expect(litKeys(rc.keys(rc.ramp.clipAt(10)))).toEqual(new Set(['W']));
    expect(litKeys(null).size).toBe(0);
  });
  it('a drive without a finish is not a race (null over wrong)', () => {
    expect(raceClip({ ...rec, finish: undefined }, 8)).toBeNull();
  });
  it('formats the stopwatch as m:ss.s', () => {
    expect(formatTimer(0)).toBe('0:00.0');
    expect(formatTimer(83.46)).toBe('1:23.5');
  });
});

describe('a drive as a file', () => {
  const rec = synthetic();
  it('survives the round trip', () => {
    const back = parseRecording(JSON.stringify(rec))!;
    expect(back.frames.length).toBe(rec.frames.length);
    expect(back.finish).toEqual(rec.finish);
  });
  it('refuses what is not a recording', () => {
    expect(parseRecording('nope')).toBeNull();
    expect(parseRecording('{}')).toBeNull();
    expect(parseRecording(JSON.stringify({ ...rec, kind: 'boat' }))).toBeNull();
    expect(parseRecording(JSON.stringify({ ...rec, inputs: [] }))).toBeNull();
  });
  it('names the file by place, kind and local time', () => {
    expect(recordingFileName('cluj-napoca', 'car', new Date(2026, 10, 13, 12, 45))).toBe('cursa-cluj-napoca-car-2026-11-13-1245.json');
  });
});
