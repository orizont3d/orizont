// The paths stay inside the park and are drawn in order.
import { describe, expect, it } from 'vitest';
import { PARK_PATHS, pathDots } from './park-paths';
import { inPolygon } from './park-fx-common';

describe('the paths drawing themselves', () => {
  const park = [[[[0, 0], [200, 0], [200, 120], [0, 120], [0, 0]]]];
  it('keeps every dot inside the park, the drawing order between 0 and 1', () => {
    const d = pathDots(park, PARK_PATHS);
    expect(d.length).toBeGreaterThan(50);
    for (const p of d) { expect(inPolygon(p.x, p.y, park[0])).toBe(true); expect(p.at).toBeGreaterThanOrEqual(0); expect(p.at).toBeLessThanOrEqual(1); }
    expect(pathDots(park, PARK_PATHS)).toEqual(d);
  });
});
