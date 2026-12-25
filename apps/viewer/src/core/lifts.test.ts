import { describe, expect, it } from 'vitest';
import { cabinsAt, DWELL_S, LIFT_KINDS } from './lifts';

describe('cabins on the real aerialways', () => {
  it('a gondola loop carries cabins at its spacing, half going up and half coming down', () => {
    const c = cabinsAt('gondola', 1400, 0);
    expect(c.length).toBe(Math.round(2800 / LIFT_KINDS.gondola.spacing));
    expect(c.filter((x) => x.side === 1).length).toBe(c.length / 2);
    for (const x of c) { expect(x.s).toBeGreaterThanOrEqual(0); expect(x.s).toBeLessThanOrEqual(1400); }
  });

  it('cabins move at the line speed and come round', () => {
    const a = cabinsAt('chair_lift', 500, 0)[0], b = cabinsAt('chair_lift', 500, 10)[0];
    expect(b.s - a.s).toBeCloseTo(10 * LIFT_KINDS.chair_lift.speed);
    const loop = 1000 / LIFT_KINDS.chair_lift.speed;
    expect(cabinsAt('chair_lift', 500, loop)[0].s).toBeCloseTo(a.s);
  });

  it('a cable car shuttles two cabins and waits at the stations', () => {
    const L = 800, travel = L / LIFT_KINDS.cable_car.speed;
    expect(cabinsAt('cable_car', L, 0)).toEqual([{ s: 0, side: 1 }, { s: L, side: -1 }]);
    expect(cabinsAt('cable_car', L, travel / 2)[0].s).toBeCloseTo(L / 2);
    expect(cabinsAt('cable_car', L, travel + DWELL_S / 2)[0].s).toBe(L);
    expect(cabinsAt('cable_car', L, 2 * travel + 2 * DWELL_S)[0].s).toBeCloseTo(0);
  });

  it('nothing on an empty line or at no speed', () => {
    expect(cabinsAt('gondola', 0, 5)).toEqual([]);
    expect(cabinsAt('gondola', 500, 5, 0)).toEqual([]);
  });
});
