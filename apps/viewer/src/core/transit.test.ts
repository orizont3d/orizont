import { describe, expect, it } from 'vitest';
import { chainLines, platoonShare, pointAlong, realCarColour, REAL_CAR_COLOURS, slotJitter, track, TRAM_LENGTH, TRANSIT, transitNote, vehiclesOn } from './transit';

describe('W7 transit', () => {
  it('a tram is ~30 m long; off by default', () => {
    expect(TRAM_LENGTH).toBeGreaterThan(29);
    expect(TRAM_LENGTH).toBeLessThan(32);
    expect(TRANSIT.enabled).toBe(false);
    expect(TRANSIT.carShare).toBe(1);
  });
  it('the real car palette sums to 1 and has no yellow cab', () => {
    expect(REAL_CAR_COLOURS.reduce((a, [, w]) => a + w, 0)).toBeCloseTo(1, 6);
    expect(REAL_CAR_COLOURS.map(([c]) => c)).not.toContain('#e2b52e');
    expect(realCarColour(0)).toBe('#7d8186');
    expect(realCarColour(0.999)).toBe('#b9ad96');
  });
  it('cars come in groups with gaps, deterministically', () => {
    const lane = Array.from({ length: 200 }, (_, i) => platoonShare(0.37, i, 0.3));
    expect(lane.some((s) => s === 0)).toBe(true);
    expect(lane.some((s) => s > 0.5)).toBe(true);
    expect(Array.from({ length: 200 }, (_, i) => platoonShare(0.37, i, 0.3))).toEqual(lane);
    // runs: a gap is several slots long, not every other slot
    let runs = 0; for (let i = 1; i < lane.length; i++) if ((lane[i] === 0) !== (lane[i - 1] === 0)) runs++;
    expect(runs).toBeLessThan(lane.length / 2.5);
  });
  it('the jitter keeps a car inside its slot without touching its neighbour', () => {
    for (let s = 0; s < 1; s += 0.01) expect(Math.abs(slotJitter(s, 8))).toBeLessThanOrEqual(1.4);
  });
  it('chains tile pieces end to start, reversing where needed', () => {
    const out = chainLines([[[0, 0], [10, 0]], [[20, 0], [10, 0]], [[20, 0], [30, 5]], [[100, 100], [110, 100]]]);
    expect(out).toHaveLength(2);
    expect(out[0]).toEqual([[0, 0], [10, 0], [20, 0], [30, 5]]);
  });
  it('a point along a track, on the right of travel, with the ground height', () => {
    const t = track([[0, 0], [100, 0]], 0.5, [10, 20]);
    expect(t.length).toBe(100);
    const p = pointAlong(t, 25, 2, 1);
    expect(p.x).toBeCloseTo(25); expect(p.y).toBeCloseTo(-2); expect(p.z).toBeCloseTo(12.5); expect(p.heading).toBeCloseTo(0);
    const r = pointAlong(t, 25, 2, -1);
    expect(r.x).toBeCloseTo(75); expect(r.y).toBeCloseTo(2); expect(Math.abs(r.heading)).toBeCloseTo(Math.PI);
  });
  it('vehicles along a line: seeded, moving, never past the ends', () => {
    const a = vehiclesOn(2000, 400, 5.5, 10, 0.3, TRAM_LENGTH);
    expect(a.length).toBeGreaterThan(2);
    expect(a.length).toBeLessThanOrEqual(5);
    expect(vehiclesOn(2000, 400, 5.5, 10, 0.3, TRAM_LENGTH)).toEqual(a);
    expect(vehiclesOn(2000, 400, 5.5, 11, 0.3, TRAM_LENGTH)).not.toEqual(a);
    for (let t = 0; t < 400; t += 7) for (const s of vehiclesOn(2000, 400, 5.5, t, 0.3, TRAM_LENGTH)) { expect(s).toBeGreaterThanOrEqual(TRAM_LENGTH); expect(s).toBeLessThanOrEqual(2000 - TRAM_LENGTH); }
    expect(vehiclesOn(50, 400, 5.5, 0, 0.3, TRAM_LENGTH)).toEqual([]);
    expect(vehiclesOn(2000, 0, 5.5, 0, 0.3, TRAM_LENGTH)).toEqual([]);
  });
  it('the note says what is real and what is illustrative, without dashes', () => {
    expect(transitNote('en')).toMatch(/illustrative.*OpenStreetMap/);
    expect(transitNote('ro')).toMatch(/ilustrativi.*OpenStreetMap/);
    expect(transitNote('en') + transitNote('ro')).not.toMatch(/[\u2013\u2014]/);
  });
});

// 
import { busDirs } from './transit';
describe('buses on a one-way street', () => {
  it('run along the mapped direction only, both ways elsewhere', () => {
    expect(busDirs(true)).toEqual([1]);
    expect(busDirs(false)).toEqual([1, -1]);
  });
});
