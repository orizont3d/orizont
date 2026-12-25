// Statistics for a picked or drawn area, the pipeline's method step by step.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { FeatureCollection, Polygon } from 'geojson';
import { areaKm2, areaStats, catSummary, inPolygon, roundHalfEven, unitResult, weightedMedian, type ServicesCells } from './area-stats';

describe('the pipeline arithmetic', () => {
  it('rounds half to even like Python', () => {
    expect(roundHalfEven(6.5)).toBe(6);
    expect(roundHalfEven(7.5)).toBe(8);
    expect(roundHalfEven(6.6)).toBe(7);
    expect(roundHalfEven(12345, -1)).toBe(12340);
    expect(roundHalfEven(12355, -1)).toBe(12360);
    expect(roundHalfEven(4115, -1)).toBe(4120);
  });

  it('takes the weighted median as numpy searchsorted does', () => {
    expect(weightedMedian([2, 10, 20], [1, 1, 1])).toBe(10);
    expect(weightedMedian([2, 10, 20], [1, 1, 10])).toBe(20);
    expect(weightedMedian([20, 2], [1, 1])).toBe(2);
    expect(weightedMedian([3], [0])).toBeNull();
  });

  it('summarises one category as the pipeline test does', () => {
    expect(catSummary('health', 3, 12345, [4.2, 6.6], [1000, 3000], 30)).toEqual({ cat: 'health', n: 3, per: 4120, walkMin: 7 });
    expect(catSummary('health', 0, 5000, [12, 14], [1000, 3000], 30)).toEqual({ cat: 'health', n: 0, per: null, walkMin: 14 });
    expect(catSummary('health', 2, null, [], [], 30)).toEqual({ cat: 'health', n: 2, per: null, walkMin: null });
    expect(catSummary('health', 1, 800, [Infinity, Infinity], [1000, 3000], 30).walkMin).toBeNull();
  });
});

describe('a drawn area', () => {
  const square: Polygon = { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]] };

  it('tells inside from outside, holes included', () => {
    expect(inPolygon(0.5, 0.5, square)).toBe(true);
    expect(inPolygon(1.5, 0.5, square)).toBe(false);
    const ring: Polygon = { type: 'Polygon', coordinates: [square.coordinates[0], [[0.4, 0.4], [0.6, 0.4], [0.6, 0.6], [0.4, 0.6], [0.4, 0.4]]] };
    expect(inPolygon(0.5, 0.5, ring)).toBe(false);
    expect(inPolygon(0.2, 0.2, ring)).toBe(true);
  });

  it('counts the places and the residents inside it', () => {
    const places: FeatureCollection = { type: 'FeatureCollection', features: [
      { type: 'Feature', geometry: { type: 'Point', coordinates: [0.5, 0.5] }, properties: { cat: 'health' } },
      { type: 'Feature', geometry: { type: 'Point', coordinates: [0.2, 0.7] }, properties: { cat: 'schools' } },
      { type: 'Feature', geometry: { type: 'Point', coordinates: [2, 2] }, properties: { cat: 'health' } },
    ] };
    const cells: ServicesCells = { cap_min: 30, lon: [0.1, 0.9, 3], lat: [0.1, 0.9, 3], pop: [1000.1, 3000.2, 50], health: [4.2, 6.6, 1], schools: [8, null, 1], culture: [null, null, null] };
    expect(areaStats(square, places, cells)).toEqual({ residents: 4000, rows: [
      { cat: 'health', n: 1, per: 4000, walkMin: 7 },
      { cat: 'schools', n: 1, per: 4000, walkMin: null },
      { cat: 'culture', n: 0, per: null, walkMin: null },
    ] });
  });

  it('has no residents where no cell falls inside', () => {
    const empty: ServicesCells = { cap_min: 30, lon: [], lat: [], pop: [], health: [], schools: [], culture: [] };
    expect(areaStats(square, { type: 'FeatureCollection', features: [] }, empty).residents).toBeNull();
  });

  it('measures a small area in km2', () => {
    // About 1 km x 1 km at Cluj's latitude.
    const km: Polygon = { type: 'Polygon', coordinates: [[[23.6, 46.77], [23.6131, 46.77], [23.6131, 46.779], [23.6, 46.779], [23.6, 46.77]]] };
    expect(areaKm2(km)).toBeCloseTo(1.0, 1);
  });
});

describe('a neighbourhood from the list', () => {
  it('reads the pipeline numbers as they are', () => {
    expect(unitResult({ residents_est: 830, health_n: 0, health_per: null, health_walk_min: 16, schools_n: 0, schools_per: null, schools_walk_min: 17, culture_n: 0, culture_per: null, culture_walk_min: null }))
      .toEqual({ residents: 830, rows: [{ cat: 'health', n: 0, per: null, walkMin: 16 }, { cat: 'schools', n: 0, per: null, walkMin: 17 }, { cat: 'culture', n: 0, per: null, walkMin: null }] });
    expect(unitResult({ trees: 3 })).toBeNull();
  });
});

// With the places' data built locally: a neighbourhood drawn as its own outline gives the pipeline's numbers.
for (const place of ['cluj-napoca', 'manhattan']) {
  const dir = new URL(`../../../../data/${place}/`, import.meta.url);
  const built = ['services-cells.json', 'services.geojson', 'subunits.geojson', 'subunits-stats.json'].every((f) => existsSync(new URL(f, dir)));
  describe.skipIf(!built)(`the drawn area matches the neighbourhood table (${place} data)`, () => {
    it('for every neighbourhood', () => {
      const read = (f: string) => JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
      const cells = read('services-cells.json'), places = read('services.geojson'), units = read('subunits.geojson'), stats = read('subunits-stats.json');
      for (const u of units.features) {
        expect(areaStats(u.geometry, places, cells), u.properties.id).toEqual(unitResult(stats.subunits[u.properties.id].metrics));
      }
    });
  });
}
