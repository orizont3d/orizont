import { describe, expect, it } from 'vitest';
import { FOOT_SINK, ML_BASEMENT, ROOF_CLEAR, extrusionCentroid, extrusionGap, groundRange, outlineSamples, seatOnSlope } from './drape';

// A slope along x: the ground rises 1 m every 6 m east (16.7 %), 340 m at x = 0 (local metres).
const M = 111_320, LAT = 46.77, K = Math.cos((LAT * Math.PI) / 180);
const slope = (lng: number) => 340 + ((lng - 23.6) * K * M) / 6;
// A 60 m long, 10 m wide building on it: 10 m of relief from end to end.
const ring: [number, number][] = [[23.6, LAT], [23.6 + 60 / (K * M), LAT], [23.6 + 60 / (K * M), LAT + 10 / M], [23.6, LAT + 10 / M], [23.6, LAT]];
const grounds = (ex: number) => outlineSamples(ring).map(([x]) => 340 * ex + (slope(x) - 340) * ex);

describe('buildings on a slope', () => {
  it('samples the outline, not only the corners: a long wall keeps its middle', () => {
    const s = outlineSamples(ring, 15);
    expect(s.length).toBeGreaterThan(4);
    expect(s.some(([x]) => Math.abs((x - 23.6) * K * M - 30) < 1)).toBe(true);
    expect(outlineSamples(ring, 1, 10)).toHaveLength(10);
    expect(outlineSamples([])).toEqual([]);
  });

  it('the range leaves out the unknown grounds; none known = null (as before, no terrain)', () => {
    expect(groundRange([null, 5, NaN, 2, undefined])).toEqual({ lo: 2, hi: 5 });
    expect(groundRange([null, undefined])).toBeNull();
  });

  it('a 10 m slope: the foot at the ground on both ends, the height kept over the lowest ground', () => {
    const r = groundRange(grounds(1))!;
    expect(r.hi - r.lo).toBeCloseTo(10, 1);
    const { foot, roof, ground } = seatOnSlope(r, 15);
    // The low end: the wall starts under its ground (no floating wall); the high end, a fortiori.
    expect(foot).toBeLessThanOrEqual(r.lo);
    expect(r.lo - foot).toBeLessThanOrEqual(ML_BASEMENT);
    // The roof 15 m over the lowest ground (OSM: height from the lowest ground contact), 5 m over the highest.
    expect(roof - r.lo).toBeCloseTo(15, 6);
    expect(roof).toBeGreaterThan(r.hi);
    expect(ground).toBe(r.lo);
  });

  it('a low building on a steep slope does not vanish into the hill', () => {
    const { roof } = seatOnSlope({ lo: 340, hi: 352 }, 6);
    expect(roof).toBe(352 + ROOF_CLEAR);
  });

  it('the exaggeration: the relief scaled, the building not; the foot still at the lowest ground', () => {
    const r1 = groundRange(grounds(1))!, r2 = groundRange(grounds(2))!;
    expect(r2.hi - r2.lo).toBeCloseTo(2 * (r1.hi - r1.lo), 6);
    const s2 = seatOnSlope(r2, 15);
    expect(s2.foot).toBeLessThanOrEqual(r2.lo);
    expect(s2.roof - r2.lo).toBeCloseTo(Math.max(15, r2.hi - r2.lo + ROOF_CLEAR), 6);
    // MapLibre's extrusion of the same footprint floats at 2x: the centroid 10 m over the low end, minus the basement.
    const centroid = (r2.lo + r2.hi) / 2;
    expect(extrusionGap(r2, centroid)).toBeCloseTo(0, 6);
    expect(extrusionGap({ lo: 340, hi: 370 }, 355)).toBeCloseTo(5, 6);
  });

  it('on flat ground nothing changes: the roof at ground + height, the 10 m basement as MapLibre draws it', () => {
    const { foot, roof } = seatOnSlope({ lo: 340, hi: 340 }, 12);
    expect(roof).toBe(352);
    expect(foot).toBe(340 - ML_BASEMENT);
    expect(FOOT_SINK).toBeLessThan(ML_BASEMENT);
  });

  it('without terrain: as before (0 + base / height)', () => {
    expect(seatOnSlope(null, 12)).toEqual({ foot: 0, roof: 12, ground: 0 });
    expect(seatOnSlope(null, 12, 3)).toEqual({ foot: 3, roof: 12, ground: 0 });
    expect(extrusionGap(null, 340)).toBe(0);
  });

  it('a raised part (base > 0) stands its base over the lowest ground', () => {
    const { foot, roof } = seatOnSlope({ lo: 340, hi: 344 }, 20, 6);
    expect(foot).toBe(346);
    expect(roof).toBe(360);
  });
});

describe('the roofs on MapLibre extrusions', () => {
  it('stand on the centroid MapLibre takes: the mean of the outer ring, the closing vertex left out', () => {
    expect(extrusionCentroid([[0, 0], [4, 0], [4, 2], [0, 2], [0, 0]])).toEqual([2, 1]);
    expect(extrusionCentroid([[0, 0], [3, 0], [0, 3]])).toEqual([1, 1]);
    expect(extrusionCentroid([])).toBeNull();
  });
});
