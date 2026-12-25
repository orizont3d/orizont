// The engraving shrinks into the corner over the map from its own angle and stays, semi-transparent.
import { describe, expect, it } from 'vitest';
import { IMAGE_FADE, imageFrame, insetBox } from './image-step';

describe('the picture kept in the corner', () => {
  it('top-right, the aspect kept, never taller than 45 % of the frame', () => {
    const b = insetBox(4000, 2305, 1920, 1080, { width: 0.4, margin: 0.025 });
    expect(b.w).toBeCloseTo(768, 6); expect(b.h).toBeCloseTo((768 * 2305) / 4000, 6); expect(b.x + b.w).toBeCloseTo(1920 - 48, 6); expect(b.y).toBeCloseTo(48, 6);
    const tall = insetBox(1000, 2000, 1080, 1920, { width: 0.6 });
    expect(tall.h).toBeCloseTo(1920 * 0.45, 6);
  });
  it('from the full cover at full opacity to the inset at its alpha, eased; fading out in place on the next step', () => {
    const o = { width: 0.4, alpha: 0.62, seconds: 1.2 };
    const a = imageFrame(4000, 2305, 1920, 1080, 5, 0, null, o);
    expect(a.alpha).toBe(1); expect(a.box.w).toBeCloseTo(1920, 6);
    const z = imageFrame(4000, 2305, 1920, 1080, 5, 3, null, o);
    expect(z.alpha).toBeCloseTo(0.62, 9); expect(z.box.w).toBeCloseTo(768, 6);
    const after = imageFrame(4000, 2305, 1920, 1080, 5, 0, IMAGE_FADE / 2, o);
    expect(after.alpha).toBeCloseTo(0.31, 9); expect(after.box.w).toBeCloseTo(768, 6);
    expect(imageFrame(4000, 2305, 1920, 1080, 5, 0, IMAGE_FADE, o).alpha).toBe(0);
  });
  it('side left = the picture as the left half, centred vertically, no taller than the frame', () => {
    const b = insetBox(4000, 2305, 1920, 1080, { side: 'left', width: 0.5, margin: 0 });
    expect(b.x).toBe(0); expect(b.w).toBe(960); expect(b.h).toBeCloseTo(553.2, 0); expect(b.y).toBeCloseTo((1080 - b.h) / 2, 6);
    const tall = insetBox(1000, 3000, 1920, 1080, { side: 'left', width: 0.5, margin: 0 });
    expect(tall.h).toBe(1080); expect(tall.w).toBe(360);
  });
});

// The picture holds until the map is ready, capped.
import { holdUntil } from './image-step';
describe('the picture holds until the map under it is ready', () => {
  it('its own hold when ready early; the ready time when late; never past the cap; growing while not ready', () => {
    expect(holdUntil(2, 1.2, 5)).toBe(2);
    expect(holdUntil(2, 4, 5)).toBe(4);
    expect(holdUntil(2, 9, 9)).toBe(5);
    expect(holdUntil(2, null, 2.6)).toBe(2.6);
    expect(holdUntil(2, null, 7)).toBe(5);
  });
});
