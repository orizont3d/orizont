import { describe, expect, it } from 'vitest';
import { polarAt, SKY_BUILDING_M, sunDay, sunDaySolar } from './sun-day';

const CLUJ: [number, number] = [23.59, 46.77];

describe('sun-day', () => {
  it('the zone variant gives the almanac of the place', () => {
    const d = sunDay('2026-11-05', CLUJ[0], CLUJ[1], 'Europe/Bucharest')!;
    // the values of pipeline/verify/ziua-05/noaa.py, as core/noaa.test.ts: sunrise 07:13:42, sunset 17:04:40
    expect(Math.abs(d.sunrise - (7 * 60 + 13 + 42 / 60))).toBeLessThan(0.05);
    expect(Math.abs(d.sunset - (17 * 60 + 4 + 40 / 60))).toBeLessThan(0.05);
    expect(d.length).toBeCloseTo(d.sunset - d.sunrise, 9);
    expect(d.shadow).toBeCloseTo(SKY_BUILDING_M / Math.tan((d.elevation * Math.PI) / 180), 9);
  });

  it('solar time: the same day length as with the zone, noon within the equation of time of 12:00', () => {
    for (const date of ['2027-03-20', '2027-06-21', '2027-12-21']) {
      const z = sunDay(date, CLUJ[0], CLUJ[1], 'Europe/Bucharest')!, s = sunDaySolar(date, CLUJ[0], CLUJ[1])!;
      expect(Math.abs(s.length - z.length)).toBeLessThan(0.5);
      expect(Math.abs(s.noon - 720)).toBeLessThan(17);
      expect(Math.abs(s.elevation - z.elevation)).toBeLessThan(0.05);
    }
  });

  it('solar time does not depend on the longitude, only the latitude (no zone is guessed)', () => {
    const a = sunDaySolar('2027-06-21', -150, 40)!, b = sunDaySolar('2027-06-21', 150, 40)!;
    expect(Math.abs(a.length - b.length)).toBeLessThan(1);
    expect(Math.abs(a.noon - b.noon)).toBeLessThan(1);
    expect(a.sunrise).toBeGreaterThan(0);
    expect(b.sunset).toBeLessThan(1440);
  });

  it('the equator has about twelve hours on a solstice; the south has its long day in December', () => {
    expect(Math.abs(sunDaySolar('2027-06-21', 0, 0)!.length - 727)).toBeLessThan(6);
    expect(sunDaySolar('2027-12-21', 151.2, -33.87)!.length).toBeGreaterThan(sunDaySolar('2027-06-21', 151.2, -33.87)!.length);
  });

  it('a polar day or night gives no day, and says which', () => {
    expect(sunDaySolar('2027-06-21', 15.6, 78.2)).toBeNull();
    expect(polarAt('2027-06-21', 78.2)).toBe('day');
    expect(sunDaySolar('2027-12-21', 15.6, 78.2)).toBeNull();
    expect(polarAt('2027-12-21', 78.2)).toBe('night');
    expect(polarAt('2027-06-21', 46.77)).toBeNull();
    expect(polarAt('2027-06-21', -78)).toBe('night');
  });
});
