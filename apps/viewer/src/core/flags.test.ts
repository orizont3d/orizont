import { describe, expect, it } from 'vitest';
import { downwind, flutter } from './flags';

describe('flags in the real wind', () => {
  it('hang still without wind or without data, stand out and ripple faster as it blows', () => {
    expect(flutter(null)).toEqual({ stand: 0, ripple: 0, speed: 0 });
    expect(flutter(0)).toEqual({ stand: 0, ripple: 0, speed: 0 });
    const light = flutter(8), strong = flutter(40);
    expect(light.stand).toBeLessThan(1);
    expect(strong.stand).toBe(1);
    expect(strong.speed).toBeGreaterThan(light.speed);
  });
  it('blow downwind: a wind from the west points the cloth east, from the north points it south', () => {
    expect(downwind(270)).toBeCloseTo(0, 6);
    expect(downwind(0)).toBeCloseTo(-Math.PI / 2, 6);
  });
});
