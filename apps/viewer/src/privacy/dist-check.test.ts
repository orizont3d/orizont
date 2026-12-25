// The published files of the layers that carry people must hold H3 cells of the schema's resolution, with at
// least k points; a point more precise than the cell fails the check.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { cellToLatLng, latLngToCell } from '../vendor/h3-js';
import { cellRing } from './public-position';
import { distPositionProblems, isPositionCandidate, type PositionVectors } from './dist-check';

const here = dirname(fileURLToPath(import.meta.url));
const V = JSON.parse(readFileSync(resolve(here, '../../../../schemas/public-position.vectors.json'), 'utf8')) as PositionVectors & { cellOf: { lat: number; lng: number; cell: string }[] };
const [first] = V.cellOf;
const fc = (features: unknown[]) => JSON.stringify({ type: 'FeatureCollection', features });
const cell = (h3: string, n: number) => ({ type: 'Feature', id: h3, geometry: { type: 'Polygon', coordinates: [cellRing(h3)] }, properties: { h3, n } });
const point = (lng: number, lat: number, props: Record<string, unknown>) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [lng, lat] }, properties: props });

describe('the public dist check of person-linked positions', () => {
  it('fails on a person-linked point more precise than the cell', () => {
    const r = distPositionProblems([{ path: 'data/cluj-napoca/species-ebird.geojson', text: fc([point(first.lng, first.lat, { n: 9 })]) }], V);
    expect(r.problems.join('\n')).toMatch(/species-ebird\.geojson#0: person-linked Point at point precision/);
  });

  it('fails on a point with a person key in any published GeoJSON, whatever its name', () => {
    const r = distPositionProblems([{ path: 'fixtures/x.geojson', text: fc([point(first.lng, first.lat, { recordedBy: 'someone', n: 9 })]) }], V);
    expect(r.problems.some((p) => p.includes('x.geojson#0'))).toBe(true);
  });

  it('fails on a cell finer than the schema resolution, or under k', () => {
    const fine = distPositionProblems([{ path: 'species-hex.geojson', text: fc([cell(latLngToCell(first.lat, first.lng, V.res + 1), 9)]) }], V);
    expect(fine.problems.join('\n')).toMatch(/not an H3 cell of resolution 9 or coarser/);
    const few = distPositionProblems([{ path: 'species-hex.geojson', text: fc([cell(first.cell, V.kMin - 1)]) }], V);
    expect(few.problems.join('\n')).toMatch(/count under 5/);
  });

  it('fails on a person-linked tile set, and reads GeoJSON lines', () => {
    expect(distPositionProblems([{ path: 'a/noise-reports.pmtiles', text: '' }], V).problems).toEqual(['a/noise-reports.pmtiles: noise-reports.pmtiles: person-linked tiles cannot be public']);
    const lines = [JSON.stringify(point(first.lng, first.lat, { n: 9 }))].join('\n');
    expect(distPositionProblems([{ path: 'noise-reports.geojsonl', text: lines }], V).problems).toHaveLength(1);
  });

  it('passes the same layer rounded to the schema cells (polygon, or the cell centre named by its id)', () => {
    const [lat, lng] = cellToLatLng(first.cell);
    const r = distPositionProblems([
      { path: 'data/cluj-napoca/species-ebird.geojson', text: fc([cell(first.cell, V.kMin)]) },
      { path: 'species-hex-a.geojson', text: fc([point(lng, lat, { n: V.kMin, h3: first.cell })]) },
      { path: 'geo/central-park.geojson', text: fc([point(-73.96, 40.78, { name: 'a park' })]) },
      { path: 'ride.gpx', text: '<gpx/>' },
    ], V);
    expect(r.problems).toEqual([]);
    expect(r.personLinked).toEqual(['data/cluj-napoca/species-ebird.geojson', 'ride.gpx', 'species-hex-a.geojson']);
  });

  it('refuses to pass when the app rule and the schema vectors disagree', () => {
    expect(distPositionProblems([], { ...V, res: 10 }).problems[0]).toMatch(/schema vectors say res 10/);
  });

  it('runs in check:public, on dist-public', () => {
    const pkg = JSON.parse(readFileSync(resolve(here, '../../package.json'), 'utf8')) as { scripts: Record<string, string> };
    expect(pkg.scripts['check:public']).toContain('scripts/check-public-position.mts dist-public');
  });

  it('picks the published files that can carry positions', () => {
    expect(['a.geojson', 'b.geojsonl', 'c.json', 'noise-reports.pmtiles', 'ride.gpx', 'x.js', 'y.png', 'other.pmtiles'].filter(isPositionCandidate))
      .toEqual(['a.geojson', 'b.geojsonl', 'c.json', 'noise-reports.pmtiles', 'ride.gpx']);
  });
});
