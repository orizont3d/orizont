import { describe, expect, it } from 'vitest';
import { equatorial, heliocentric, separation } from './planets';

describe('planets from the JPL approximate elements', () => {
  it('keeps the Earth about 1 au from the Sun', () => {
    const r = Math.hypot(...heliocentric('earth', new Date('2026-10-15T12:00:00Z')));
    expect(r).toBeGreaterThan(0.98);
    expect(r).toBeLessThan(1.02);
  });
  it('gives the Sun its known declination at the solstices, the equinox and mid-October', () => {
    const dec = (iso: string) => equatorial('sun', new Date(iso)).dec;
    expect(dec('2026-06-21T08:24:00Z')).toBeCloseTo(23.44, 1);
    expect(dec('2026-12-21T20:50:00Z')).toBeCloseTo(-23.44, 1);
    expect(Math.abs(dec('2026-03-20T14:46:00Z'))).toBeLessThan(0.2);
    expect(dec('2026-10-15T12:00:00Z')).toBeCloseTo(-8.5, 0);
  });
  it('finds the great conjunction of Jupiter and Saturn', () => {
    const d = new Date('2020-12-21T18:00:00Z');
    expect(separation(equatorial('jupiter', d), equatorial('saturn', d))).toBeLessThan(0.3);
    const later = new Date('2021-03-21T18:00:00Z');
    expect(separation(equatorial('jupiter', later), equatorial('saturn', later))).toBeGreaterThan(3);
  });
  it('brings Mars close at the 2020 opposition', () => {
    const near = equatorial('mars', new Date('2020-10-06T14:00:00Z')).dist;
    expect(near).toBeGreaterThan(0.40);
    expect(near).toBeLessThan(0.43);
  });
  it('keeps Venus and Mercury close to the Sun', () => {
    for (let k = 0; k < 24; k++) {
      const d = new Date(Date.UTC(2026, k, 1));
      const sun = equatorial('sun', d);
      expect(separation(equatorial('venus', d), sun)).toBeLessThan(48);
      expect(separation(equatorial('mercury', d), sun)).toBeLessThan(28.5);
    }
  });
});
