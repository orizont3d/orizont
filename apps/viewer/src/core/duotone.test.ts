import { describe, expect, it } from 'vitest';
import { DUOTONE, duotoneColors, duotonePixel, duotoneTables } from './duotone';

describe('duotone', () => {
  it('is off by default, named looks and a custom pair', () => {
    expect(duotoneColors(DUOTONE)).toBeNull();
    const c = duotoneColors({ ...DUOTONE, preset: 'seafoam' })!;
    expect(c[0][0]).toBeCloseTo(0x6d / 255, 6);
    expect(duotoneColors({ ...DUOTONE, preset: 'custom', dark: '#000000', light: '#ffffff' })).toEqual([[0, 0, 0], [1, 1, 1]]);
  });
  it('maps black to the dark colour, white to the light, and keeps the map at strength 0', () => {
    const c = duotoneColors({ ...DUOTONE, preset: 'pink-sunset' })!;
    expect(duotonePixel(0, 0, 0, c)).toEqual(c[0]);
    duotonePixel(1, 1, 1, c).forEach((v, k) => expect(v).toBeCloseTo(c[1][k], 6));
    expect(duotonePixel(0.2, 0.5, 0.9, c, 0)).toEqual([0.2, 0.5, 0.9]);
    expect(duotoneTables(c)[0].split(' ')).toHaveLength(2);
  });
});
