import { describe, expect, it } from 'vitest';
import { fpsOf } from './tech-overlay';

describe('the technical clip overlay', () => {
  it('measures the real frame rate from frame times, and says nothing before it can', () => {
    expect(fpsOf([0, 16, 33])).toBeNull();
    expect(fpsOf(Array.from({ length: 61 }, (_, i) => i * (1000 / 60)))).toBe(60);
    expect(fpsOf(Array.from({ length: 31 }, (_, i) => i * (1000 / 30)))).toBe(30);
  });
});
