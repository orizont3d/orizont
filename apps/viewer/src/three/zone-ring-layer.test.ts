import { describe, expect, it } from 'vitest';
import { ribbon } from './zone-ring-layer';

describe('the zone ring ribbon', () => {
  it('two triangles a segment, `w` metres wide, at the ground heights given', () => {
    const r = ribbon([[0, 0], [10, 0], [10, 10]], [1, 2, 3], 4);
    expect(r.length).toBe(2 * 6 * 3);
    expect(Math.abs(r[1] - r[4])).toBeCloseTo(4); // across the first segment
    expect(r[2]).toBe(1);
  });
});
