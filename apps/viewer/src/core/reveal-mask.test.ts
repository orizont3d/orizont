// The reveal's mask, now drawn in a worker: the arrays from a drawing are the same as computed by hand, the
// viewpoint at the box's centre, the box takes the radius.
import { describe, expect, it } from 'vitest';
import { maskArrays, maskBox, pxOf } from './reveal-mask';

describe('the reveal\'s mask (pure, the worker\'s part)', () => {
  const lng = 23.5821, lat = 46.7736, side = 64, box = maskBox(lng, lat, 11);
  it('the viewpoint in the box\'s middle, the radius inside it', () => {
    const [x, y] = pxOf({ box, side }, lng, lat);
    expect(x).toBeCloseTo(side / 2, 1); expect(y).toBeCloseTo(side / 2, 1);
    const [, north] = pxOf({ box, side }, lng, lat + 11 / 110.574);
    expect(north).toBeGreaterThan(0);
  });
  it('the drawing\'s alpha becomes the mask; distances grow from the middle; bearings by the compass', () => {
    const rgba = new Uint8Array(side * side * 4);
    for (let o = 0; o < side * side; o += 3) rgba[o * 4 + 3] = 255;
    const m = maskArrays({ lng, lat, side, box }, rgba);
    for (let o = 0; o < side * side; o++) expect(m.inside[o]).toBe(o % 3 === 0 ? 1 : 0);
    const mid = (side / 2) * side + side / 2;
    expect(m.km[mid]).toBeLessThan(0.5);
    expect(m.km[0]).toBeGreaterThan(11);
    expect(m.deg[(side / 2) * side + side - 1]).toBeCloseTo(90, -1);
    expect(m.deg[side / 2]).toBeLessThan(10);
  });
});
