import { describe, expect, it } from 'vitest';
import { LAMP_SKY, lampSky, spanningForest } from './lamp-sky';
import { fxDefaults } from '../core/fx';

// Four lamps 30 m apart along a street (east-west) and one 500 m away.
const k = 1 / (111320 * Math.cos((46.757 * Math.PI) / 180));
const street: [number, number][] = [0, 1, 2, 3].map((i) => [23.54 + i * 30 * k, 46.757]);
const far: [number, number] = [23.54, 46.757 + 500 / 111320];

describe('The lamps as a star chart', () => {
  it('is off by default', () => { expect(fxDefaults().lampSky.enabled).toBe(false); });
  it('joins the street\'s lamps in a chain, never across the gap', () => {
    const e = spanningForest([...street, far], LAMP_SKY.link);
    expect(e).toHaveLength(3);
    expect(e.every(([i, j]) => i !== 4 && j !== 4)).toBe(true);
    expect(spanningForest([], 60)).toEqual([]);
  });
  it('is a forest: no cycle among close lamps', () => {
    const square: [number, number][] = [[23.54, 46.757], [23.54 + 20 * k, 46.757], [23.54, 46.757 + 20 / 111320], [23.54 + 20 * k, 46.757 + 20 / 111320]];
    expect(spanningForest(square, 60)).toHaveLength(3);
  });
  it('gives lines then stars', () => {
    const fc = lampSky(street, 60);
    expect(fc.features.filter((f) => f.properties!.kind === 'star')).toHaveLength(4);
    expect(fc.features[0].properties!.kind).toBe('line');
  });
});
