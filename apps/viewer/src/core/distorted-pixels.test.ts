// The pixel-block passage is a pure function of the clip's second.
import { describe, expect, it } from 'vitest';
import { DP_DECAY, DP_GRID, offsetsAt } from './distorted-pixels';

const look = { from: 6.0, to: 6.6, push: 1, seed: 25 };
describe('The pixel-block passage', () => {
  it('draws nothing outside its window and under reduced motion', () => {
    expect(offsetsAt(look, 5.9)).toBeNull();
    expect(offsetsAt(look, 6.7)).toBeNull();
    expect(offsetsAt(look, null)).toBeNull();
    expect(offsetsAt({ ...look, push: 0 }, 6.3)).toBeNull();
  });
  it('is the same at the same second (Play and the export), a 34 x 34 grid of x, y', () => {
    const a = offsetsAt(look, 6.2)!, b = offsetsAt(look, 6.2)!;
    expect(a.length).toBe(DP_GRID * DP_GRID * 2);
    expect(Array.from(a)).toEqual(Array.from(b));
  });
  it('pushes the top rows first (the horizon line comes down) and lands at 0 at the window\'s end', () => {
    const early = offsetsAt(look, 6.05)!;
    const top = Math.abs(early[1]) + Math.abs(early[3]), bottom = Math.abs(early[2 * (DP_GRID * (DP_GRID - 1)) + 1]);
    expect(top).toBeGreaterThan(0);
    expect(bottom).toBe(0);
    const end = offsetsAt(look, 6.6)!;
    expect(Math.max(...Array.from(end).map(Math.abs))).toBe(0);
  });
  it('relaxes as his loop does: 0.9 a frame at 30 fps', () => {
    expect(Math.exp(-DP_DECAY / 30)).toBeCloseTo(0.9, 10);
  });
});
