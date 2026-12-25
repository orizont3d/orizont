import { describe, expect, it } from 'vitest';
import { ALLEYS, edgeDist, rimTrees } from './park-alleys';

describe('the park trees on the edge and a few alone', () => {
  const sq = [[[[0, 0], [100, 0], [100, 60], [0, 60], [0, 0]]]] as [number, number][][][];
  const t = rimTrees(sq, [], { ...ALLEYS, rim: 4, solitary: 6, step: 10 }, null);
  it('a row ~4 m inside the edge, every ~10 m, and up to 6 single trees inside, 15 m apart', () => {
    const rim = t.filter((x) => x.j === 0), alone = t.filter((x) => x.j === 1);
    expect(rim.length).toBeGreaterThan(25);
    for (const x of rim) expect(edgeDist(x.x, x.y, sq)).toBeCloseTo(4, 0);
    expect(alone.length).toBeGreaterThan(0);
    expect(alone.length).toBeLessThanOrEqual(6);
    for (const a of alone) { expect(edgeDist(a.x, a.y, sq)).toBeGreaterThanOrEqual(8); for (const b of alone) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(15); }
  });
});
