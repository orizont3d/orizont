// The OKLab ramp keeps its ends, is monotone in lightness for a light-to-dark pair, and rejects bad input.
import { describe, expect, it } from 'vitest';
import { oklab, parseHex } from './color';
import { fromOklab, oklabRamp } from './ok-ramp';

describe('OKLab ramp', () => {
  it('round trip of the conversion', () => {
    for (const c of ['#336699', '#e8c070', '#101010']) { const rgb = parseHex(c)!; const back = fromOklab(oklab(rgb)); back.forEach((v, i) => expect(Math.abs(v - rgb[i])).toBeLessThanOrEqual(1)); }
  });
  it('keeps the ends and the count', () => {
    const r = oklabRamp(['#ffffe0', '#08306b'], 7)!;
    expect(r).toHaveLength(7); expect(r[0]).toBe('#ffffe0'); expect(r[6]).toBe('#08306b');
  });
  it('lightness falls evenly from light to dark', () => {
    const L = oklabRamp(['#ffffe0', '#08306b'], 6)!.map((c) => oklab(parseHex(c)!)[0]);
    const steps = L.slice(1).map((v, i) => L[i] - v);
    expect(steps.every((s) => s > 0)).toBe(true);
    expect(Math.max(...steps) - Math.min(...steps)).toBeLessThan(0.03);
  });
  it('three stops pass through the middle one', () => { expect(oklabRamp(['#ff0000', '#ffff00', '#00aa00'], 3)![1]).toBe('#ffff00'); });
  it('null over a wrong ramp', () => { expect(oklabRamp(['#fff', 'nope'], 4)).toBeNull(); expect(oklabRamp(['#ffffff'], 4)).toBeNull(); expect(oklabRamp(['#fff', '#000'], 1)).toBeNull(); });
});
