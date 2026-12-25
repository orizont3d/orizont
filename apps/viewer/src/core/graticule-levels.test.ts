import { describe, expect, it } from 'vitest';
import { GRATICULE_LEVELS, graticuleLines, levelOf } from './graticule-levels';

describe('the graticule on the map', () => {
  it('puts each line on its coarsest level: 15 deg, 5 deg, 1 deg, 10\', 5\'', () => {
    expect([900, 300, 60, 10, 5].map((m) => levelOf(m))).toEqual([0, 1, 2, 3, 4]);
    expect(levelOf(1800)).toBe(0); expect(levelOf(600)).toBe(1); expect(levelOf(120)).toBe(2); expect(levelOf(50)).toBe(3); expect(levelOf(55)).toBe(4);
  });
  it('the 15 deg level is the morph\'s own and always there; the finer ones fade in later, in order', () => {
    expect(GRATICULE_LEVELS[0].minutes).toBe(15 * 60);
    expect(GRATICULE_LEVELS[0].fade).toBeNull();
    const starts = GRATICULE_LEVELS.slice(1).map((l) => l.fade![0]);
    expect([...starts].sort((a, b) => a - b)).toEqual(starts);
  });
  it('draws no line twice and keeps the fine levels to the city\'s box', () => {
    const box: [number, number, number, number] = [21.59, 45.27, 25.59, 48.27];
    const { features } = graticuleLines(box);
    const key = (f: (typeof features)[number]) => { const c = f.geometry.coordinates; return c[0][0] === c[c.length - 1][0] ? `m${c[0][0]}` : `p${c[0][1]}`; };
    const coarse = features.filter((f) => f.properties.level <= 2);
    expect(new Set(coarse.map(key)).size).toBe(coarse.length);
    expect(coarse.filter((f) => f.properties.level === 0).length).toBe(24 + 11); // 24 meridians, 11 parallels within 85 deg
    for (const f of features.filter((x) => x.properties.level >= 3)) for (const [x, y] of f.geometry.coordinates) { expect(x).toBeGreaterThanOrEqual(box[0] - 1e-9); expect(y).toBeLessThanOrEqual(box[3] + 1e-9); }
  });
});
