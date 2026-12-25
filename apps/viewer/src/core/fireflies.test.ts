// The fireflies are a pure function of their seed, the time and the wind.
import { describe, expect, it } from 'vitest';
import { FIREFLIES, countFor, fireflyAt } from './fireflies';

describe('the sensors as fireflies', () => {
  it('sends more from a sensor that read more, within bounds', () => {
    expect(countFor(null, FIREFLIES)).toBe(6);
    expect(countFor(5.9, FIREFLIES)).toBe(12);
    expect(countFor(500, FIREFLIES)).toBe(30);
  });
  it('drifts downwind, loops over its reach, and is the same at the same time', () => {
    const a = fireflyAt(7, 3, [2, 0], FIREFLIES), b = fireflyAt(7, 3, [2, 0], FIREFLIES);
    expect(a).toEqual(b);
    const later = fireflyAt(7, 3 + 1, [2, 0], FIREFLIES);
    // Carried east at lag x wind (1.2 m/s), unless the loop wrapped.
    const dx = later.x - a.x;
    expect(dx > 1.1 && dx < 1.3 || dx < -50).toBe(true);
    for (let t = 0; t < 200; t += 7) { const f = fireflyAt(3, t, [0, -1.5], FIREFLIES); expect(Math.abs(f.x)).toBeLessThan(10); expect(f.y).toBeLessThanOrEqual(0.001); expect(f.y).toBeGreaterThan(-FIREFLIES.reach); expect(f.glow).toBeGreaterThanOrEqual(0); expect(f.glow).toBeLessThanOrEqual(1); expect(f.z).toBeGreaterThan(0.5); }
  });
  it('hovers in still air', () => {
    const f = fireflyAt(2, 10, [0, 0], FIREFLIES);
    expect(Math.abs(f.x)).toBeLessThan(10); expect(Math.abs(f.y)).toBeLessThan(10); expect(f.glow).toBeGreaterThan(0.2);
  });
});
