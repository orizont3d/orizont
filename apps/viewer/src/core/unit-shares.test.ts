import { describe, expect, it } from 'vitest';
import { focusAt } from './line-focus';
import { shareLabel, unitShares } from './race-morph';
import type { Story } from './stories';

describe('the units on the map in step with the card', () => {
  it('writes the shares as the card does, rounded', () => {
    expect(shareLabel(16.9, 71.6)).toBe('17% → 72%');
    const man = { growth: { series: [{ id: 'units_compare', rows: [{ name: 'Gruia', far300_old_pct: 8.8, far300_new_pct: 31.8 }, { name: 'X', far300_old_pct: null, far300_new_pct: 3 }] }] } };
    const m = unitShares(man as never);
    expect(m.get('Gruia')).toBe('9% → 32%');
    expect(m.has('X')).toBe(false);
  });
  it('lights the outlines of the rows the card lights, none before', () => {
    const ring: [number, number][] = [[0, 0], [1, 0], [1, 1]];
    const s = { steps: [{ duration: 20, chartMorph: { lit: [{ names: ['A'], at: 10 }, { names: ['A', 'B'], at: 15 }] }, spotlight: { outlines: [{ name: 'A', at: 5, ring, label: [0.5, 0.5] }, { name: 'B', at: 5.2, ring }] } }] } as unknown as Story;
    const bright = (t: number) => focusAt(s, t)!.outlines!.filter((o) => o.newest).map((o) => o.name);
    expect(bright(8)).toEqual([]);
    expect(bright(12)).toEqual(['A']);
    expect(bright(16)).toEqual(['A', 'B']);
    expect(focusAt(s, 8)!.outlines![0].label).toEqual([0.5, 0.5]);
  });
});
