// The drops follow a ballistic arc no higher than the jet allows; the basin's rings stay inside it.
import { describe, expect, it } from 'vitest';
import { PARK_FOUNTAIN, basinRipple, dropAt } from './park-fountain';

describe('the fountain', () => {
  it('throws drops no higher than the jet allows and keeps them over the basin', () => {
    const top = (PARK_FOUNTAIN.jet * 1.15) ** 2 / (2 * 9.81);
    for (let i = 0; i < 100; i++) for (let t = 0; t < 10; t += 0.37) { const d = dropAt(i, t, PARK_FOUNTAIN); expect(d.z).toBeLessThanOrEqual(top + 1e-6); expect(Math.hypot(d.x, d.y)).toBeLessThan(PARK_FOUNTAIN.basin); }
    expect(dropAt(5, 2.2, PARK_FOUNTAIN)).toEqual(dropAt(5, 2.2, PARK_FOUNTAIN));
  });
  it('spreads rings inside the basin', () => { for (let t = 0; t < 6; t += 0.3) { const r = basinRipple(1, 3, t, 9); expect(r.r).toBeLessThanOrEqual(9); expect(r.a).toBeGreaterThanOrEqual(0); } });
});
