// The generic fireflies over green areas (fx.fireflies.over "green"), illustrative.
import { describe, expect, it } from 'vitest';
import { FIREFLIES, fireflyHover, greenPoints, inRing, ringArea } from './fireflies';
import { fxDefaults } from './fx';

const square = (x: number, y: number, s: number): [number, number][] => [[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]];

describe('the green fireflies', () => {
  it('stay the sensors\' ones by default, off', () => {
    expect(fxDefaults().fireflies.enabled).toBe(false);
    expect(FIREFLIES.over).toBe('sensors');
  });
  it('measure the polygons and test the inside', () => {
    expect(ringArea(square(0, 0, 100))).toBeCloseTo(1e4, 6);
    expect(inRing(50, 50, square(0, 0, 100))).toBe(true);
    expect(inRing(150, 50, square(0, 0, 100))).toBe(false);
  });
  it('are a few per hectare, inside the polygon and out of its holes, at most max, the same every time', () => {
    const park = [square(0, 0, 200), square(80, 80, 40)];   // 4 ha less a 0.16 ha hole
    const a = greenPoints([park], 30, 1000);
    expect(a.length).toBe(Math.round(((40000 - 1600) / 1e4) * 30));
    for (const p of a) { expect(inRing(p.x, p.y, park[0])).toBe(true); expect(inRing(p.x, p.y, park[1])).toBe(false); }
    expect(greenPoints([park], 30, 1000)).toEqual(a);
    expect(greenPoints([park, [square(500, 0, 300)]], 30, 50).length).toBeLessThanOrEqual(50);
  });
  it('hover slowly near the ground and pulse', () => {
    const look = { height: 2.5, drift: 2 };
    for (let t = 0; t < 60; t += 0.7) {
      const f = fireflyHover(7, t, look);
      expect(Math.hypot(f.x, f.y)).toBeLessThanOrEqual(2 * 1.35 * Math.SQRT2 + 1e-9);
      expect(f.z).toBeGreaterThanOrEqual(0.4 - 0.25 - 1e-9); expect(f.z).toBeLessThanOrEqual(0.4 + 2.5 + 0.25 + 1e-9);
      expect(f.glow).toBeGreaterThanOrEqual(0.2 - 1e-9); expect(f.glow).toBeLessThanOrEqual(1 + 1e-9);
    }
    // slow: under ~1.5 m/s
    const a = fireflyHover(7, 10, look), b = fireflyHover(7, 10.1, look);
    expect(Math.hypot(b.x - a.x, b.y - a.y) / 0.1).toBeLessThan(1.5);
    expect(fireflyHover(7, 3, look)).toEqual(fireflyHover(7, 3, look));
  });
});
