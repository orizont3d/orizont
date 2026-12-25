import { describe, expect, it } from 'vitest';
import { deckLift, piersAlong } from './bridges';

describe('bridges with volume', () => {
  it('raises a viaduct high and each OSM level by a level height', () => {
    expect(deckLift('road', 1, 'yes', 6)).toBe(1.5);
    expect(deckLift('subway', 1, 'viaduct', 6)).toBe(9);
    expect(deckLift('road', 3, 'yes', 6)).toBe(13.5);
  });

  it('puts piers at the spacing along the line, none at the ends', () => {
    const p = piersAlong([[0, 0], [100, 0]], 30);
    expect(p.map((x) => x[0])).toEqual([30, 60]);
    expect(piersAlong([[0, 0], [50, 0], [50, 50]], 30).map((x) => x.map(Math.round))).toEqual([[30, 0], [50, 10]]);
    expect(piersAlong([[0, 0], [20, 0]], 30)).toEqual([]);
  });
});
