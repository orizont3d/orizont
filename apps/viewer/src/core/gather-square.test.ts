// One particle per tenth of a hectare, each landing on its own cell of the square.
import { describe, expect, it } from 'vitest';
import { GATHER_SQUARE, flyerAt, flyers } from './gather-square';

describe('the gathered square', () => {
  const parks = [{ id: 'a', ha: 1, lng: 0, lat: 0 }, { id: 'b', ha: 0.04, lng: 0, lat: 0 }, { id: 'c', ha: 2.93, lng: 0, lat: 0 }];
  const local: [number, number][] = [[-3000, 100], [2000, -500], [-1000, 0]];
  const f = flyers(parks, local, 927, 0.1);
  it('sends one particle per 0.1 ha, at least one per car park', () => { expect(f).toHaveLength(10 + 1 + 29); });
  it('gives each particle its own cell inside the square', () => {
    const keys = new Set(f.map((x) => x.to.join(',')));
    expect(keys.size).toBe(f.length);
    for (const x of f) { expect(Math.abs(x.to[0])).toBeLessThan(927 / 2); expect(Math.abs(x.to[1])).toBeLessThan(927 / 2); }
  });
  it('waits, flies on an arc and lands on its cell', () => {
    for (const x of f) {
      expect(flyerAt(x, 0, GATHER_SQUARE)).toBeNull();
      const end = flyerAt(x, 1, GATHER_SQUARE)!;
      expect(end.x).toBeCloseTo(x.to[0]); expect(end.y).toBeCloseTo(x.to[1]); expect(end.z).toBeCloseTo(0); expect(end.landed).toBe(1);
    }
    const mid = f.map((x) => flyerAt(x, 0.5, GATHER_SQUARE)).filter(Boolean);
    expect(mid.some((p) => p!.z > 50)).toBe(true);
  });
  it('is the same at the same stage', () => { expect(flyerAt(f[3], 0.42, GATHER_SQUARE)).toEqual(flyerAt(f[3], 0.42, GATHER_SQUARE)); });
});
