// Height fog: the slices add up to the column's fog, the floor is the valley floor, lights dim by what is above them.
import { describe, expect, it } from 'vitest';
import { autoBase, fogSlices, fogTransmittance, HEIGHT_FOG } from './height-fog';

describe('fogSlices', () => {
  it('is thickest at the bottom and adds up, through transmittance, to the column', () => {
    const s = fogSlices(HEIGHT_FOG);
    expect(s).toHaveLength(10);
    expect(s[0].height).toBeCloseTo(12.5);
    expect(s[0].alpha).toBeGreaterThan(s[9].alpha);
    const through = s.reduce((t, x) => t * (1 - x.alpha), 1);
    expect(through).toBeCloseTo(fogTransmittance(HEIGHT_FOG, 0), 1);
  });
  it('is even with no falloff and never fully opaque', () => {
    const s = fogSlices({ thickness: 100, density: 0.1, falloff: 0, slices: 4 });
    expect(s[0].alpha).toBeCloseTo(s[3].alpha);
    expect(Math.max(...s.map((x) => x.alpha))).toBeLessThanOrEqual(0.95);
  });
});

describe('autoBase and transmittance', () => {
  it('takes the 10th percentile of the ground, ignoring holes', () => {
    expect(autoBase([340, 330, 335, 600, 700, NaN, 345, 350, 355, 360, 365])).toBe(335); // 10 finite values: the second lowest
    expect(autoBase([])).toBe(0);
  });
  it('a light above the fog shows fully, one on the floor the least', () => {
    expect(fogTransmittance(HEIGHT_FOG, 300)).toBe(1);
    expect(fogTransmittance(HEIGHT_FOG, 0)).toBeLessThan(fogTransmittance(HEIGHT_FOG, 100));
    expect(fogTransmittance(HEIGHT_FOG, 0)).toBeGreaterThan(0.3);
  });
});
