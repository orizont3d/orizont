import { describe, expect, it } from 'vitest';
import { signOnWall } from './shop-sign';

describe('the shop sign on its wall', () => {
  const square: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]];
  it('hangs on the nearest wall, facing out', () => {
    const s = signOnWall(square, [4, 1])!;
    expect([s.x, s.y]).toEqual([4, 0]);
    expect([s.nx, s.ny]).toEqual([0, -1]);
    expect(s.wall).toBe(10);
  });
  it('faces out whichever way the ring turns', () => {
    const cw = [...square].reverse();
    const s = signOnWall(cw, [9.5, 5])!;
    expect([s.x, s.y]).toEqual([10, 5]);
    expect(s.nx).toBe(1);
  });
  it('a shop point just outside the building still takes the nearest wall', () => {
    const s = signOnWall(square, [5, 11])!;
    expect([s.x, s.y, s.ny]).toEqual([5, 10, 1]);
  });
  it('null for a degenerate ring', () => {
    expect(signOnWall([[0, 0], [1, 1]], [0, 0])).toBeNull();
  });
});
