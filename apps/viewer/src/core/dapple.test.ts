// The trees' crowns in the Sun's shadows, with sun flecks; off by default.
import { describe, expect, it } from 'vitest';
import { crownShadow, sunFlecks, SUN_SHADOWS } from './sun-shadows';
import { treeCasters } from '../map/realism';

describe('the trees in the Sun\'s shadows (fx.sunShadows trees / dapple)', () => {
  it('is off by default', () => { expect(SUN_SHADOWS.trees).toBe(false); expect(SUN_SHADOWS.dapple).toBe(0); });
  it('flecks: none without dapple or Sun; up to 14, inside the crown shadow, the same every time', () => {
    const c = { height: 12, radius: 4 }, step = { dx: 0, dy: 1 };
    expect(sunFlecks(0, 0, c, step, 400, 0)).toEqual([]);
    expect(sunFlecks(0, 0, c, null, 400, 0.5)).toEqual([]);
    const f = sunFlecks(0, 0, c, step, 400, 0.5);
    expect(f).toHaveLength(7);
    expect(sunFlecks(0, 0, c, step, 400, 1)).toHaveLength(14);
    expect(sunFlecks(0, 0, c, step, 400, 0.5)).toEqual(f);
    const crown = crownShadow(0, 0, c, step, 400);
    const ys = crown.map(([, y]) => y), xs = crown.map(([x]) => x);
    for (const fl of f) for (const [x, y] of fl) { expect(y).toBeGreaterThan(Math.min(...ys) - 0.5); expect(y).toBeLessThan(Math.max(...ys) + 0.5); expect(Math.abs(x)).toBeLessThan(Math.max(...xs) + 0.5); }
  });
  it('reads the round casters of the custom layers only, in the layers\' order', () => {
    const layers: Record<string, unknown> = { a: { type: 'fill' }, t: { type: 'custom', implementation: { roundCasters: () => [{ lng: 23.6, lat: 46.77, height: 10, radius: 3 }] } }, u: { type: 'custom', implementation: {} } };
    const m = { getLayersOrder: () => ['a', 't', 'u'], getLayer: (id: string) => layers[id] };
    expect(treeCasters(m as never)).toEqual([{ lng: 23.6, lat: 46.77, height: 10, radius: 3 }]);
  });
});
