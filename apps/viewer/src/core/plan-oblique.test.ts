import { describe, expect, it } from 'vitest';
import { obliqueDrawOrder, obliqueLine, obliquePoint, PLAN_OBLIQUE } from './plan-oblique';

describe('plan oblique relief', () => {
  it('moves a point north by height * lift metres, east-west untouched', () => {
    const p = obliquePoint([23.6, 46.77], 100, { lift: 1, exaggeration: 1 });
    expect(p[0]).toBe(23.6);
    expect((p[1] - 46.77) * 110574).toBeCloseTo(100, 3);
  });
  it('lifts by the exaggeration too and leaves sea level and no-data in place', () => {
    expect((obliquePoint([0, 0], 100, { lift: 0.5, exaggeration: 2 })[1]) * 110574).toBeCloseTo(100, 3);
    expect(obliquePoint([1, 2], 0)).toEqual([1, 2]);
    expect(obliquePoint([1, 2], NaN)).toEqual([1, 2]);
  });
  it('lifts each vertex of a line by its own height', () => {
    const l = obliqueLine([[0, 0], [0, 1]], (_x, y) => (y === 0 ? 0 : 500), PLAN_OBLIQUE);
    expect(l[0]).toEqual([0, 0]);
    expect(l[1][1]).toBeGreaterThan(1);
  });
  it('draws the northernmost line first', () => {
    expect(obliqueDrawOrder([[[0, 1]], [[0, 5]], [[0, 3]]])).toEqual([1, 2, 0]);
  });
});

import { obliqueProfiles, planObliqueOf } from './plan-oblique';
describe('plan oblique profiles', () => {
  const look = { lift: 1, exaggeration: 1, lines: 5, samples: 10 };
  it('draws the northernmost profile first, closed, with its ridge lifted north of the ground line', () => {
    const p = obliqueProfiles([0, 0, 1, 1], () => 1000, look);
    expect(p.length).toBe(5);
    expect(p[0][0][1]).toBeGreaterThan(0.99); // the first profile is the northern one (lat 1, lifted)
    expect(p[4][0][1]).toBeLessThan(0.1);
    for (const r of p) expect(r[0]).toEqual(r[r.length - 1]);
    expect(p[0][0][1]).toBeGreaterThan(p[0][r0(p)][1]); // ridge above ground line
  });
  it('flat or no-data ground leaves the ridge on the ground line', () => {
    const p = obliqueProfiles([0, 0, 1, 1], () => NaN, look);
    expect(p[2][0][1]).toBe(p[2][p[2].length - 2][1]);
  });
  it('is off by default and keeps lines and samples in range', () => {
    expect(planObliqueOf(undefined).enabled).toBe(false);
    expect(planObliqueOf({ planOblique: { lines: 9999, samples: 1 } })).toMatchObject({ lines: 200, samples: 10 });
  });
});
const r0 = (p: [number, number][][]) => p[0].length - 2;

describe('the plan oblique preset', () => {
  it('civic/relief-oblic switches it on', async () => {
    const { themeAsShown } = await import('./config');
    expect(planObliqueOf(themeAsShown('civic', 'relief-oblic').fx).enabled).toBe(true);
    expect(planObliqueOf(themeAsShown('civic').fx).enabled).toBe(false);
  });
});
