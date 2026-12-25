// The shared cases (schemas/public-position.vectors.json, also checked by the Python twin), the K_MIN and delay
// rules, nulls, determinism, the one flag (audience), shared projects and the guard.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { latLngToCell } from '../vendor/h3-js';
import {
  PERSON_LINKED, PUBLIC_POSITION, aggregatePoints, guardProblems, isPersonLayer, publicCells, publicLayer, publicProjectDocument,
  withheldForTime, type PersonPoint,
} from './public-position';

const here = dirname(fileURLToPath(import.meta.url));
const V = JSON.parse(readFileSync(resolve(here, '../../../../schemas/public-position.vectors.json'), 'utf8')) as {
  now: string; res: number; kMin: number; delayMinutes: number; cellOf: { lat: number; lng: number; cell: string }[]; points: PersonPoint[];
  expected: Record<'historical' | 'live', { cells: { h3: string; n: number; points: number; by?: Record<string, number | null> }[]; stats: Record<string, number> }>;
};
const NOW = Date.parse(V.now);
const slim = (fc: ReturnType<typeof aggregatePoints>) => fc.features.map((f) => ({ h3: f.properties.h3, n: f.properties.n, points: f.properties.points, ...(f.properties.by ? { by: f.properties.by } : {}) }));

describe('public position', () => {
  it('uses resolution 9, k 5 and one hour, as the vectors say', () => {
    expect([PUBLIC_POSITION.res, PUBLIC_POSITION.kMin, PUBLIC_POSITION.delayMs / 60e3]).toEqual([V.res, V.kMin, V.delayMinutes]);
  });
  it('runs on the vendored h3-js 4.1.0 file, unchanged', () => {
    const sha = createHash('sha256').update(readFileSync(resolve(here, '../vendor/h3-js/h3-js.es.js'))).digest('hex');
    expect(sha).toBe('bcf736c523f78c0e6edd0639143f9273823d714ca4a6dd639934a2f35a4b342b');
  });
  it('finds the same cells as the vectors', () => {
    for (const c of V.cellOf) expect(latLngToCell(c.lat, c.lng, V.res)).toBe(c.cell);
  });
  it('aggregates the shared cases: historical and live', () => {
    const h = aggregatePoints(V.points, { nowMs: NOW });
    expect(slim(h)).toEqual(V.expected.historical.cells); expect(h.stats).toEqual(V.expected.historical.stats);
    const l = aggregatePoints(V.points, { nowMs: NOW, live: true });
    expect(slim(l)).toEqual(V.expected.live.cells); expect(l.stats).toEqual(V.expected.live.stats);
  });
  it('is deterministic: the same cells whatever the input order', () => {
    const a = aggregatePoints(V.points, { nowMs: NOW }), b = aggregatePoints([...V.points].reverse(), { nowMs: NOW });
    expect(JSON.stringify(b.features)).toBe(JSON.stringify(a.features));
  });
  it('never turns a null into a 0: no cell for a missing position, no 0 cell, a small group is null', () => {
    const h = aggregatePoints(V.points, { nowMs: NOW });
    expect(h.features.every((f) => f.properties.n >= 5)).toBe(true);
    expect(h.features.find((f) => f.properties.by)?.properties.by?.insects).toBeNull();
    expect(aggregatePoints([{ lng: 23.58, lat: 46.77, weight: null }, { lng: 23.58, lat: 46.77, weight: 0 }], { nowMs: NOW, kMin: 1 }).features.map((f) => f.properties.n)).toEqual([1]);
    expect(aggregatePoints([{ lng: 0, lat: Number.NaN }], { nowMs: NOW, kMin: 1 }).features).toEqual([]);
  });
  it('withholds a point newer than one hour, or dated in the future; keeps it from the 60th minute on', () => {
    expect(withheldForTime('2026-11-21T11:00:01Z', NOW, false)).toBe('fresh');
    expect(withheldForTime('2026-11-21T11:00:00Z', NOW, false)).toBeNull();
    expect(withheldForTime('2026-11-21T13:00:00Z', NOW, false)).toBe('fresh');
    expect(withheldForTime(null, NOW, true)).toBe('no-time'); expect(withheldForTime('not a date', NOW, true)).toBe('no-time');
    expect(withheldForTime(null, NOW, false)).toBeNull();
  });
  it('outputs closed polygons on the cells, no point', () => {
    for (const f of aggregatePoints(V.points, { nowMs: NOW }).features) {
      const ring = f.geometry.coordinates[0];
      expect(f.geometry.type).toBe('Polygon'); expect(ring.length).toBe(7); expect(ring[0]).toEqual(ring[6]);
    }
  });
  it('k counts weights for a pre-counted grid when asked', () => {
    const one = [{ lng: 23.5899, lat: 46.7695, weight: 7 }];
    expect(aggregatePoints(one, { nowMs: NOW }).features).toEqual([]);
    expect(aggregatePoints(one, { nowMs: NOW, kOn: 'weight' }).features[0].properties.n).toBe(7);
  });
});

describe('the one flag: the audience', () => {
  const pts = { type: 'FeatureCollection', features: V.points.filter((p) => p.lat != null).map((p) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [p.lng, p.lat] }, properties: { n: 1 } })) };
  it('the team sees the exact points; the public sees cells', () => {
    expect(publicLayer('species-ebird.geojson', pts, 'team', NOW)).toBe(pts);
    const pub = publicLayer('species-ebird.geojson', pts, 'public', NOW);
    expect(pub.features!.every((f) => f.geometry?.type === 'Polygon')).toBe(true);
    expect(guardProblems('species-ebird.geojson', pts).length).toBeGreaterThan(0);
    expect(guardProblems('species-ebird.geojson', pub)).toEqual([]);
  });
  it('drops the already aggregated cells under 5', () => {
    const hex = { type: 'FeatureCollection', features: [{ properties: { id: '881e0b3815fffff', n: 4 } }, { properties: { id: '881e0b3817fffff', n: 12 } }, { properties: { id: 'x', n: null } }] };
    expect(publicCells(hex).features.map((f) => f.properties!.n)).toEqual([12]);
  });
  it('withholds person-linked tiles from the public', () => {
    expect(publicLayer('noise-reports.pmtiles', { type: 'FeatureCollection', features: [] }, 'public', NOW).withheld).toBeTruthy();
    expect(Object.keys(PERSON_LINKED)).toContain('noise-reports.pmtiles');
  });
});

describe('a project shared by link or public', () => {
  const field = (lng: number, lat: number, t: string) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [lng, lat] }, properties: { species: 'Tilia', _author: 'u1', _collected_at: t } });
  const doc = {
    format: 'od-project', version: 1, title: 'Trees', place: 'cluj-napoca',
    layers: [
      { id: 'mine', kind: 'field', data: { type: 'FeatureCollection', features: [...Array(6)].map(() => field(23.5899, 46.7695, '2026-11-20T08:00:00Z')).concat([field(23.6, 46.78, '2026-11-20T08:00:00Z')]) } },
      { id: 'osm', data: { type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [23.59, 46.77] }, properties: { name: 'fountain' } }] } },
    ],
    annotations: [{ text: 'my note', at: [23.59, 46.77] }, { text: 'where I stood', personLinked: true }],
    steps: [],
  };
  it('turns the field layer into cells, keeps the rest, leaves the input untouched', () => {
    const before = JSON.stringify(doc);
    const pub = publicProjectDocument(doc, NOW);
    expect(JSON.stringify(doc)).toBe(before);
    const f = pub.layers[0].data.features as unknown as { geometry: { type: string }; properties: { n: number } }[];
    expect(f.map((x) => [x.geometry.type, x.properties.n])).toEqual([['Polygon', 6]]);
    expect(pub.layers[1]).toBe(doc.layers[1]);
    expect(pub.annotations).toEqual([doc.annotations[0]]);
    expect(publicProjectDocument(doc, NOW, 'team')).toBe(doc);
    expect(guardProblems('doc', doc.layers[0].data).length).toBeGreaterThan(0);
    expect(guardProblems('doc', pub.layers[0].data as never)).toEqual([]);
  });
  it('knows a person-linked layer by its flag, its kind or a person key', () => {
    expect(isPersonLayer({ personLinked: true })).toBe(true);
    expect(isPersonLayer({ source: { kind: 'field' } })).toBe(true);
    expect(isPersonLayer({ data: { type: 'FeatureCollection', features: [{ properties: { recordedBy: 'x' } }] } })).toBe(true);
    expect(isPersonLayer({ data: { type: 'FeatureCollection', features: [{ properties: { name: 'x' } }] } })).toBe(false);
  });
  it('withholds the last hour of a live layer', () => {
    const live = { layers: [{ kind: 'field', data: { type: 'FeatureCollection', live: true, features: [...Array(5)].map(() => field(23.5899, 46.7695, '2026-11-21T11:30:00Z')) } }] };
    expect((publicProjectDocument(live, NOW).layers[0].data as { features: unknown[] }).features).toEqual([]);
  });
});
