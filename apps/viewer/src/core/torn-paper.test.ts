import { describe, expect, it } from 'vitest';
import { TEAR, tearOpen, tearOutline } from './torn-paper';

describe('torn paper', () => {
  it('opens after its delay, quickly then slowly, and stays open', () => {
    expect(tearOpen(TEAR, 0)).toBe(0);
    expect(tearOpen(TEAR, TEAR.delay + TEAR.open / 2)).toBeGreaterThan(0.8);
    expect(tearOpen(TEAR, 100)).toBe(1);
  });
  it('draws the same ragged outline every run, growing as it opens', () => {
    const a = tearOutline(TEAR, 0.5, 1920, 1080), b = tearOutline(TEAR, 0.5, 1920, 1080);
    expect(a).toEqual(b);
    expect(tearOutline(TEAR, 0, 1920, 1080)).toEqual([]);
    const reach = (o: [number, number][]) => Math.max(...o.map(([x, y]) => Math.hypot(x - 960, y - 594)));
    expect(reach(tearOutline(TEAR, 1, 1920, 1080))).toBeGreaterThan(reach(a));
    const radii = a.map(([x, y]) => Math.hypot(x - 960, y - 594));
    expect(Math.max(...radii) / Math.min(...radii)).toBeGreaterThan(1.3); // ragged, not a circle
  });
});
