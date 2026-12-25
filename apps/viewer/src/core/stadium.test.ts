import { describe, expect, it } from 'vitest';
import { BOWL_PROFILE, FIT, INNER, MIN_DEPTH, OUTER, PITCH, ROOF, SEATS_PROFILE, STADIUMS, idsUnder, inRing, placeStadium, stadiumsOf, standRadius, type StadiumFootprint } from './stadium';

const arena: StadiumFootprint = { id: 'way/1', name: 'A', center: [23.572447, 46.768531], bearing: 163.6, bearing_src: 'pitch', length_m: 219.2, width_m: 202.6, pitch_length_m: 108.5, pitch_width_m: 65.8 };

describe('a stadium model set on its mapped footprint (fx.stadiums)', () => {
  it('keeps the reference model\'s proportions', () => {
    expect(Math.max(...BOWL_PROFILE.map((p) => p[0]))).toBe(OUTER);
    expect(BOWL_PROFILE[0][0]).toBe(INNER);
    expect(SEATS_PROFILE.every(([r]) => r > INNER && r < OUTER)).toBe(true);
    expect(ROOF.outer).toBeGreaterThan(OUTER);
    expect(PITCH.length / 2).toBeLessThan(INNER);
  });

  it('stretches the model so its roof fits the footprint along and across the axis', () => {
    const p = placeStadium(arena)!;
    expect(p.sx * 2 * ROOF.outer).toBeCloseTo(219.2, 6);
    expect(p.sz * 2 * ROOF.outer).toBeCloseTo(202.6, 6);
    expect(p.center).toEqual([23.572447, 46.768531]);
  });

  it('turns the long axis to the bearing (clockwise from north, in a frame of x east and y north)', () => {
    const dir = (bearing: number) => { const r = placeStadium({ ...arena, bearing })!.rotation; return [Math.cos(r), Math.sin(r)]; };
    expect(dir(0)[0]).toBeCloseTo(0, 6); expect(dir(0)[1]).toBeCloseTo(1, 6);       // north
    expect(dir(90)[0]).toBeCloseTo(1, 6); expect(dir(90)[1]).toBeCloseTo(0, 6);     // east
    expect(dir(163.6)[0]).toBeCloseTo(Math.sin((163.6 * Math.PI) / 180), 6);
    expect(dir(163.6)[1]).toBeCloseTo(Math.cos((163.6 * Math.PI) / 180), 6);
  });

  it('scales the height with the smaller side, by heightScale, under maxHeight', () => {
    const p = placeStadium(arena)!;
    expect(p.sy).toBeCloseTo(p.sz, 9);
    expect(p.top).toBeCloseTo(ROOF.y * p.sz, 9);
    expect(placeStadium(arena, { heightScale: 0.5, maxHeight: 0 })!.top).toBeCloseTo(p.top / 2, 9);
    expect(placeStadium(arena, { heightScale: 1, maxHeight: 20 })!.top).toBeCloseTo(20, 9);
  });

  it('draws the mapped pitch at its own size, thinning the stands until it fits the opening', () => {
    const p = placeStadium(arena)!;
    expect(p.pitch).toEqual([108.5, 65.8]);
    expect(p.pitchMapped).toBe(true);
    expect(p.depth).toBeGreaterThan(MIN_DEPTH);
    expect(p.depth).toBeLessThan(1);
    const opening = standRadius(INNER, p.depth);
    expect(Math.hypot(108.5 / 2 / p.sx, 65.8 / 2 / p.sz)).toBeLessThanOrEqual(opening * FIT + 1e-9);
    expect(standRadius(OUTER, p.depth)).toBe(OUTER);
    expect(standRadius(INNER, 1)).toBe(INNER);
  });

  it('stretches the reference pitch with the bowl when none is mapped, the stands at their own depth', () => {
    const q = placeStadium({ ...arena, pitch_length_m: null, pitch_width_m: null })!;
    expect(q.pitchMapped).toBe(false);
    expect(q.depth).toBe(1);
    expect(q.pitch[0]).toBeCloseTo(PITCH.length * q.sx, 9);
    expect(q.pitch[1]).toBeCloseTo(PITCH.width * q.sz, 9);
  });

  it('shrinks a pitch only when the thinnest stands still leave no room, both sides alike', () => {
    const p = placeStadium({ ...arena, length_m: 120, width_m: 100, pitch_length_m: 105, pitch_width_m: 68 })!;
    expect(p.depth).toBe(MIN_DEPTH);
    expect(p.pitchMapped).toBe(false);
    expect(p.pitch[0] / p.pitch[1]).toBeCloseTo(105 / 68, 6);
    expect(Math.hypot(p.pitch[0] / 2 / p.sx, p.pitch[1] / 2 / p.sz)).toBeLessThanOrEqual(standRadius(INNER, MIN_DEPTH) * FIT + 1e-9);
  });

  it('draws nothing for a footprint without a usable size or place', () => {
    expect(placeStadium({ ...arena, length_m: 0 })).toBeNull();
    expect(placeStadium({ ...arena, width_m: Number.NaN })).toBeNull();
    expect(placeStadium({ ...arena, center: [23.5, undefined as unknown as number] })).toBeNull();
    expect(stadiumsOf({ features: [{ properties: arena }, { properties: { ...arena, length_m: -1 } }, { properties: null }] })).toHaveLength(1);
    expect(stadiumsOf(null)).toEqual([]);
  });

  it('is off by default, pale, without the masts OSM does not map', () => {
    expect(STADIUMS.enabled).toBe(false);
    expect(STADIUMS.masts).toBe(false);
  });

  it('finds the buildings under a footprint by their anchor point', () => {
    const ring: [number, number][] = [[0, 0], [2, 0], [2, 2], [0, 2]];
    expect(inRing(ring, [1, 1])).toBe(true);
    expect(inRing(ring, [3, 1])).toBe(false);
    expect(idsUnder([{ id: 'a', at: [1, 1] }, { id: 'b', at: [5, 5] }, { id: 'a', at: [1.5, 1] }], [ring])).toEqual(['a']);
  });
});
