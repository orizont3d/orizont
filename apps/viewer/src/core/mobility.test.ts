// The modeled movement is a pure function of the clock (the same frame twice), the hourly profile is the
// model's, light at night and ink by day follow the Sun, reduced motion stands on the hour.
import { describe, expect, it } from 'vitest';
import { FX_FAMILIES } from './fx-families';
import { fxOf } from './fx';
import { MOBILITY, TRANSIT, WALK, activeAt, cumulative, dayShare, headGlow, keepTrip, mobilityFrame, mobilitySeconds, pathLngLat, pointAt, progressAt, secondsOfMs, setMobilityClip, shadowOffset, shownTrip, startsPerHour, stillSeconds, tripsOf, type MobilityData } from './mobility';

// A small model: two walks in the morning peak, one at night, a bus run at 08:00 and one that ends past midnight.
const data: MobilityData = {
  day: '2026-11-17', origin: [23.4, 46.6], q: 1e-5, paths: [[0, 0, 100, 0, 100, 100], [0, 0, 1000, 0]],
  trips: [0, 7 * 3600, 7 * 3600 + 600, WALK, 0, 8 * 3600 + 60, 8 * 3600 + 900, WALK, 0, 2 * 3600, 2 * 3600 + 300, WALK, 1, 8 * 3600, 8 * 3600 + 1800, TRANSIT, 1, 86400 - 600, 86400 + 1200, TRANSIT],
};
const trips = tripsOf(data);

describe('the model as the layer reads it', () => {
  it('four numbers per trip, paths back to degrees', () => {
    expect(trips).toHaveLength(5);
    expect(trips[3]).toEqual({ path: 1, t0: 28800, t1: 30600, kind: TRANSIT });
    const ll = pathLngLat(data, data.paths[0]);
    expect(ll[1][0]).toBeCloseTo(23.401, 6); expect(ll[2][1]).toBeCloseTo(46.601, 6);
  });
  it('the trips starting in each hour are the model\'s profile, by kind', () => {
    const w = startsPerHour(trips, WALK), t = startsPerHour(trips, TRANSIT);
    expect(w[7]).toBe(1); expect(w[8]).toBe(1); expect(w[2]).toBe(1); expect(w.reduce((a, b) => a + b, 0)).toBe(3);
    expect(t[8]).toBe(1); expect(t[23]).toBe(1); expect(t.reduce((a, b) => a + b, 0)).toBe(2);
  });
  it('how many are on the way at a second: more in the morning than at night, a late run still on after midnight', () => {
    expect(activeAt(trips, 8 * 3600 + 120)).toBe(2);
    expect(activeAt(trips, 8 * 3600 + 120, WALK)).toBe(1);
    expect(activeAt(trips, 3 * 3600)).toBe(0);
    expect(activeAt(trips, 600, TRANSIT)).toBe(1);
    expect(progressAt(trips[4], 600)).toBeCloseTo(1200 / 1800, 6);
  });
});

describe('determinism', () => {
  it('a trip is at the same place at the same second, every time', () => {
    const xy = new Float32Array([0, 0, 100, 0, 100, 100]), cum = cumulative(xy);
    expect(Array.from(cum)).toEqual([0, 100, 200]);
    const k = progressAt(trips[0], 7 * 3600 + 450)!;
    expect(k).toBeCloseTo(0.75, 6);
    expect(pointAt(xy, cum, k)).toEqual(pointAt(xy, cum, k));
    expect(pointAt(xy, cum, k)[0]).toBeCloseTo(100, 4); expect(pointAt(xy, cum, k)[1]).toBeCloseTo(50, 4);
    expect(progressAt(trips[0], 6 * 3600)).toBeNull();
  });
  it('the frame is a function of the clock and the Sun alone', () => {
    const sun = { azimuth: 140, altitude: 12 };
    expect(mobilityFrame(30000, sun, MOBILITY)).toEqual(mobilityFrame(30000, sun, MOBILITY));
    expect(headGlow(7, 30000, 0.45)).toBe(headGlow(7, 30000, 0.45));
  });
  it('thinning keeps the same trips, and a smaller share is a subset of a larger one', () => {
    const at = (s: number) => Array.from({ length: 400 }, (_, i) => i).filter((i) => keepTrip(i, s));
    expect(at(0.3)).toEqual(at(0.3));
    expect(at(0.3).every((i) => at(0.6).includes(i))).toBe(true);
    expect(at(0.3).length).toBeGreaterThan(80); expect(at(0.3).length).toBeLessThan(160);
    expect(at(1)).toHaveLength(400);
    expect(shownTrip(trips[3], 3, { ...MOBILITY, transit: false })).toBe(false);
    expect(shownTrip(trips[0], 0, { ...MOBILITY, transit: false })).toBe(true);
  });
});

describe('light and dark', () => {
  it('light at night, ink by day, twilight in between', () => {
    expect(dayShare(-20, MOBILITY)).toBe(0);
    expect(dayShare(MOBILITY.sunNight, MOBILITY)).toBe(0);
    expect(dayShare(MOBILITY.sunDay, MOBILITY)).toBe(1);
    expect(dayShare(40, MOBILITY)).toBe(1);
    const mid = dayShare((MOBILITY.sunNight + MOBILITY.sunDay) / 2, MOBILITY);
    expect(mid).toBeGreaterThan(0.3); expect(mid).toBeLessThan(0.7);
    const night = mobilityFrame(3600, { azimuth: 0, altitude: -40 }, MOBILITY), day = mobilityFrame(43200, { azimuth: 180, altitude: 24 }, MOBILITY);
    expect(night.trail).toBe(MOBILITY.trailNight); expect(day.trail).toBe(MOBILITY.trailDay);
    expect(day.width).toBeLessThan(night.width);
  });
  it('the day shadow points away from the Sun, long when it is low, short at noon, none at night', () => {
    const noon = shadowOffset(180, 24, MOBILITY), low = shadowOffset(120, 4, MOBILITY);
    expect(noon[0]).toBeCloseTo(0, 6); expect(noon[1]).toBeGreaterThan(0); // Sun in the south: the shadow falls north
    expect(low[0]).toBeLessThan(0); // Sun in the east-south-east: the shadow falls west
    expect(Math.hypot(...low)).toBeGreaterThan(Math.hypot(...noon) * 3);
    expect(Math.hypot(...shadowOffset(120, 0.6, MOBILITY))).toBeLessThanOrEqual(MOBILITY.shadowMax + 1e-6);
    expect(shadowOffset(120, -3, MOBILITY)).toEqual([0, 0]);
  });
  it('the two kinds keep their hue from night to day and are told apart', () => {
    expect(MOBILITY.walkNight).not.toBe(MOBILITY.transitNight); expect(MOBILITY.walkDay).not.toBe(MOBILITY.transitDay);
  });
});

describe('reduced motion', () => {
  it('the clock stands on the hour and the fireflies do not breathe', () => {
    expect(stillSeconds(8 * 3600 + 1234)).toBe(8 * 3600);
    const f = mobilityFrame(8 * 3600 + 1234, { azimuth: 130, altitude: 8 }, MOBILITY, true);
    expect(f.sec).toBe(8 * 3600); expect(f.still).toBe(true);
    expect(mobilityFrame(8 * 3600 + 3000, { azimuth: 130, altitude: 8 }, MOBILITY, true).sec).toBe(f.sec);
    expect(headGlow(3, 100, 0.45, true)).toBe(1); expect(headGlow(3, 5000, 0.45, true)).toBe(1);
    expect(headGlow(3, 100, 0.45)).toBeGreaterThanOrEqual(0.55); expect(headGlow(3, 100, 0.45)).toBeLessThanOrEqual(1);
  });
});

describe('the clock', () => {
  it('the clip\'s finer clock while it agrees with the map\'s minute, else the map\'s', () => {
    setMobilityClip(null);
    expect(mobilitySeconds(3600)).toBe(3600);
    setMobilityClip(3642.5);
    expect(mobilitySeconds(3600)).toBe(3642.5);
    expect(mobilitySeconds(7200)).toBe(7200);
    setMobilityClip(null);
    expect(secondsOfMs(Date.parse('2026-11-17T06:30:15Z'))).toBe(6 * 3600 + 30 * 60 + 15);
  });
});

describe('the tuning layer', () => {
  it('off by default, with its family and every parameter a real path', () => {
    const look = fxOf({} as never).mobility as unknown as Record<string, unknown>;
    expect(look.enabled).toBe(false);
    const fam = FX_FAMILIES.find((f) => f.id === 'mobility')!;
    expect(fam).toBeTruthy();
    for (const p of fam.params) expect(look, p.path).toHaveProperty(p.path.replace('fx.mobility.', ''));
  });
});
