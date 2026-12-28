import { describe, expect, it } from 'vitest';
import { momentOf, nextPlace, placeOf } from './reading-moment';

describe('the reading\'s moment', () => {
  it('a step at its end is still that step', () => { expect(momentOf(placeOf({ i: 2, p: 1 })).i).toBe(2); expect(momentOf(placeOf({ i: 2, p: 1 })).p).toBeGreaterThan(0.999); });
  it('goes toward the scroll without passing it, then stands on it', () => {
    let at = 1, n = 0; while (at !== 1.8 && n++ < 500) { const next = nextPlace(at, 1.8, 1 / 60); expect(next).toBeGreaterThan(at); expect(next).toBeLessThanOrEqual(1.8); at = next; }
    expect(at).toBe(1.8);
  });
  it('is at once under reduced motion and for a far step', () => { expect(nextPlace(0, 0.5, 0.016, true)).toBe(0.5); expect(nextPlace(0, 4, 0.016)).toBe(4); });
});
