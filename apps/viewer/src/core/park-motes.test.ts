// The motes rise and glow within their bounds, with the park.
import { describe, expect, it } from 'vitest';
import { PARK_MOTES, moteAt, motesShown } from './park-motes';

describe('the motes', () => {
  it('rise from the grass to their height, glowing in between', () => {
    for (let i = 0; i < 50; i++) for (let t = 0; t < 40; t += 3.3) { const m = moteAt(i, t, PARK_MOTES); expect(m.z).toBeGreaterThanOrEqual(0.5); expect(m.z).toBeLessThanOrEqual(PARK_MOTES.height + 0.5); expect(m.glow).toBeGreaterThanOrEqual(0); expect(m.glow).toBeLessThanOrEqual(1); }
  });
  it('show with the park', () => { expect(motesShown(160, 0.4)).toBe(0); expect(motesShown(160, 1)).toBe(160); });
});
