import { describe, expect, it } from 'vitest';
import { edgeDistance, glassBand, glassColour } from './edge-glass';

const square: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]];
describe('stained glass bands by edge distance', () => {
  it('measures to the nearest edge, closed or not', () => {
    expect(edgeDistance(5, 5, square)).toBe(5);
    expect(edgeDistance(2, 5, square)).toBe(2);
    expect(edgeDistance(5, 9, [...square, [0, 0]])).toBe(1);
    expect(edgeDistance(0, 0, [[1, 1]])).toBe(Infinity);
  });
  it('bands step inward and the last is open-ended', () => {
    expect([glassBand(0.5, 1, 4), glassBand(1.5, 1, 4), glassBand(9, 1, 4), glassBand(Infinity, 1, 4), glassBand(3, 0, 4)]).toEqual([0, 1, 3, 0, 0]);
  });
  it('colour by band, clamped, null with no colours', () => {
    expect([glassColour(['a', 'b'], 0), glassColour(['a', 'b'], 5), glassColour([], 0)]).toEqual(['a', 'b', null]);
  });
});

import { glassPixels, pointInRing } from './edge-glass';
describe('glass pixels', () => {
  const ring: [number, number][] = [[0, 0], [0.001, 0], [0.001, 0.001], [0, 0.001]];
  it('colours inside, transparent outside, edge band first', () => {
    expect(pointInRing(5, 5, square)).toBe(true);
    expect(pointInRing(15, 5, square)).toBe(false);
    const px = glassPixels(ring, [-0.001, -0.001, 0.002, 0.002], 9, 9, 20, [[255, 0, 0], [0, 0, 255]]);
    expect(px[3]).toBe(0); // corner of the box is outside the polygon
    const centre = (4 * 9 + 4) * 4;
    expect([px[centre], px[centre + 2], px[centre + 3]]).toEqual([0, 255, 255]); // deep inside: last band
  });
  it('no colours gives an all-transparent image', () => {
    expect(glassPixels(ring, [0, 0, 0.001, 0.001], 4, 4, 10, []).every((v) => v === 0)).toBe(true);
  });
});

import { glassOf } from './edge-glass';
describe('fx.stainedGlass', () => {
  it('is off by default and keeps the band width over 2 m', () => {
    expect(glassOf(undefined).enabled).toBe(false);
    expect(glassOf({ stainedGlass: { enabled: true, src: 'x.geojson', bandM: 0.1 } })).toMatchObject({ enabled: true, src: 'x.geojson', bandM: 2 });
  });
});
