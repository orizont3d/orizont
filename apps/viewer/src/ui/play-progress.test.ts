import { describe, expect, it } from 'vitest';
import { progressAt } from './play-progress';

describe('play progress from the scroll', () => {
  const centres = [100, 300, 500];
  it('is 0 before the first card and the last step after the last one', () => {
    expect(progressAt(50, centres)).toBe(0);
    expect(progressAt(900, centres)).toBe(2);
    expect(progressAt(10, [])).toBe(0);
  });
  it('is fractional between two card centres', () => {
    expect(progressAt(100, centres)).toBe(0);
    expect(progressAt(200, centres)).toBe(0.5);
    expect(progressAt(450, centres)).toBe(1.75);
  });
});
