import { describe, expect, it } from 'vitest';
import { ifft2, waveField, WAVE_LAYERS } from './lean-water';

describe('the LEAN wave field', () => {
  it('inverts a single frequency into a cosine', () => {
    const n = 8, re = new Float64Array(n * n), im = new Float64Array(n * n);
    re[1] = 1; re[n - 1] = 1; // H(1) = H(-1) = 1 along x
    ifft2(re, im, n);
    expect(re[0]).toBeCloseTo(2, 9);               // 2 cos(0): H(1) + H(-1)
    expect(re[n / 2]).toBeCloseTo(-2, 9);          // half a tile on: 2 cos(pi)
    expect(re[n]).toBeCloseTo(2, 9);               // the same on every row (the column pass spreads row 0's DC)
    expect(im.every((v) => Math.abs(v) < 1e-9)).toBe(true);
  });
  it('bakes slopes and heights with an RMS of 1, and the slope squared in blue', () => {
    const f = waveField(64, 7);
    const L = f.levels[0];
    let s2 = 0, h2 = 0;
    for (let i = 0; i < 64 * 64; i++) { s2 += L[i * 4] ** 2 + L[i * 4 + 1] ** 2; h2 += L[i * 4 + 3] ** 2; expect(L[i * 4 + 2]).toBeCloseTo(L[i * 4] ** 2 + L[i * 4 + 1] ** 2, 4); } // float32
    expect(Math.sqrt(s2 / 4096)).toBeCloseTo(1, 6);
    expect(Math.sqrt(h2 / 4096)).toBeCloseTo(1, 6);
    expect(f.levels).toHaveLength(7); // 64 .. 1
  });
  it('keeps the mean of the square above the square of the mean on the coarser levels (the unresolved variance)', () => {
    const f = waveField(64, 7);
    const L = f.levels[3];
    let varianceSum = 0;
    for (let i = 0; i < 8 * 8; i++) { const v = L[i * 4 + 2] - (L[i * 4] ** 2 + L[i * 4 + 1] ** 2); expect(v).toBeGreaterThanOrEqual(-1e-6); varianceSum += v; }
    expect(varianceSum / 64).toBeGreaterThan(0.5);
  });
  it('is the same sea for the same seed', () => {
    expect(Array.from(waveField(16, 3).levels[0].slice(0, 8))).toEqual(Array.from(waveField(16, 3).levels[0].slice(0, 8)));
    expect(WAVE_LAYERS.map((l) => l[0])).toEqual([61, 23.3, 8.7, 3.3]);
  });
});
