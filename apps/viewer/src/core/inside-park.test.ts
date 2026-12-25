// The ways inside a park's footprint.
import { describe, expect, it } from 'vitest';
import { insidePark, insideShare, keepOutsidePark, polygonsOf, type ParkPolygon } from './inside-park';
import { buildLaneGraph, type CarRoad } from './car-lanes';
import { grow, withoutPark } from '../map/park-streets';
import { PARK_GROW, parkGrowAt } from './park-grow';

const LAT0 = 46.75858, LNG0 = 23.54099, M_LAT = 110540, M_LNG = 111320 * Math.cos((LAT0 * Math.PI) / 180);
const ll = (x: number, y: number): [number, number] => [LNG0 + x / M_LNG, LAT0 + y / M_LAT];
const toLocal = (lng: number, lat: number): [number, number] => [(lng - LNG0) * M_LNG, (lat - LAT0) * M_LAT];
// A car park 200 x 120 m, its south edge along a public road (y = 0).
const park: ParkPolygon[] = [[[ll(0, 0), ll(200, 0), ll(200, 120), ll(0, 120), ll(0, 0)]]];
const aisle: CarRoad = { cls: 'service', service: 'parking_aisle', coords: [ll(20, 40), ll(180, 40)] };
// A service way 95 % inside: 190 m in, 10 m out to the road north of the car park.
const drive: CarRoad = { cls: 'service', coords: [ll(100, 10), ll(100, 120), ll(100, 130)] };
const edgeRoad: CarRoad = { cls: 'secondary', coords: [ll(-50, 0), ll(250, 0)] };
// A minor street 95 % inside (an internal drive-through tagged as a street) and one crossing the corner (30 % inside).
const internalMinor: CarRoad = { cls: 'minor', coords: [ll(10, 60), ll(200, 60), ll(210, 60)] };
const crossing: CarRoad = { cls: 'minor', coords: [ll(140, -30), ll(140, 30), ll(140, 170)] };

describe('the ways inside the park', () => {
  it('reads the polygons of the hero GeoJSON (MultiPolygon)', () => {
    const fc = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: park } }] };
    expect(polygonsOf(fc)).toEqual(park);
  });

  it('measures the share inside, the edge road outside', () => {
    expect(insideShare(aisle.coords, park)).toBe(1);
    expect(insideShare(drive.coords, park)).toBeGreaterThan(0.9);
    expect(insideShare(drive.coords, park)).toBeLessThan(1);
    expect(insideShare(edgeRoad.coords, park)).toBe(0);
  });

  it('drops the aisle and the service way 95 % inside, keeps the public road along the edge', () => {
    expect(insidePark(aisle, park)).toBe(true);
    expect(insidePark(drive, park)).toBe(true);
    expect(insidePark(edgeRoad, park)).toBe(false);
    expect(insidePark(internalMinor, park)).toBe(true);
    expect(insidePark(crossing, park)).toBe(false);
    expect(keepOutsidePark([aisle, drive, edgeRoad, crossing], park)).toEqual([edgeRoad, crossing]);
    expect(keepOutsidePark([aisle, drive, edgeRoad], [])).toEqual([aisle, drive, edgeRoad]);
  });

  it('builds the cars\' lane graph without the ways inside the park', () => {
    const roads = [edgeRoad, internalMinor, crossing];
    const near = (lanes: { ll?: [number, number][] }[], y: number) => lanes.some((l) => (l.ll ?? []).some(([lng, lat]) => Math.abs(toLocal(lng, lat)[1] - y) < 0.5 && toLocal(lng, lat)[0] > 30 && toLocal(lng, lat)[0] < 130));
    const all = buildLaneGraph(roads, toLocal, () => 0);
    const kept = buildLaneGraph(roads, toLocal, () => 0, 0, 6000, park);
    expect(near(all, 60)).toBe(true);
    expect(near(kept, 60)).toBe(false);
    expect(near(kept, 0)).toBe(true);
    expect(kept.length).toBeGreaterThan(0);
    for (const l of kept) for (const j of l.next ?? []) expect(kept[j]).toBeDefined();
  });

  it('filters the basemap\'s lines with `within`, the layer\'s own filter kept', () => {
    const f = withoutPark(['==', ['get', 'class'], 'service'], park) as unknown as unknown[];
    expect(f[0]).toBe('all');
    expect(f[1]).toEqual(['==', ['get', 'class'], 'service']);
    expect(f[2]).toEqual(['!', ['within', { type: 'MultiPolygon', coordinates: park.map((poly) => poly.map((ring) => grow(ring as [number, number][], 25))) }]]);
    expect(withoutPark(undefined, park)).toEqual(['!', ['within', { type: 'MultiPolygon', coordinates: park.map((poly) => poly.map((ring) => grow(ring as [number, number][], 25))) }]]);
  });

  it('converts a legacy filter before adding `within`', async () => {
    const spec = await import('@maplibre/maplibre-gl-style-spec');
    const f = withoutPark(['==', 'class', 'service'], park, spec) as unknown as unknown[];
    expect(spec.expression.isExpressionFilter(f)).toBe(true);
    expect(spec.featureFilter(f as never, 'layers[0].filter').filter).toBeTypeOf('function');
  });

  it('passes the story\'s dropStreets through parkGrowAt', () => {
    const steps = [{ duration: 10, fx: { parkGrow: { ...PARK_GROW, enabled: true, state: 'hero' as const, dropStreets: true } } }];
    expect(parkGrowAt({ steps } as never, 1)?.dropStreets).toBe(true);
  });
});
