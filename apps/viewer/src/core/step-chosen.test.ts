import { describe, expect, it } from 'vitest';
import { buildingIdAt, chosenTarget } from './step-chosen';

const sq = (x: number, y: number, s: number): [number, number][] => [[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]];

describe('the step chosen building', () => {
  it('finds the footprint under the point', () => {
    const fs = [{ id: 'a', geometry: { type: 'Polygon' as const, coordinates: [sq(0, 0, 1)] } }, { id: 'b', geometry: { type: 'Polygon' as const, coordinates: [sq(2, 0, 1)] } }];
    expect(buildingIdAt(fs, 2.5, 0.5)).toBe('b');
    expect(buildingIdAt(fs, 1.5, 0.5)).toBeNull();
  });
  it('prefers the smallest of nested footprints and respects holes', () => {
    const outer = { id: 'big', geometry: { type: 'Polygon' as const, coordinates: [sq(0, 0, 10), sq(4, 4, 2)] } };
    const inner = { id: 'small', geometry: { type: 'Polygon' as const, coordinates: [sq(1, 1, 1)] } };
    expect(buildingIdAt([outer, inner], 1.5, 1.5)).toBe('small');
    expect(buildingIdAt([outer], 5, 5)).toBeNull();
    expect(buildingIdAt([outer], 8, 8)).toBe('big');
  });
  it('reads multipolygons', () => {
    const m = { id: 'm', geometry: { type: 'MultiPolygon' as const, coordinates: [[sq(0, 0, 1)], [sq(5, 5, 1)]] } };
    expect(buildingIdAt([m], 5.5, 5.5)).toBe('m');
  });
  it('tells an id from a point', () => {
    expect(chosenTarget('w123')).toEqual({ id: 'w123' });
    expect(chosenTarget([23.5, 46.7])).toEqual({ at: [23.5, 46.7] });
    expect(chosenTarget(undefined)).toBeNull();
  });
});
