// The leaves go with the real wind, within their square.
import { describe, expect, it } from 'vitest';
import { WIND_LEAVES, leafAt, windVector } from './wind-leaves';

describe('the leaves in the real wind', () => {
  it('blow away from where the wind comes from', () => {
    const w = windVector(311, 3.3, 0.8);
    expect(w.known).toBe(true);
    expect(w.dir[0]).toBeGreaterThan(0); expect(w.dir[1]).toBeLessThan(0); // from the north-west, towards the south-east
    expect(w.speed).toBeCloseTo(0.92, 2);
    expect(windVector(null, null, 0.8)).toEqual({ dir: [1, 0], speed: 0.8, known: false });
  });
  it('drift downwind, stay in their square, and are the same at the same time', () => {
    const w = windVector(270, 10, 0.8); // from the west: towards the east
    const a = leafAt(4, 10, w, WIND_LEAVES), b = leafAt(4, 10.5, w, WIND_LEAVES);
    expect(b.x - a.x > 0 || b.x - a.x < -100).toBe(true);
    for (let i = 0; i < 40; i++) for (let t = 0; t < 30; t += 4.1) { const l = leafAt(i, t, w, WIND_LEAVES); expect(Math.abs(l.x)).toBeLessThan(WIND_LEAVES.reach); expect(l.z).toBeGreaterThan(0); expect(l.z).toBeLessThan(WIND_LEAVES.height + 1); }
    expect(leafAt(7, 3, w, WIND_LEAVES)).toEqual(leafAt(7, 3, w, WIND_LEAVES));
  });
});
