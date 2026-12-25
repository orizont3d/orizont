import { describe, expect, it } from 'vitest';
import { wireGrid } from './wireframe-layer';

describe('the terrain wireframe grid', () => {
  it('a square of points every spacing, joined along rows and columns, at the ground height', () => {
    const { pos, idx } = wireGrid(100, 50, (x, y) => x + y);
    expect(pos.length / 3).toBe(25);
    expect(idx.length / 2).toBe(2 * 5 * 4);
    expect(pos.slice(0, 3)).toEqual([-100, -100, -200]);
  });
  it('where the ground has no height, no point and no line through it', () => {
    const { pos, idx } = wireGrid(50, 50, (x, y) => (x === 0 && y === 0 ? null : 0));
    expect(pos.length / 3).toBe(8);
    expect(idx.length / 2).toBe(8);
  });
});
