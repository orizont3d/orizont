import { describe, expect, it } from 'vitest';
import { zebraStripes } from './zebra';

describe('zebra crossings from OSM', () => {
  it('lays closed stripes in a row across a north-south road, each running with the traffic', () => {
    const z = zebraStripes(23.59, 46.77, 0);
    expect(z.length).toBe(7);
    const ring = z[0][0];
    expect(ring[0]).toEqual(ring[4]);
    const k = 111320 * Math.cos((46.77 * Math.PI) / 180);
    // A stripe is 3 m along the road (north) and 0.5 m across (east).
    expect((ring[1][1] - ring[0][1]) * 111320).toBeCloseTo(3, 5);
    expect(Math.abs((ring[2][0] - ring[1][0]) * k)).toBeCloseTo(0.5, 5);
  });
});
