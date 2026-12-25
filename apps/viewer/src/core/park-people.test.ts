// Walkers stay inside the park, walk at a human pace and come in as it grows.
import { describe, expect, it } from 'vitest';
import { PARK_PEOPLE, walkerAt, walkerIn, walkers } from './park-people';
import { inPolygon } from './park-fx-common';

const park = [[[[0, 0], [200, 0], [200, 120], [0, 120], [0, 0]]]];
describe('the people in the park', () => {
  const w = walkers(park, 40);
  it('places every walker inside the park, the same for the same seed', () => {
    expect(w).toHaveLength(40);
    expect(walkers(park, 40)).toEqual(w);
    for (const x of w) for (let t = 0; t < 300; t += 13) { const p = walkerAt(x, t, PARK_PEOPLE.speed); expect(inPolygon(p[0], p[1], park[0])).toBe(true); }
  });
  it('walks no faster than a person', () => {
    for (const x of w.slice(0, 10)) for (let t = 0; t < 120; t += 0.5) {
      const p = walkerAt(x, t, 1.3), q = walkerAt(x, t + 0.1, 1.3);
      expect(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.1).toBeLessThan(1.3 * 1.6);
    }
  });
  it('comes in as the park grows: none on asphalt, all once grown', () => {
    expect([...Array(40).keys()].filter((i) => walkerIn(i, 40, 0))).toHaveLength(0);
    expect([...Array(40).keys()].filter((i) => walkerIn(i, 40, 1))).toHaveLength(40);
  });
});
