import { describe, expect, it } from 'vitest';
import { puffAt } from './chimneys';

describe('the smoke puffs', () => {
  it('rise straight up in still air and drift downwind with the wind', () => {
    expect(puffAt(0.5, null, 9).drift).toBe(0);
    expect(puffAt(0.5, 36, 9).drift).toBeCloseTo(10 * 9 * 0.5 * 0.8, 6);
    expect(puffAt(0.5, 36, 9).rise).toBeLessThan(puffAt(0.5, 0, 9).rise);
  });
  it('fade in, swell and fade out over a life', () => {
    expect(puffAt(0, 10, 9).alpha).toBe(0);
    expect(puffAt(1, 10, 9).alpha).toBe(0);
    expect(puffAt(0.3, 10, 9).alpha).toBeGreaterThan(0.3);
    expect(puffAt(0.9, 10, 9).size).toBeGreaterThan(puffAt(0.1, 10, 9).size);
  });
});
