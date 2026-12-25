// The noise blanket (core/sound-blanket.ts, three/sound-blanket-layer.ts). The zoom's crossfade, the band
// colours, the sparkles' twinkle and plan, the haze's height, the surface's undulation, the form's wiring.
import { describe, expect, it } from 'vitest';
import { FX_FAMILIES } from './fx-families';
import { readGrid, type NoiseGrid } from './noise-volume';
import { OFFICIAL_RAMP } from './sound-legend';
import { latticeHash } from './sound-particles';
import { BAND_GLSL, BAND_QUIET_ALPHA, bandAlpha, bandColour, bandIndex, BLANKET_BANDS, blanketMix, FOG_ZOOM, fogTop, planSparkles, SPARKLE_CAP, SPARKLE_PER_CELL, sparkleSize, SWELL_M, twinkle, TWINKLE_GLSL, TWINKLE_STILL, WAVE_ZOOM, waveSwell } from './sound-blanket';

/** A loud street across quiet blocks, levels from 50 dB up. */
function smallGrid(cols = 40, rows = 30): NoiseGrid {
  const out: number[] = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const d = Math.abs(j - 15), road = Math.max(50, 78 - d * 2.5 - latticeHash(i, j) * 2);
    out.push(i, j, 0, Math.round(road * 10), -990);
  }
  return readGrid({ origin: [23.5, 46.7], kx: 76253, ky: 111320, cell: 25, count: cols * rows }, new Int16Array(out).buffer);
}

describe('the blanket: haze or surface by the zoom', () => {
  it('is the surface alone up to zoom 15 and the haze alone from 16.5', () => {
    for (const z of [3, 13.8, 14.99, WAVE_ZOOM]) expect(blanketMix(z)).toEqual({ fog: 0, wave: 1 });
    for (const z of [FOG_ZOOM, 16.51, 18, 22]) expect(blanketMix(z)).toEqual({ fog: 1, wave: 0 });
  });
  it('crosses over smoothly: monotone, the two adding up to 1, half and half in the middle, no jump', () => {
    let prev = blanketMix(14.5);
    for (let z = 14.5; z <= 17.0001; z += 0.01) {
      const m = blanketMix(z);
      expect(m.fog).toBeGreaterThanOrEqual(prev.fog);
      expect(m.wave).toBeLessThanOrEqual(prev.wave);
      expect(m.fog + m.wave).toBeCloseTo(1, 12);
      expect(m.fog - prev.fog).toBeLessThan(0.012);
      prev = m;
    }
    expect(blanketMix(15.75).fog).toBeCloseTo(0.5, 12);
    expect(blanketMix(15.01).fog).toBeLessThan(0.001);
    expect(blanketMix(16.49).wave).toBeLessThan(0.001);
  });
});

describe('the blanket: stepped 5 dB bands, the clip legend\'s colours', () => {
  it('gives the band colour at 49, 50, 54.9, 55, 72 and 80 dB', () => {
    expect(bandColour(49)).toBe('#4bd1a0');
    expect(bandColour(50)).toBe('#e8f3c6');
    expect(bandColour(54.9)).toBe('#e8f3c6');
    expect(bandColour(55)).toBe('#c9d94a');
    expect(bandColour(72)).toBe('#e5484d');
    expect(bandColour(80)).toBe('#5e0b45');
  });
  it('is banded, never a mix: every level gets one of the eight colours, each band 5 dB wide from its lower edge', () => {
    for (let db = 30; db <= 100; db += 0.1) expect(BLANKET_BANDS).toContain(bandColour(db));
    for (const [from, colour] of OFFICIAL_RAMP) { expect(bandColour(from)).toBe(colour); expect(bandColour(from + 4.99)).toBe(from === 80 ? '#5e0b45' : colour); }
    expect(bandColour(95)).toBe('#5e0b45');
    expect(bandIndex(-20)).toBe(0);
    expect(BLANKET_BANDS).toHaveLength(8);
  });
  it('draws under 50 dB muted, at low opacity', () => {
    expect(bandAlpha(49.9)).toBe(BAND_QUIET_ALPHA);
    expect(BAND_QUIET_ALPHA).toBeLessThan(0.5);
    expect(bandAlpha(50)).toBe(1);
  });
  it('reads the band in the shader with no loop', () => {
    expect(BAND_GLSL).toContain('uniform vec3 uBandRgb[8]');
    expect(BAND_GLSL).not.toMatch(/\bfor\b/);
  });
});

describe('the blanket: the sparkles', () => {
  it('twinkles deterministically: the same seed and second give the same value', () => {
    for (const seed of [0, 0.137, 0.5, 0.999]) for (const t of [0, 1.25, 17.5, 300]) expect(twinkle(seed, t)).toBe(twinkle(seed, t));
  });
  it('twinkles slowly, between 0.15 and 1, each seed on its own phase', () => {
    let lo = 1, hi = 0;
    for (let t = 0; t < 20; t += 0.05) { const v = twinkle(0.42, t); lo = Math.min(lo, v); hi = Math.max(hi, v); expect(Math.abs(twinkle(0.42, t + 1 / 30) - v)).toBeLessThan(0.08); }
    expect(lo).toBeGreaterThanOrEqual(0.15); expect(lo).toBeLessThan(0.17);
    expect(hi).toBeLessThanOrEqual(1); expect(hi).toBeGreaterThan(0.98);
    expect(twinkle(0.1, 3)).not.toBe(twinkle(0.6, 3));
  });
  it('is constant with reduced motion: no seed, no second changes it', () => {
    for (const seed of [0, 0.3, 0.77]) for (const t of [0, 2, 9.5, 120]) expect(twinkle(seed, t, true)).toBe(TWINKLE_STILL);
    expect(TWINKLE_GLSL).toContain(`return ${TWINKLE_STILL}`);
  });
  it('are 2 to 4 px, larger where louder', () => {
    expect(sparkleSize(50)).toBe(4); expect(sparkleSize(65)).toBe(6); expect(sparkleSize(80)).toBe(8); expect(sparkleSize(95)).toBe(8); expect(sparkleSize(40)).toBe(4);
  });
  it('are planned the same on every run, more where louder, inside their cells', () => {
    const g = smallGrid(), a = planSparkles(g), b = planSparkles(g);
    expect(a.count).toBeGreaterThan(0);
    expect(Array.from(a.x)).toEqual(Array.from(b.x));
    expect(Array.from(a.seed)).toEqual(Array.from(b.seed));
    let loud = 0, quiet = 0;
    for (let n = 0; n < a.count; n++) {
      const j = Math.floor(a.y[n] / g.cell);
      expect(a.x[n]).toBeGreaterThanOrEqual(0); expect(a.x[n]).toBeLessThanOrEqual(40 * g.cell);
      expect(a.u[n]).toBeGreaterThanOrEqual(0); expect(a.u[n]).toBeLessThan(1);
      if (Math.abs(j - 15) <= 2) loud++; else if (Math.abs(j - 15) >= 10) quiet++;
    }
    // 5 loud rows against 11 quiet ones: still more points on the street.
    expect(loud).toBeGreaterThan(quiet * 2);
    expect(a.count).toBeLessThanOrEqual(g.count * SPARKLE_PER_CELL);
  });
  it('never go over the cap', () => {
    expect(SPARKLE_CAP).toBeLessThanOrEqual(40_000);
    const g = smallGrid();
    const free = planSparkles(g).count;
    expect(planSparkles(g, 1).count).toBeLessThanOrEqual(1);
    for (const cap of [50, 200, Math.floor(free / 2)]) {
      const n = planSparkles(g, cap).count;
      expect(n).toBeLessThanOrEqual(cap);
      expect(n).toBeGreaterThan(cap * 0.7);
    }
    const big = smallGrid(300, 200);
    expect(planSparkles(big).count).toBeLessThanOrEqual(SPARKLE_CAP);
  });
});

describe('the blanket: the haze low over the streets, the surface undulating', () => {
  it('keeps the haze between 3 m and 25 m by the level', () => {
    expect(fogTop(50)).toBe(3); expect(fogTop(65)).toBe(14); expect(fogTop(80)).toBe(25); expect(fogTop(95)).toBe(25); expect(fogTop(45)).toBe(3);
  });
  it('undulates on the clip clock, larger where louder, still with reduced motion or on the ground', () => {
    expect(waveSwell(120, 340, 70, 48, 5)).toBe(waveSwell(120, 340, 70, 48, 5));
    let quiet = 0, loud = 0;
    for (let t = 0; t < 60; t += 0.1) { quiet = Math.max(quiet, Math.abs(waveSwell(120, 340, 52, 48, t))); loud = Math.max(loud, Math.abs(waveSwell(120, 340, 78, 48, t))); }
    expect(loud).toBeGreaterThan(quiet * 2);
    expect(loud).toBeLessThanOrEqual(SWELL_M);
    expect(waveSwell(120, 340, 70, 48, 5, true)).toBe(0);
    expect(waveSwell(120, 340, 48, 48, 5)).toBe(0);
  });
});

describe('the blanket: the form', () => {
  it('is in the sea of sound\'s list of forms', () => {
    const form = FX_FAMILIES.find((f) => f.id === 'noiseVolume')?.params.find((p) => p.path === 'fx.noiseVolume.form') as { options?: string[] } | undefined;
    expect(form?.options).toContain('blanket');
  });
});

describe('the sparkles by zoom', () => {
  it('small and faint city-wide, full size close up', async () => {
    const { sparkleZoomK } = await import('./sound-blanket');
    expect(sparkleZoomK(12)).toBe(0.3); expect(sparkleZoomK(13)).toBe(0.3); expect(sparkleZoomK(16)).toBe(1); expect(sparkleZoomK(18)).toBe(1);
    expect(sparkleZoomK(14.5)).toBeCloseTo(0.65, 6);
  });
});
