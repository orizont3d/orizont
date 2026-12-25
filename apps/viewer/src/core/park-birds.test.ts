// The birds arrive with the green and circle low over the park, a pure function of the time.
import { describe, expect, it } from 'vitest';
import { PARK_BIRDS, birdAt } from './park-birds';

describe('the birds over the new park', () => {
  it('arrive only once the green is nearly done and then circle low over it', () => {
    for (let i = 0; i < 26; i++) expect(birdAt(i, 10, 0.3, PARK_BIRDS)).toBeNull();
    for (let i = 0; i < 26; i++) for (let t = 0; t < 60; t += 7) {
      const b = birdAt(i, t, 1, PARK_BIRDS)!;
      expect(Math.hypot(b.x, b.y)).toBeLessThan(PARK_BIRDS.radius * 1.3);
      expect(b.z).toBeGreaterThan(PARK_BIRDS.low - 4); expect(b.z).toBeLessThan(PARK_BIRDS.high + 4);
      expect(b.beat).toBeGreaterThan(0.7); expect(b.beat).toBeLessThanOrEqual(1);
    }
    expect(birdAt(3, 12.5, 1, PARK_BIRDS)).toEqual(birdAt(3, 12.5, 1, PARK_BIRDS));
  });
});
