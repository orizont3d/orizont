// The route ribbon drawing itself (core/route-draw.ts), on made-up routes: what the tiles give is both
// directions, cut at the tiles' edges with overlaps.
import { describe, expect, it } from 'vitest';
import { pointOn, spineOf } from './along';
import { drawBits, drawFilters, drawnShare, offSpine } from './route-draw';

type Pt = [number, number];
const line: Pt[] = [[23.5868, 46.7841], [23.615, 46.7835], [23.651, 46.788]];

describe('the ribbon drawn by the head\'s progress', () => {
  it('grows with the head and is the whole ribbon at the end, both directions and the tiles\' overlaps included', () => {
    const s = spineOf(line);
    // The second direction 6 m off, each cut in two overlapping pieces.
    const off = (p: Pt): Pt => [p[0], p[1] + 6 / 111320];
    const dense = Array.from({ length: 41 }, (_, j) => pointOn(s, (s.length * j) / 40));
    const pieces = [dense.slice(0, 24), dense.slice(20), dense.map(off).reverse().slice(0, 25), dense.map(off).reverse().slice(22)];
    const { bits, heads } = drawBits(s, pieces);
    expect(heads.length).toBe(bits.length);
    let last = -1;
    for (let k = 0; k <= 1.0001; k += 0.02) { const share = drawnShare(bits, k); expect(share).toBeGreaterThanOrEqual(last); last = share; }
    expect(drawnShare(bits, 0)).toBeLessThan(0.02);
    expect(drawnShare(bits, 1)).toBe(1);
    expect(drawnShare(bits, null)).toBe(1);
    expect(offSpine(s, pieces)).toBeLessThan(8);
  });

  it('a route off the camera\'s line is measured on it all the same, and said to be off', () => {
    const s = spineOf(line);
    const route: Pt[] = [[23.5868, 46.7841], [23.598, 46.7815], [23.61, 46.779], [23.625, 46.7805], [23.64, 46.785], [23.651, 46.788]];
    const { bits } = drawBits(s, [route]);
    for (const k of [0.1, 0.36, 0.6]) expect(drawnShare(bits, k)).toBeCloseTo(k, 1);
    expect(offSpine(s, [route])).toBeGreaterThan(400);
  });

  it('the filters: everything at once without a head (null), nothing but the head\'s glow from k > 0', () => {
    expect(drawFilters(null, 0.03, 0.004)).toEqual({ done: ['boolean', true], ahead: ['boolean', false], head: ['boolean', false], dot: ['boolean', false] });
    const f = drawFilters(0.5, 0.03, 0.004);
    expect(f.done).toEqual(['<=', ['get', 'm0'], 0.5]);
    expect(f.ahead).toEqual(['>', ['get', 'm0'], 0.5]);
    expect(drawFilters(0, 0.03, 0.004).dot).toEqual(['boolean', false]);
    // Expressions only (MapLibre rejects a bare number comparison inside an expression filter).
    expect(JSON.stringify(f.dot)).not.toMatch(/\[">",0/);
  });
});
