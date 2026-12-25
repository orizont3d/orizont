import { describe, expect, it } from 'vitest';
import type { FeatureCollection } from 'geojson';
import { chipText, unitAt } from './travel-chip';

const units: FeatureCollection = { type: 'FeatureCollection', features: [
  { type: 'Feature', properties: { name: 'Centru' }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]] } },
] };

describe('the travel chip', () => {
  it('finds the neighbourhood, or none', () => {
    expect(unitAt(units, 0.5, 0.5)).toBe('Centru');
    expect(unitAt(units, 2, 2)).toBeNull();
    expect(unitAt(null, 0.5, 0.5)).toBeNull();
  });
  it('reads street, neighbourhood and speed for the car', () => {
    expect(chipText({ kind: 'car', street: 'Strada Memorandumului', area: 'Centru', kmh: 41.6, agl: 0 }, 'ro')).toBe('Strada Memorandumului · Centru · 42 km/h');
  });
  it('leaves out what is unknown and gives the plane its height', () => {
    expect(chipText({ kind: 'car', street: null, area: null, kmh: 0, agl: 0 }, 'en')).toBe('0 km/h');
    expect(chipText({ kind: 'plane', street: 'ignored', area: 'Grigorescu', kmh: 180, agl: 321.4 }, 'en')).toBe('Grigorescu · 180 km/h · 321 m above the ground');
    expect(chipText({ kind: 'plane', street: null, area: null, kmh: 180, agl: 40 }, 'ro')).toBe('180 km/h · la 40 m deasupra solului');
  });
  it('reads the street for the bicycle too', () => {
    expect(chipText({ kind: 'bike', street: 'Pista Somesului', area: null, kmh: 17.6, agl: null }, 'ro')).toBe('Pista Somesului · 18 km/h');
  });
});
