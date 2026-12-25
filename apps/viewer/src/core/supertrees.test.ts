// The Supertrees' layout and lights, pure.
import { describe, expect, it } from 'vitest';
import { lightAt, SUPERTREES, supertreesLook, supertreesOf } from './supertrees';

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe('The Supertrees', () => {
  it('off by default, on the hero car park', () => {
    expect(SUPERTREES.enabled).toBe(false);
    expect(supertreesLook({ supertrees: { enabled: true } }).count).toBe(SUPERTREES.count);
  });
  it('3 to 5 of them, the same every time, within the spread, apart from each other', () => {
    expect(supertreesOf({ ...SUPERTREES, count: 9 }).length).toBe(5);
    expect(supertreesOf({ ...SUPERTREES, count: 1 }).length).toBe(3);
    const a = supertreesOf(SUPERTREES);
    expect(a).toEqual(supertreesOf(SUPERTREES));
    for (const t of a) expect(Math.hypot(t.x, t.y)).toBeLessThanOrEqual(SUPERTREES.spread);
    for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) expect(dist(a[i], a[j])).toBeGreaterThan(12);
  });
  it('heights spread over the range, lowest and tallest both there', () => {
    for (const n of [3, 4, 5]) {
      const h = supertreesOf({ ...SUPERTREES, count: n }).map((t) => t.h);
      expect(Math.min(...h)).toBe(SUPERTREES.height[0]);
      expect(Math.max(...h)).toBe(SUPERTREES.height[1]);
      expect(new Set(h).size).toBe(n);
    }
  });
  it('explicit places win over the spiral', () => {
    const t = supertreesOf({ ...SUPERTREES, at: [[23.5405, 46.7590]] });
    expect(t[0].lng).toBe(23.5405);
    expect(t[0].y).toBeGreaterThan(0);
  });
  it('the lights: a function of the clock, steady under reduced motion', () => {
    expect(lightAt(1, 2, 3.3, 0.6)).toBe(lightAt(1, 2, 3.3, 0.6));
    expect(lightAt(1, 2, 3.3, 0.6, true)).toBe(lightAt(4, 9, 77, 0.6, true));
    for (let t = 0; t < 10; t += 0.37) { const v = lightAt(2, 5, t, 0.6); expect(v).toBeGreaterThanOrEqual(0.4 - 1e-9); expect(v).toBeLessThanOrEqual(1); }
  });
});
