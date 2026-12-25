import { describe, expect, it } from 'vitest';
import { SUNWARD, SUNWARD_MAX_LEVEL, skyViewCos, sunwardColor, sunwardDay, sunwardUniforms, sunwardWeights, warmHaze } from './aerial-sun';
import { AERIAL } from './volumes';

const look = { ...SUNWARD, sun: 1 };
const at = (deg: number, alt = 3) => sunwardWeights(Math.cos((deg * Math.PI) / 180), alt, look);

describe('the haze toward the sun', () => {
  it('is off in the defaults: the minimal template and every theme that does not ask keep their fog', () => {
    expect(SUNWARD.sun).toBe(0);
    expect((AERIAL as { sun?: number }).sun).toBe(0);
    expect(sunwardWeights(1, 3, SUNWARD)).toEqual({ warm: 0, cool: 0 });
    expect(sunwardColor('#5f7391', '#ffe0a0', '#93a7bd', { warm: 0, cool: 0 })).toBe('#5f7391');
  });
  it('the warm lobe is largest straight at the sun, falls without a jump, and is 0 from 90 degrees', () => {
    const w = Array.from({ length: 181 }, (_, d) => at(d).warm);
    expect(w[0]).toBeCloseTo(sunwardDay(3), 6);
    for (let d = 1; d <= 180; d++) {
      expect(w[d]).toBeLessThanOrEqual(w[d - 1] + 1e-12);
      expect(Math.abs(w[d] - w[d - 1])).toBeLessThan(0.05);
    }
    expect(w[90]).toBeCloseTo(0, 12);
    expect(w[180]).toBe(0);
  });
  it('symmetric left and right of the sun, 0 from 90 degrees on: the lobe and the sky by bearing', () => {
    for (const d of [5, 20, 45, 80, 120, 170]) {
      expect(at(d).warm).toBeCloseTo(at(-d).warm, 12);
      expect(at(d).cool).toBeCloseTo(at(-d).cool, 12);
      expect(skyViewCos(240 + d, 240, 3)).toBeCloseTo(skyViewCos(240 - d, 240, 3), 12);
    }
    expect(at(180).warm).toBe(0);
    expect(at(0).warm).toBeGreaterThan(at(10).warm);
  });
  it('the cool tint is 0 toward the sun and largest straight away from it', () => {
    expect(at(0).cool).toBe(0);
    expect(at(89).cool).toBe(0);
    expect(at(180).cool).toBeCloseTo(sunwardDay(3) * SUNWARD.sunCool, 9);
    expect(at(135).cool).toBeLessThan(at(180).cool);
  });
  it('a narrower lobe with a larger exponent', () => {
    const wide = sunwardWeights(Math.cos(0.5), 3, { ...look, sunLobe: 2 }).warm, narrow = sunwardWeights(Math.cos(0.5), 3, { ...look, sunLobe: 16 }).warm;
    expect(narrow).toBeLessThan(wide);
  });
  it('fades out after sunset and weakens with a high sun', () => {
    expect(sunwardDay(-7)).toBe(0);
    expect(sunwardDay(5)).toBe(1);
    expect(sunwardDay(60)).toBeCloseTo(0.4, 9);
    expect(at(0, -8).warm).toBe(0);
  });
  it('the colour: warm and bright toward the sun, cooler away, the fog itself at the side', () => {
    const fog = '#808080', warm = warmHaze(SUNWARD, '#ffd166'), cool = SUNWARD.sunCoolColor;
    const lum = (h: string) => { const n = parseInt(h.slice(1), 16); return 0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255); };
    const toward = sunwardColor(fog, warm, cool, at(0)), away = sunwardColor(fog, warm, cool, at(180)), side = sunwardColor(fog, warm, cool, at(90));
    expect(lum(toward)).toBeGreaterThan(lum(fog));
    expect(parseInt(toward.slice(1, 3), 16)).toBeGreaterThan(parseInt(toward.slice(5, 7), 16));   // red over blue: warm
    expect(parseInt(away.slice(5, 7), 16)).toBeGreaterThan(parseInt(away.slice(1, 3), 16));       // blue over red: cool
    expect(side).toBe(fog);
  });
  it('the sky is read along the horizon in the camera bearing', () => {
    expect(skyViewCos(240, 240, 0)).toBeCloseTo(1, 12);
    expect(skyViewCos(60, 240, 0)).toBeCloseTo(-1, 12);
    expect(skyViewCos(150, 240, 0)).toBeCloseTo(0, 12);
    expect(skyViewCos(240, 240, 60)).toBeCloseTo(0.5, 12);
  });
  it('the Three layers drop the lobe from the quality cap up; the sky never needs to', () => {
    expect(sunwardUniforms(look, { azimuth: 240, altitude: 3 }, '#ffd166', SUNWARD_MAX_LEVEL - 1).look[0]).toBe(1);
    expect(sunwardUniforms(look, { azimuth: 240, altitude: 3 }, '#ffd166', SUNWARD_MAX_LEVEL).look[0]).toBe(0);
    const d = sunwardUniforms(look, { azimuth: 90, altitude: 0 }, '#ffd166', 0).dir;
    expect(d[0]).toBeCloseTo(1, 12); expect(d[1]).toBeCloseTo(0, 12); expect(d[2]).toBeCloseTo(0, 12);
  });
});
