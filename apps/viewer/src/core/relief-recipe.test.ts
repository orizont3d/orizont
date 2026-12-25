// The relief recipe: the ramp, the range, the hillshade's light and the three cumulative pictures.
import { describe, expect, it } from 'vitest';
import { heightRange, hillshade, rampAt, reliefSteps, rgb } from './relief-recipe';

describe('relief recipe', () => {
  it('reads colours and walks the ramp from its first stop to its last', () => {
    expect(rgb('#0b6f86')).toEqual([11, 111, 134]); expect(rgb('#fff')).toEqual([255, 255, 255]);
    const ramp = [[0, 0, 0], [100, 100, 100], [200, 0, 0]] as [number, number, number][];
    expect(rampAt(ramp, 0)).toEqual([0, 0, 0]); expect(rampAt(ramp, 1)).toEqual([200, 0, 0]);
    expect(rampAt(ramp, 0.25)).toEqual([50, 50, 50]); expect(rampAt(ramp, 2)).toEqual([200, 0, 0]);
  });
  it('finds the range, with a span for a flat tile and NaN ignored', () => {
    expect(heightRange(new Float32Array([300, NaN, 420, 350]))).toEqual({ min: 300, max: 420 });
    expect(heightRange(new Float32Array([5, 5, 5]))).toEqual({ min: 5, max: 6 });
    expect(heightRange(new Float32Array([NaN]))).toEqual({ min: 0, max: 1 });
  });
  it('lights a slope that faces the sun and darkens the one that faces away; a plain is even', () => {
    const w = 9, h = 9;
    const ridge = new Float32Array(w * h); // a ridge along the middle column: the west flank faces west, the east one east
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) ridge[y * w + x] = 500 - Math.abs(x - 4) * 60;
    const fromWest = hillshade(ridge, w, h, 30, 270, 35);
    expect(fromWest[4 * w + 2]).toBeGreaterThan(fromWest[4 * w + 6]);
    const fromEast = hillshade(ridge, w, h, 30, 90, 35);
    expect(fromEast[4 * w + 6]).toBeGreaterThan(fromEast[4 * w + 2]);
    const plain = hillshade(new Float32Array(w * h).fill(200), w, h, 30, 315, 45);
    expect(plain[0]).toBeCloseTo(plain[40], 6); expect(plain[40]).toBeCloseTo(Math.sin((45 * Math.PI) / 180), 6);
    // At night the light stays low but on: the forms still read.
    const night = hillshade(ridge, w, h, 30, 270, -20);
    expect(night[4 * w + 2]).toBeGreaterThan(night[4 * w + 6]);
  });
  it('draws three pictures: grey by height, the ramp by height, the ramp shaded', () => {
    const w = 5, h = 5;
    const slope = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) slope[y * w + x] = 100 + x * 50;
    const [grey, colour, shaded] = reliefSteps(slope, w, h, 30, { ramp: ['#000000', '#ffffff'], shadow: '#000000', highlight: '#ffffff', strength: 0.5 }, { azimuth: 270, altitude: 40 });
    expect(grey[0]).toBe(40); expect(grey[4 * 4]).toBe(240); expect(grey[3]).toBe(255);
    expect(colour[0]).toBe(0); expect(colour[4 * 4]).toBe(255); expect(colour[2 * 4]).toBe(128);
    // A slope rising to the east faces west: lit from the west it is brighter than the plain colour, from the east darker.
    expect(shaded[2 * 4]).toBeGreaterThan(colour[2 * 4]);
    const [, , away] = reliefSteps(slope, w, h, 30, { ramp: ['#000000', '#ffffff'], shadow: '#000000', highlight: '#ffffff', strength: 0.5 }, { azimuth: 90, altitude: 40 });
    expect(away[2 * 4]).toBeLessThan(colour[2 * 4]);
  });
});
