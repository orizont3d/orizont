// The minimal traffic engine, pure and deterministic on the clock; off unless a look asks.
import { describe, expect, it } from 'vitest';
import { CAR_LEN, DT, ENGINE, followSpeed, overtake, overtakeOffset, stepLane, subSteps, wantedGap } from './traffic-engine';
import { CARS } from './cars';

describe('the traffic engine (fx.cars.engine)', () => {
  it('is off by default', () => { expect(ENGINE.enabled).toBe(false); expect(CARS.engine).toBe(false); expect(CARS.exhaust).toBe(false); });

  it('keeps a gap that grows with speed, brakes evenly when it is not there, speeds up on a free road', () => {
    expect(wantedGap(0)).toBe(ENGINE.gapMin);
    expect(wantedGap(10)).toBeCloseTo(ENGINE.gapMin + 12);
    expect(followSpeed(9, Infinity, 9, 9)).toBe(9);
    expect(followSpeed(5, Infinity, 9, 9)).toBeCloseTo(5 + ENGINE.accel * DT);
    const slower = followSpeed(9, 4, 0, 9);
    expect(slower).toBeLessThan(9);
    expect(slower).toBeGreaterThanOrEqual(9 - ENGINE.brakeMax * DT);
    expect(followSpeed(9, 0.1, 0, 9)).toBeCloseTo(9 - ENGINE.brakeMax * DT);
    expect(followSpeed(0.05, 0.1, 0, 9)).toBe(0);
  });

  it('a queue behind a stopped car never collides, and the same start gives the same state', () => {
    const run = () => {
      const wall = { s: 60, v: 0 };
      const cars = [{ s: 0, v: 9 }, { s: 12, v: 9 }, { s: 24, v: 9 }, wall];
      for (let k = 0; k < 30 * 20; k++) { stepLane(cars, 9); wall.v = 0; wall.s = 60; }
      return cars; // sorted along by stepLane
    };
    const a = run(), b = run();
    expect(a).toEqual(b);
    for (let i = 0; i < 3; i++) expect(a[i + 1].s - a[i].s).toBeGreaterThanOrEqual(CAR_LEN - 1e-6);
    expect(a[3].s).toBe(60);
    expect(a[2].s).toBeLessThanOrEqual(60 - CAR_LEN);
    expect(a[2].s).toBeGreaterThan(40);
    expect(a[2].v).toBeLessThan(0.5);
  });

  it('counts whole sub-steps and carries the rest', () => {
    expect(subSteps(0, 1)).toEqual({ n: 30, rest: expect.closeTo(0, 6) });
    expect(subSteps(0, 0.05).n).toBe(1);
    expect(subSteps(0, 0.05).rest).toBeCloseTo(0.05 - DT);
    expect(subSteps(5, 3)).toEqual({ n: 0, rest: 0 });
  });

  it('overtakes only on the left, on a dashed line, with the left lane free and the oncoming traffic far', () => {
    const base = { v: 14, vLead: 8, gap: 10, solid: false, oncoming: Infinity, vOncoming: 0, leftFree: true };
    expect(overtake(base).act).toBe('overtake');
    expect(overtake({ ...base, solid: true }).act).toBe('follow');
    expect(overtake({ ...base, leftFree: false }).act).toBe('follow');
    expect(overtake({ ...base, oncoming: 40, vOncoming: 12 }).act).toBe('follow');
    expect(overtake({ ...base, vLead: 14 }).act).toBe('follow');
    const o = overtake(base);
    if (o.act === 'overtake') { expect(o.seconds).toBeGreaterThan(0); expect(o.metres).toBeGreaterThan(o.seconds * 8); }
    const f = overtake({ ...base, solid: true });
    if (f.act === 'follow') expect(f.gap).toBeCloseTo(wantedGap(14));
  });

  it('the rider crosses to the left lane and back smoothly', () => {
    expect(overtakeOffset(0, 1.75)).toBeCloseTo(1.75);
    expect(overtakeOffset(0.5, 1.75)).toBeCloseTo(-1.75);
    expect(overtakeOffset(1, 1.75)).toBeCloseTo(1.75);
    expect(overtakeOffset(0.25, 1.75)).toBeLessThan(1.75);
  });
});
