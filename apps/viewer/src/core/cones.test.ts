import { describe, expect, it } from 'vitest';
import { cellRand, scatter, shadowOf, treeAllowed } from './cones';

// A wood of ~400 x 400 m at 46.77 N with a ~100 x 100 m clearing in the middle.
const kx = 111320 * Math.cos((46.77 * Math.PI) / 180), ky = 110540;
const sq = (cx: number, cy: number, half: number) => [[cx - half / kx, cy - half / ky], [cx + half / kx, cy - half / ky], [cx + half / kx, cy + half / ky], [cx - half / kx, cy + half / ky], [cx - half / kx, cy - half / ky]];
const wood = [sq(23.59, 46.77, 200), sq(23.59, 46.77, 50)];

describe('conifers in miniature', () => {
  it('puts about one tree per cell inside the wood and none in its clearing', () => {
    const trees = scatter([wood], 24, 46.77);
    const area = 400 * 400 - 100 * 100;
    expect(trees.length).toBeGreaterThan((area / (24 * 24)) * 0.85);
    expect(trees.length).toBeLessThan((area / (24 * 24)) * 1.15);
    for (const t of trees) expect(Math.abs((t.lng - 23.59) * kx) > 50 || Math.abs((t.lat - 46.77) * ky) > 50).toBe(true);
    for (const t of trees) { expect(t.scale).toBeGreaterThanOrEqual(0.7); expect(t.scale).toBeLessThan(1.3); }
  });

  it('keeps every tree in place whatever piece of the wood a tile brings', () => {
    const whole = scatter([[sq(23.59, 46.77, 200)]], 24, 46.77);
    const west = scatter([[sq(23.59 - 100 / kx, 46.77, 100)]], 24, 46.77);
    const key = (t: { lng: number; lat: number }) => `${t.lng.toFixed(7)},${t.lat.toFixed(7)}`;
    const all = new Set(whole.map(key));
    expect(west.length).toBeGreaterThan(40);
    for (const t of west) expect(all.has(key(t))).toBe(true);
  });

  it('drops trees the caller does not keep, and the same cell twice', () => {
    expect(scatter([[sq(23.59, 46.77, 200)]], 24, 46.77, (lng) => lng < 23.59).length).toBeLessThan(scatter([[sq(23.59, 46.77, 200)]], 24, 46.77).length * 0.6);
    const twice = scatter([[sq(23.59, 46.77, 200)], [sq(23.59, 46.77, 200)]], 24, 46.77);
    expect(twice.length).toBe(scatter([[sq(23.59, 46.77, 200)]], 24, 46.77).length);
  });

  it('a cell\'s seed is stable and spread over [0, 1)', () => {
    expect(cellRand(5, 7, 1)).toBe(cellRand(5, 7, 1));
    const xs = Array.from({ length: 1000 }, (_, i) => cellRand(i, 3));
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...xs)).toBeLessThan(1);
    expect(xs.reduce((a, b) => a + b, 0) / xs.length).toBeGreaterThan(0.45);
  });

  it('lays the shadow away from the Sun, fixed in length, fading at dusk and gone at night', () => {
    const morning = shadowOf(90, 20, 6);
    expect(morning.dx).toBeCloseTo(-6);
    expect(morning.dy).toBeCloseTo(0);
    expect(morning.strength).toBe(1);
    expect(shadowOf(180, 40, 6).dy).toBeCloseTo(6);
    expect(shadowOf(250, 3, 6).strength).toBeCloseTo(0.5);
    expect(shadowOf(300, -4, 6).strength).toBe(0);
  });
});

describe('forests on the real terrain (points 200-201)', () => {
  it('keeps trees off the cliffs and above the tree line, and anywhere without limits', () => {
    const look = { maxAltitude: 1700, maxSlope: 40 };
    expect(treeAllowed(900, 905, 902, 10, look)).toBe(true);
    expect(treeAllowed(1800, 1800, 1800, 10, look)).toBe(false);
    expect(treeAllowed(600, 612, 600, 10, look)).toBe(false);
    expect(treeAllowed(1800, 1830, 1800, 10, { maxAltitude: 0, maxSlope: 0 })).toBe(true);
  });
});
