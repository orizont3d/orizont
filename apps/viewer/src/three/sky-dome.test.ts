import { describe, expect, it } from 'vitest';
import { altitudeOf, horizon, limitingMagnitude, lst, visibleMagnitude } from './sky-dome';

describe('the sky seen from the ground', () => {
  it('puts the pole star at the altitude of the latitude, towards the north', () => {
    const v = horizon(2.53, 89.26, 123, 46.77);
    expect(altitudeOf(v)).toBeCloseTo(46.77, 0);
    expect(v[2]).toBeLessThan(0); // north is -z
  });
  it('puts a star on the meridian with the declination of the latitude at the zenith, and a rising one in the east', () => {
    expect(altitudeOf(horizon(5, 46.77, 75, 46.77))).toBeCloseTo(90, 5);
    const rising = horizon(11, 0, 75, 46.77); // hour angle -90: on the horizon, due east
    expect(altitudeOf(rising)).toBeCloseTo(0, 5);
    expect(rising[0]).toBeCloseTo(1, 5);
  });
  it('keeps the sidereal time in 0..360 and dims faint stars in towns and near the horizon', () => {
    const t = lst(new Date('2026-10-15T20:00:00Z'), 23.59);
    expect(t).toBeGreaterThanOrEqual(0);
    expect(t).toBeLessThan(360);
    expect(limitingMagnitude(0.02)).toBeCloseTo(6.4, 1);
    expect(limitingMagnitude(0.6)).toBeLessThan(3.5);
    expect(visibleMagnitude(2, 90)).toBeCloseTo(2, 2);
    expect(visibleMagnitude(2, 10)).toBeGreaterThan(2.9);
    expect(visibleMagnitude(2, -1)).toBe(Infinity);
  });
});
