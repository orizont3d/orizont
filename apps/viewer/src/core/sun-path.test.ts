// The Sun's path over a place on a day: the arc above the horizon, as dome vectors (east, up, south).
import { describe, expect, it } from 'vitest';
import { solsticeDays, sunPath } from './sun-path';

const CLUJ = { lat: 46.7697, lng: 23.5899 };
const maxAlt = (p: ReturnType<typeof sunPath>) => Math.max(...p.map((x) => x.alt));

describe('sunPath', () => {
  it('peaks near 90 - lat + 23.4 at the June solstice and 90 - lat - 23.4 at the December one', () => {
    expect(maxAlt(sunPath(new Date('2026-06-21T00:00:00Z'), CLUJ.lat, CLUJ.lng))).toBeCloseTo(66.7, 0);
    expect(maxAlt(sunPath(new Date('2026-12-21T00:00:00Z'), CLUJ.lat, CLUJ.lng))).toBeCloseTo(19.8, 0);
  });
  it('keeps only the points above the horizon, rising in the east and setting in the west', () => {
    const p = sunPath(new Date('2026-10-18T00:00:00Z'), CLUJ.lat, CLUJ.lng);
    expect(p.every((x) => x.alt > 0 && x.v[1] > 0)).toBe(true);
    expect(p[0].v[0]).toBeGreaterThan(0);              // first point: east of the meridian
    expect(p[p.length - 1].v[0]).toBeLessThan(0);      // last point: west
    const noon = p.reduce((a, b) => (b.alt > a.alt ? b : a));
    expect(noon.v[2]).toBeGreaterThan(0);               // at noon the Sun is in the south, seen from Cluj
  });
  it('unit vectors, ordered in time, at most `step` minutes apart', () => {
    const p = sunPath(new Date('2026-10-18T00:00:00Z'), CLUJ.lat, CLUJ.lng, 10);
    for (const x of p) expect(Math.hypot(...x.v)).toBeCloseTo(1, 6);
    for (let i = 1; i < p.length; i++) expect(p[i].t.getTime() - p[i - 1].t.getTime()).toBe(10 * 60000);
  });
});

describe('solsticeDays', () => {
  it('the solstices of the year of a date', () => {
    const [june, dec] = solsticeDays(new Date('2026-10-18T12:00:00Z'));
    expect(june.toISOString().slice(0, 10)).toBe('2026-06-21');
    expect(dec.toISOString().slice(0, 10)).toBe('2026-12-21');
  });
});
