import { describe, expect, it } from 'vitest';
import type { FeatureCollection } from 'geojson';
import { morph } from './schematic-morph';

const fc: FeatureCollection = { type: 'FeatureCollection', features: [
  { type: 'Feature', properties: { line: '1', geo: [[0, 0], [1, 1]] }, geometry: { type: 'LineString', coordinates: [[0, 2], [2, 2]] } },
  { type: 'Feature', properties: { station: 'A', geo: [0, 0] }, geometry: { type: 'Point', coordinates: [0, 2] } },
] };

describe('the network between geographic and schematic', () => {
  it('is geographic at 0, schematic at 1, half way between at 0.5', () => {
    const at = (k: number) => morph(fc, k).features[0].geometry as { coordinates: number[][] };
    expect(at(0).coordinates).toEqual([[0, 0], [1, 1]]);
    expect(at(1).coordinates).toEqual([[0, 2], [2, 2]]);
    expect(at(0.5).coordinates[1]).toEqual([1.5, 1.5]);
    expect((morph(fc, 0).features[1].geometry as { coordinates: number[] }).coordinates).toEqual([0, 0]);
  });
});
