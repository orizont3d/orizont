// A step's picture fades in at its start, holds, and fades out over the next step's first moments.
import { describe, expect, it } from 'vitest';
import { IMAGE_FADE, coverBox, imageAlpha } from './image-step';

describe('the picture of a step', () => {
  it('fades in over IMAGE_FADE, holds to the end, fades out over the next step', () => {
    expect(imageAlpha(0, 5, null)).toBe(0);
    expect(imageAlpha(IMAGE_FADE / 2, 5, null)).toBeCloseTo(0.5, 9);
    expect(imageAlpha(3, 5, null)).toBe(1);
    expect(imageAlpha(0, 5, 0)).toBe(1);
    expect(imageAlpha(0, 5, IMAGE_FADE / 2)).toBeCloseTo(0.5, 9);
    expect(imageAlpha(0, 5, IMAGE_FADE + 1)).toBe(0);
  });
  it('reduced motion: in at once, out at once', () => {
    expect(imageAlpha(0.01, 5, null, false)).toBe(1);
    expect(imageAlpha(0, 5, 0.1, false)).toBe(0);
  });
  it('covers the frame, centred, the overflow cut', () => {
    const b = coverBox(2000, 1000, 1920, 1080);
    expect(b.h).toBeCloseTo(1080, 6); expect(b.w).toBeCloseTo(2160, 6); expect(b.x).toBeCloseTo(-120, 6); expect(b.y).toBe(0);
  });
});
