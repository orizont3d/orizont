import { describe, expect, it } from 'vitest';
import { PAINT, paintRadiusPx } from './paint-look';
import { fxOf } from './fx';

describe('the painterly look', () => {
  it('is off by default', () => { expect(fxOf(undefined).paint.enabled).toBe(false); });
  it('turns the brush into device pixels, kept between 1 and 10', () => {
    expect(paintRadiusPx(PAINT, 1)).toBe(5);
    expect(paintRadiusPx(PAINT, 2)).toBe(10);
    expect(paintRadiusPx({ ...PAINT, radius: 8 }, 3)).toBe(10);
    expect(paintRadiusPx({ ...PAINT, radius: 0.1 }, 1)).toBe(1);
  });
});
