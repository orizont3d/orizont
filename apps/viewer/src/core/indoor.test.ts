import { describe, expect, it } from 'vitest';
import { floorZ, FLOOR_M, outlinesByFloor } from './indoor';

describe('stacked floors', () => {
  it('puts floors at schematic heights, underground below the ground', () => {
    expect(floorZ(0)).toBeGreaterThan(0);
    expect(floorZ(1) - floorZ(0)).toBe(FLOOR_M);
    expect(floorZ(-2)).toBeLessThan(0);
  });

  it('groups outlines by floor, a feature on two floors in both, points left out', () => {
    const square = [[0, 0], [1, 0], [1, 1], [0, 0]];
    const m = outlinesByFloor([
      { geometry: { type: 'Polygon', coordinates: [square] }, properties: { levels: [0, 1] } },
      { geometry: { type: 'LineString', coordinates: [[0, 0], [2, 2]] }, properties: { levels: [-1] } },
      { geometry: { type: 'Point', coordinates: [0, 0] }, properties: { levels: [0] } },
      { geometry: { type: 'Polygon', coordinates: [square] }, properties: { levels: [] } },
    ]);
    expect([...m.keys()].sort()).toEqual([-1, 0, 1]);
    expect(m.get(0)).toHaveLength(1);
    expect(m.get(-1)?.[0]).toEqual([[0, 0], [2, 2]]);
  });
});
