// Finish F5: the relief ruler's segments.
import { describe, expect, it } from 'vitest';
import { rulerSegments } from './relief-ruler-layer';

describe('the relief ruler', () => {
  it('is 500 real metres drawn at the exaggeration, a tick every 100 m', () => {
    const s = rulerSegments(2, 400);
    expect(s.slice(0, 6)).toEqual([0, 0, 400, 0, 0, 1400]);
    // 6 ticks (0, 100 ... 500), each two points of three numbers.
    expect((s.length - 6) / 6).toBe(6);
    expect(s[6 + 2]).toBe(400);
    expect(s[s.length - 1]).toBe(1400);
  });
});
