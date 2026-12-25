import { describe, expect, it } from 'vitest';
import { withDetail } from './detail-level';

const base = { bridges: { enabled: false }, helipads: { enabled: false }, streetLamps: { enabled: false }, furniture: false, crossings: false, shopFronts: { enabled: false } };

describe('one switch for the detail of a map', () => {
  it('adds nothing when schematic, the city details for city, and the street ones for street', () => {
    expect(withDetail({ ...base })).toEqual(base);
    const city = withDetail({ ...base, detail: 'city' as const });
    expect(city.bridges.enabled && city.helipads.enabled).toBe(true);
    expect(city.streetLamps.enabled || city.furniture).toBe(false);
    const street = withDetail({ ...base, detail: 'street' as const });
    expect(street.streetLamps.enabled && street.furniture && street.crossings && street.shopFronts.enabled).toBe(true);
  });

  it('never turns off a detail the look turned on itself', () => {
    expect(withDetail({ ...base, furniture: true }).furniture).toBe(true);
  });
});
