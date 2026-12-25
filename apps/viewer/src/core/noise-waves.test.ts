// The sound waves, their height, colour and night fall.
import { describe, expect, it } from 'vitest';
import { buildWaves, hourShift, NOISE_WAVES, waveColour, waveDb, waveHeight } from './noise-waves';

describe('the sound waves', () => {
  it('stand as tall as the dB above the quiet floor', () => {
    expect(waveHeight(40, NOISE_WAVES)).toBe(0);
    expect(waveHeight(70, NOISE_WAVES)).toBe(75);
    expect(waveHeight(30, NOISE_WAVES)).toBe(0);
  });

  it('go from blue when quiet to red-magenta when loud, through the stops', () => {
    expect(waveColour(40)).toEqual(waveColour(45));
    const q = waveColour(45), l = waveColour(80);
    expect(q[2]).toBeGreaterThan(q[0]);
    expect(l[0]).toBeGreaterThan(l[2]);
    expect(waveColour(90)).toEqual(l);
  });

  it('fall at night with the traffic model, only on the roads', () => {
    expect(Math.abs(hourShift(13))).toBeLessThan(2);
    expect(hourShift(3)).toBeLessThan(-8);
    expect(waveDb(70, 'primary', 3, NOISE_WAVES)).toBeLessThan(62);
    expect(waveDb(70, 'rail', 3, NOISE_WAVES)).toBe(70);
    expect(waveDb(70, 'primary', null, NOISE_WAVES)).toBe(70);
    expect(waveDb(70, 'primary', 3, { ...NOISE_WAVES, night: false })).toBe(70);
    // Never louder than the layer's value at a peak hour, never under the floor.
    expect(waveDb(70, 'primary', 8, NOISE_WAVES)).toBe(70);
    expect(waveDb(45, 'residential', 3, NOISE_WAVES)).toBe(40);
  });

  it('builds one quad of two triangles per piece of a line', () => {
    const w = buildWaves([{ coords: [[0, 0], [10, 0], [10, 0.1], [10, 20]], db: 70, traffic: true }]);
    expect(w.count).toBe(12);
    expect([...w.top.slice(0, 6)]).toEqual([0, 0, 1, 0, 1, 1]);
    // The 0.1 m piece is skipped; the next one runs from 10 m to 29.9 m along.
    expect([...w.along.slice(6, 12)].map((x) => Math.round(x * 10) / 10)).toEqual([10, 29.9, 29.9, 10, 29.9, 10]);
    expect([...w.normals.slice(0, 2)]).toEqual([-0, 1]);
  });
});
