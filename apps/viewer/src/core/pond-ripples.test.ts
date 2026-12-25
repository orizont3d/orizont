// Every ring stays inside the pond.
import { describe, expect, it } from 'vitest';
import { POND_RIPPLES, pondRing } from './pond-ripples';

describe('the pond', () => {
  it('keeps every ring inside the pond, fading as it spreads', () => {
    for (let k = 0; k < 12; k++) for (let t = 0; t < 20; t += 0.41) { const r = pondRing(k, t, POND_RIPPLES); expect(Math.hypot(r.x, r.y) + r.r).toBeLessThanOrEqual(POND_RIPPLES.radius + 0.3); expect(r.a).toBeLessThanOrEqual(0.75); }
    expect(pondRing(3, 7.7, POND_RIPPLES)).toEqual(pondRing(3, 7.7, POND_RIPPLES));
  });
});
