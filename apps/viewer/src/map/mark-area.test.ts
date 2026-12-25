// The ring of the area marker is a closed circle of the asked radius.
import { describe, expect, it } from 'vitest';
import { ringAround } from './mark-area';

describe('the area marker ring', () => {
  it('closed, every point at the radius', () => {
    const at: [number, number] = [23.61376, 46.78212], r = ringAround(at, 300);
    expect(r[0]).toEqual(r[r.length - 1]);
    const kx = 111320 * Math.cos((at[1] * Math.PI) / 180), ky = 110574;
    for (const [x, y] of r) expect(Math.hypot((x - at[0]) * kx, (y - at[1]) * ky)).toBeCloseTo(300, 0);
  });
});
