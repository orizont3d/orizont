import { describe, expect, it } from 'vitest';
import { leafColour, leafFill, leafLight, LIGHT_LEAF, lightenLeaf, SPECIES } from './species';

const lum = (c: [number, number, number]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
describe('Story 8\'s leaves a lighter green (fx look `lighten`)', () => {
  it('leaves every other day as it was (lighten 0)', () => {
    const c = leafColour(SPECIES.tei, 0, 0.5, 1);
    expect(lightenLeaf(c, 0)).toEqual(c);
    expect(leafLight(0.4, 0, 1)).toEqual({ ao: 0.4, fill: 0 });
  });
  it('lightens towards the fresh green, brighter and greener', () => {
    const c = leafColour(SPECIES.castan, 0, 0.5, 0.9), l = lightenLeaf(c, 0.45);
    expect(lum(l)).toBeGreaterThan(lum(c) * 1.3);
    expect(l[1]).toBeGreaterThan(l[0]);
    expect(lightenLeaf(c, 1).map((v) => Math.round(v * 255))).toEqual([0x9c, 0xcf, 0x5a]);
    expect(LIGHT_LEAF).toBe('#9ccf5a');
  });
  it('relaxes the crown\'s occlusion and adds a daylight fill, gone at night', () => {
    const d = leafLight(0.4, 0.45, leafFill(20));
    expect(d.ao).toBeCloseTo(0.4 + 0.6 * 0.36, 6);
    expect(d.fill).toBeCloseTo(0.36, 6);
    // at the golden hour (the sun at 2 degrees) the fill is still most of it; at night none
    expect(leafFill(2)).toBeCloseTo(8 / 12, 6);
    expect(leafLight(0.4, 0.45, leafFill(-8)).fill).toBe(0);
  });
});
