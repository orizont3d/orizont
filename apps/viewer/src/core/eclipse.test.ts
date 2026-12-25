import { describe, expect, it } from 'vitest';
import { eclipseAt, eclipseOfDay, nextEclipse, obscuration, sunRadius } from './eclipse';

const CLUJ = [46.77, 23.59] as const;

describe('solar eclipses', () => {
  it('overlaps two discs', () => {
    expect(obscuration(3, 1, 1)).toBe(0);
    expect(obscuration(0, 1, 1.05)).toBe(1);
    expect(obscuration(0, 1, 0.9)).toBeCloseTo(0.81, 6);
    // Half the radius in, two equal discs: the lens is ~0.391 of a disc.
    expect(obscuration(1, 1, 1)).toBeCloseTo(0.391, 3);
  });

  it('gives the Sun a larger disc in January than in July', () => {
    expect(sunRadius(new Date(Date.UTC(2027, 0, 3)))).toBeGreaterThan(sunRadius(new Date(Date.UTC(2027, 6, 4))));
  });

  it('finds the partial eclipse of 2 Aug 2027 over Cluj: maximum ~12:25 local, magnitude ~0.55, ~39% hidden', () => {
    const e = eclipseOfDay(new Date(Date.UTC(2027, 7, 2)), ...CLUJ)!;
    expect(e).not.toBeNull();
    // 12:25 EEST = 09:25 UTC, within 6 minutes.
    expect(Math.abs(e.max.getTime() - Date.UTC(2027, 7, 2, 9, 25))).toBeLessThan(6 * 60000);
    expect(e.magnitude).toBeGreaterThan(0.52);
    expect(e.magnitude).toBeLessThan(0.58);
    expect(e.obscured).toBeGreaterThan(0.34);
    expect(e.obscured).toBeLessThan(0.46);
    // First contact ~11:22, last ~13:34 local, within 8 minutes.
    expect(Math.abs(e.start.getTime() - Date.UTC(2027, 7, 2, 8, 22))).toBeLessThan(8 * 60000);
    expect(Math.abs(e.end.getTime() - Date.UTC(2027, 7, 2, 10, 34))).toBeLessThan(8 * 60000);
  });

  it('sees nothing on an ordinary day, and the Moon off the Sun', () => {
    expect(eclipseOfDay(new Date(Date.UTC(2027, 7, 10)), ...CLUJ)).toBeNull();
    expect(eclipseAt(new Date(Date.UTC(2027, 7, 10, 10)), ...CLUJ).obscured).toBe(0);
  });

  it('names 2 Aug 2027 as the next one from late 2026', () => {
    const e = nextEclipse(new Date(Date.UTC(2026, 9, 20)), ...CLUJ, 400)!;
    expect(e.max.toISOString().slice(0, 10)).toBe('2027-08-02');
  });
});
