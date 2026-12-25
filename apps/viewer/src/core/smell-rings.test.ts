import { describe, expect, it } from 'vitest';
import { ringsOf, smellRings, type Source } from './smell-rings';

const bakery: Source = { lng: 23.59, lat: 46.77, family: 'bread', intensity: 3, how: 'mapped' };

describe('smell isochrones', () => {
  it('draws as many rings as the intensity, circles without wind', () => {
    const r = ringsOf(bakery, null);
    expect(r).toHaveLength(3);
    const ring = r[0].geometry.coordinates[0];
    const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
    expect((Math.max(...xs) + Math.min(...xs)) / 2).toBeCloseTo(23.59, 5);
    expect((Math.max(...ys) + Math.min(...ys)) / 2).toBeCloseTo(46.77, 5);
  });

  it('stretches and pushes the rings downwind', () => {
    // A west wind (from 270) carries the smell east.
    const r = ringsOf(bakery, { kmh: 18, from: 270 })[2].geometry.coordinates[0];
    const xs = r.map((p) => p[0]);
    expect((Math.max(...xs) + Math.min(...xs)) / 2).toBeGreaterThan(23.59);
    const ys = r.map((p) => p[1]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan((Math.max(...ys) - Math.min(...ys)) * 1.4);
  });

  it('keeps the flowers to their months and each profile to its sources', () => {
    const cherry: Source = { lng: 23.6, lat: 46.77, family: 'flowers', intensity: 2, how: 'observed', months: [3, 4], tier: 'A' };
    const linden: Source = { lng: 23.6, lat: 46.77, family: 'flowers', intensity: 2, how: 'observed', months: [6], tier: 'B' };
    const drawn: Source = { ...linden, tier: 'A', how: 'illustrative', profile: 'commercial' };
    expect(smellRings([cherry], null, 4, 'public').features).toHaveLength(2);
    expect(smellRings([cherry], null, 11, 'public').features).toHaveLength(0);
    expect(smellRings([linden, drawn], null, 6, 'public').features).toHaveLength(2);
    expect(smellRings([linden, drawn], null, 6, 'commercial').features.every((f) => f.properties?.how === 'illustrative')).toBe(true);
  });
});
