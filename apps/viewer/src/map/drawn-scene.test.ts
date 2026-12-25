// The cap keeps an even pick over every
// footprint on screen, not the first N in the tile's order (which runs region by region).
import { describe, expect, it } from 'vitest';
import { evenly } from './drawn-scene';

describe('the drawn paper takes its buildings evenly', () => {
  it('a list ordered region by region (as a tile holds it): the pick spans all the regions', () => {
    // 43,000 footprints, x rising with the index (the tile's order); the frame 1920 wide.
    const all = Array.from({ length: 43000 }, (_, i) => ({ x: (i / 43000) * 1920 }));
    const pick = evenly(all, 12000);
    expect(pick).toHaveLength(12000);
    const xs = pick.map((p) => p.x);
    expect(Math.min(...xs)).toBeLessThan(10); expect(Math.max(...xs)).toBeGreaterThan(1900);
    // Each quarter of the frame gets about a quarter of the pick (the old first-N cap gave the first quarter alone).
    for (let q = 0; q < 4; q++) expect(xs.filter((x) => x >= q * 480 && x < (q + 1) * 480).length).toBeGreaterThan(2800);
    const firstN = all.slice(0, 12000).map((p) => p.x);
    expect(Math.max(...firstN)).toBeLessThan(540); // what the cap did before: one corner
  });
  it('under the cap: everything, unchanged', () => {
    const a = [1, 2, 3];
    expect(evenly(a, 5)).toBe(a);
  });
});

// A tile-cut polygon's straight edge segments are no shore.
import { shoreLines } from '../core/drawn-reveal';
describe('the pen leaves the tiles\' edges alone', () => {
  it('drops the long axis-aligned segments of a ring, keeps the coast as open lines', () => {
    const ring: [number, number][] = [[0, 0], [100, 3], [200, 0], [200, 400], [100, 390], [0, 400], [0, 0]];
    const lines = shoreLines(ring);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toEqual([[0, 0], [100, 3], [200, 0]]);
    expect(lines[1]).toEqual([[200, 400], [100, 390], [0, 400]]);
    expect(shoreLines([[0, 0], [10, 5], [20, 0], [15, -8], [0, 0]])).toHaveLength(1); // a small lake: untouched
  });
});
