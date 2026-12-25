import { describe, expect, it } from 'vitest';
import { gridLines } from './grid-floor';

describe('the previs floor grid', () => {
  it('draws world-fixed lines every spacing metres over the box', () => {
    const box: [number, number, number, number] = [23.58, 46.765, 23.6, 46.775];
    const lines = gridLines(box, 25)!;
    const dLat = 25 / 110574;
    const rows = lines.filter((l) => l[0][1] === l[1][1]);
    expect(rows.length).toBeGreaterThan(40);
    for (const r of rows) expect(Math.abs(r[0][1] / dLat - Math.round(r[0][1] / dLat))).toBeLessThan(1e-6);
  });

  it('thins out on a wide view and gives up on a huge one', () => {
    const wide = gridLines([23.4, 46.6, 23.8, 46.9], 25, 160)!;
    expect(wide.length).toBeLessThanOrEqual(2 * 161);
    expect(gridLines([-10, 30, 40, 60], 25, 160)).toBeNull();
  });
});

describe('the grid as dots (finish F13)', async () => {
  const { gridDots, gridLines } = await import('./grid-floor');
  it('puts a dot on every crossing of the same world-fixed grid', () => {
    const box: [number, number, number, number] = [23.58, 46.76, 23.59, 46.77];
    const lines = gridLines(box, 100)!;
    const xs = lines.filter((l) => l[0][0] === l[1][0]).length, ys = lines.length - xs;
    expect(gridDots(box, 100)).toHaveLength(xs * ys);
    expect(gridDots([0, -80, 180, 80], 10)).toBeNull();
  });
});
