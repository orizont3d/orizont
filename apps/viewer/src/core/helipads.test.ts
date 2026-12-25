import { describe, expect, it } from 'vitest';
import { ringPolygon } from './helipads';

describe('helipads', () => {
  it('draws a closed ring with its hole at the radii asked', () => {
    const [outer, inner] = ringPolygon(-74, 40.7, 9, 8);
    expect(outer[0]).toEqual(outer[outer.length - 1]);
    expect((outer[0][0] - -74) * 111320 * Math.cos((40.7 * Math.PI) / 180)).toBeCloseTo(9, 5);
    expect((inner[0][0] - -74) * 111320 * Math.cos((40.7 * Math.PI) / 180)).toBeCloseTo(8, 5);
  });
});
