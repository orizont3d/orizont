import { describe, expect, it } from 'vitest';
import { inPolygon, profileStats, sampleLine, unitsAlong } from './profile-line';
import { profileCsv, profileRows } from './profile-line';

describe('the profile along a line', () => {
  it('evenly spaced samples from a to b', () => {
    const s = sampleLine([23.5, 46.7], [23.6, 46.8], 4);
    expect(s).toHaveLength(5);
    expect(s[2][0]).toBeCloseTo(23.55, 9);
    expect(s[4]).toEqual([23.6, 46.8]);
  });
  it('length, lowest, highest, climb and descent; gaps skipped', () => {
    const pts = sampleLine([23.5, 46.7], [23.5, 46.71], 4);
    const st = profileStats(pts, [300, 340, null, 320, 360]);
    expect(st.length).toBeCloseTo(1112, -1);
    expect(st).toMatchObject({ min: 300, max: 360, climb: 80, descent: 20, known: 4 });
    expect(profileStats(pts, [null, null, null, null, null]).min).toBeNull();
  });
});

describe('the units along a line', () => {
  const square = (x0: number, x1: number) => [[[x0, 0], [x1, 0], [x1, 1], [x0, 1], [x0, 0]]];
  it('each sample finds the unit it falls in, or none; a hole is outside', () => {
    const units = [{ polys: [square(0, 1)], props: { period: 'miocene' } }, { polys: [square(1, 2)], props: { period: 'eocene' } }];
    expect(unitsAlong([[0.5, 0.5], [1.5, 0.5], [3, 0.5]], units).map((u) => u?.period ?? null)).toEqual(['miocene', 'eocene', null]);
    const holed = [[[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]], [[1, 1], [3, 1], [3, 3], [1, 3], [1, 1]]];
    expect(inPolygon([2, 2], holed)).toBe(false);
    expect(inPolygon([0.5, 2], holed)).toBe(true);
  });
  it('rows every 100 m with the end, and a CSV of them', () => {
    const line = sampleLine([23.58, 46.77], [23.58, 46.775], 50);
    const rows = profileRows(line, line.map((_, i) => 340 + i), null, 100);
    expect(rows[0].km).toBe(0);
    expect(rows[rows.length - 1].km).toBeCloseTo(0.556, 2);
    expect(rows.length).toBe(7);
    expect(profileCsv(rows.slice(0, 2)).split('\n')[0]).toBe('km,height_m,unit');
    expect(profileCsv([{ km: 0.1, m: null, unit: 'Eocen "a"' }])).toContain('0.100,,"Eocen ""a"""');
  });
});

