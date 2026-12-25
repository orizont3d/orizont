import { describe, expect, it } from 'vitest';
import { FPS_BAR, fpsOf } from '../core/fps';

describe('the frame rate readout', () => {
  it('frames over the time they took', () => {
    expect(fpsOf(60, 1000)).toBe(60);
    expect(fpsOf(50, 1020)).toBeLessThan(FPS_BAR);
    expect(fpsOf(10, 0)).toBe(0);
  });
});
