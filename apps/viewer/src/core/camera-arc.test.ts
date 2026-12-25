import { describe, expect, it } from 'vitest';
import { alongPath, vanWijk } from './camera-arc';

type Cam = [number, number, number, number, number];
const globe: Cam = [12, 32, 1.6, 0, 0], cluj: Cam = [23.59, 46.77, 13, 0, 55];

describe('the camera arc and the path (E1, E4)', () => {
  it('van Wijk starts and ends on the views, and flies higher than both on a long move', () => {
    const a = vanWijk(cluj, [23.65, 46.8, 13, 0, 55], 0), b = vanWijk(cluj, [23.65, 46.8, 13, 0, 55], 1);
    expect(a[0]).toBeCloseTo(23.59, 6); expect(b[0]).toBeCloseTo(23.65, 6); expect(b[2]).toBeCloseTo(13, 6);
    const mid = vanWijk(cluj, [23.65, 46.8, 13, 0, 55], 0.5);
    expect(mid[2]).toBeLessThan(13); // out, then back in
  });

  it('a pure descent from the globe stays on the line, the zoom monotonic', () => {
    let last = -Infinity;
    for (let k = 0; k <= 1.0001; k += 0.1) { const z = vanWijk(globe, [12, 32, 13, 0, 0], Math.min(1, k))[2]; expect(z).toBeGreaterThanOrEqual(last - 1e-9); last = z; }
    expect(last).toBeCloseTo(13, 6);
  });

  it('the path passes through every view, the bearing the short way round', () => {
    const views: Cam[] = [[23.5, 46.7, 11, 350, 30], [23.55, 46.75, 13, 10, 50], [23.59, 46.77, 16, 20, 60]];
    expect(alongPath(views, 0)[2]).toBeCloseTo(11, 6);
    expect(alongPath(views, 0.5)[0]).toBeCloseTo(23.55, 6);
    expect(alongPath(views, 0.999999)[2]).toBeCloseTo(16, 3);
    const q = alongPath(views, 0.25)[3];
    expect(q > 340 || q < 20).toBe(true); // from 350 to 10 through north, not through 180
  });
});
