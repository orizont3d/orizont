import { describe, expect, it } from 'vitest';
import { bankProfile, buildBanks, buildGardens, gardenRuns, KIND, RAIN_GARDENS, rainGardensLook, RIVER_BANKS, riverBanksLook, ringArea } from './renewal';

const square: [number, number][] = [[0, 0], [40, 0], [40, 40], [0, 40]]; // CCW, 40 m water square

describe('river banks (W9)', () => {
  it('reads the look from the step fx, off by default', () => {
    expect(riverBanksLook(undefined).enabled).toBe(false);
    expect(riverBanksLook({ riverBanks: { enabled: true, steps: 2 } })).toMatchObject({ enabled: true, steps: 2, tread: RIVER_BANKS.tread });
  });
  it('steps down to the water: profile starts at the edge, ends on the ground', () => {
    const p = bankProfile({ steps: 3, tread: 2, rise: 0.3, slope: 3 });
    expect(p[0]).toEqual([0, 0]);
    expect(p[p.length - 1]).toEqual([9, 0]);
    const hs = p.slice(1, -1).map((q) => q[1]);
    expect(hs).toEqual([...hs].sort((a, b) => a - b));
  });
  it('draws on the land side of the real water edge, never over the water', () => {
    expect(ringArea(square)).toBeGreaterThan(0);
    const b = buildBanks([{ coords: square, hole: false, seed: 0.3 }], { ...RIVER_BANKS, reeds: 0 });
    expect(b.count).toBeGreaterThan(0);
    for (let i = 0; i < b.count; i++) {
      const x = b.positions[i * 3], y = b.positions[i * 3 + 1];
      const inside = x > 0.01 && x < 39.99 && y > 0.01 && y < 39.99;
      expect(inside).toBe(false);
    }
    // Same for the ring given clockwise.
    const cw = buildBanks([{ coords: [...square].reverse(), hole: false, seed: 0.3 }], { ...RIVER_BANKS, reeds: 0 });
    for (let i = 0; i < cw.count; i++) { const x = cw.positions[i * 3], y = cw.positions[i * 3 + 1]; expect(x > 0.01 && x < 39.99 && y > 0.01 && y < 39.99).toBe(false); }
  });
  it('an island (hole) gets its banks inside its ring', () => {
    const b = buildBanks([{ coords: square, hole: true, seed: 0.1 }], { ...RIVER_BANKS, reeds: 0 });
    for (let i = 0; i < b.count; i++) { const x = b.positions[i * 3], y = b.positions[i * 3 + 1]; expect(x > -0.01 && x < 40.01 && y > -0.01 && y < 40.01).toBe(true); }
  });
  it('skips segments not kept (tile seams, out of range) and is deterministic', () => {
    const all = buildBanks([{ coords: square, hole: false, seed: 0.5 }], RIVER_BANKS);
    const one = buildBanks([{ coords: square, hole: false, seed: 0.5, keep: [true, false, false, false] }], RIVER_BANKS);
    expect(one.count).toBeLessThan(all.count);
    expect(Array.from(buildBanks([{ coords: square, hole: false, seed: 0.5 }], RIVER_BANKS).positions)).toEqual(Array.from(all.positions));
    const kinds = new Set(Array.from(all.mat).filter((_, i) => i % 4 === 0));
    expect(kinds.has(KIND.grass) && kinds.has(KIND.stone)).toBe(true);
  });
});

describe('rain gardens (W9)', () => {
  it('reads the look, off by default', () => {
    expect(rainGardensLook(undefined).enabled).toBe(false);
    expect(rainGardensLook({ rainGardens: { enabled: true } }).enabled).toBe(true);
  });
  it('plants part of the kerb, not all of it, inside the slots', () => {
    const runs = gardenRuns(400, 0.42, RAIN_GARDENS);
    const planted = runs.reduce((s, [a, b]) => s + b - a, 0);
    expect(runs.length).toBeGreaterThan(5);
    expect(planted).toBeLessThan(400 * 0.75);
    for (const [a, b] of runs) { expect(b).toBeGreaterThan(a); expect(Math.floor(a / RAIN_GARDENS.period)).toBe(Math.floor((b - 0.01) / RAIN_GARDENS.period)); }
  });
  it('lies inside the carriageway, against the kerb (W6 layout), on main streets only', () => {
    const line = { coords: [[0, 0], [200, 0]] as [number, number][], width: 12, seed: 0.2 };
    const g = buildGardens([line], RAIN_GARDENS);
    expect(g.count).toBeGreaterThan(0);
    for (let i = 0; i < g.count; i++) {
      const y = Math.abs(g.positions[i * 3 + 1]);
      expect(y).toBeLessThanOrEqual(6);
      expect(y).toBeGreaterThanOrEqual(6 - RAIN_GARDENS.width - 1e-6);
    }
    expect(buildGardens([{ ...line, width: 5.5 }], RAIN_GARDENS).count).toBe(0);
  });
});
