import { describe, expect, it } from 'vitest';
import { canvasDpr, PIXEL_BUDGET } from './pixel-budget';

describe('canvasDpr', () => {
  it('keeps the screen ratio on a common screen', () => {
    expect(canvasDpr(1440, 900, 2)).toBe(2);
    expect(canvasDpr(1920, 1080, 1)).toBe(1);
  });
  it('caps a large screen at 2x to about 6 million pixels', () => {
    const r = canvasDpr(2560, 1440, 2);
    expect(r).toBeLessThan(2);
    expect(2560 * r * 1440 * r).toBeCloseTo(PIXEL_BUDGET, -3);
  });
  it('never goes above 2, and survives a canvas not laid out yet', () => {
    expect(canvasDpr(400, 300, 3)).toBe(2);
    expect(canvasDpr(0, 0, 1.5)).toBe(1.5);
  });
});
