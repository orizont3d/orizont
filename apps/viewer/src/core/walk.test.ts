import { describe, expect, it } from 'vitest';
import { arrived, arrow, bearing, circle, locate, metres, nextStop, pointAt, readTour, type WalkTour } from './walk';

// A route running east along 46.77 N for ~300 m, then north for ~110 m.
const route: [number, number][] = [[23.59, 46.77], [23.5939, 46.77], [23.5939, 46.771]];
const fc: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [
  { type: 'Feature', properties: { kind: 'route', length: 407 }, geometry: { type: 'LineString', coordinates: route } },
  { type: 'Feature', properties: { kind: 'stop', id: 'n2', name: 'Bridge end', what: 'artwork', along: 350 }, geometry: { type: 'Point', coordinates: [23.594, 46.7704] } },
  { type: 'Feature', properties: { kind: 'stop', id: 'w1', name: 'Church', what: 'church', along: 100, wikidata: 'Q1' }, geometry: { type: 'Point', coordinates: [23.5913, 46.7701] } },
] };

describe('the walking tour', () => {
  const tour = readTour(fc) as WalkTour;

  it('reads the route and the stops in their order along it', () => {
    expect(tour.length).toBe(407);
    expect(tour.stops.map((s) => s.name)).toEqual(['Church', 'Bridge end']);
    expect(tour.stops[0].wikidata).toBe('Q1');
    expect(readTour({ type: 'FeatureCollection', features: [] })).toBeNull();
  });

  it('places a position along the route and says how far off it is', () => {
    const { along, off } = locate(route, [23.5913, 46.7702]);
    expect(along).toBeGreaterThan(95);
    expect(along).toBeLessThan(105);
    expect(off).toBeGreaterThan(20);
    expect(off).toBeLessThan(25);
  });

  it('gives the next stop ahead in metres and walking minutes, skipping the visited', () => {
    expect(nextStop(tour, 0)).toMatchObject({ stop: { name: 'Church' }, m: 100, min: 1 });
    expect(nextStop(tour, 120)).toMatchObject({ stop: { name: 'Church' }, m: 0 });
    expect(nextStop(tour, 120, new Set(['w1']))).toMatchObject({ stop: { name: 'Bridge end' }, m: 230, min: 3 });
    expect(nextStop(tour, 400)).toBeNull();
  });

  it('arrives within 25 m, or within a poor fix up to 50 m', () => {
    const church = tour.stops[0];
    expect(arrived(church, [23.5913, 46.7702])).toBe(true);
    expect(arrived(church, [23.5913, 46.7705])).toBe(false);
    expect(arrived(church, [23.5913, 46.7705], 45)).toBe(true);
    expect(arrived(church, [23.5913, 46.771], 500)).toBe(false);
  });

  it('walks the route for the simulation, heading along each leg', () => {
    const east = pointAt(route, 150);
    expect(metres(east.at, [23.59, 46.77])).toBeCloseTo(150, 0);
    expect(east.heading).toBeCloseTo(90, 0);
    expect(pointAt(route, 350).heading).toBeCloseTo(0, 0);
    expect(pointAt(route, 9999).at).toEqual(route[2]);
  });

  it('draws the accuracy circle and an arrow pointing the heading', () => {
    const ring = circle([23.59, 46.77], 30);
    expect(ring[0]).toEqual(ring[ring.length - 1]);
    for (const p of ring) expect(metres([23.59, 46.77], p)).toBeCloseTo(30, 0);
    const tip = arrow([23.59, 46.77], 90)[0];
    expect(bearing([23.59, 46.77], tip)).toBeCloseTo(90, 0);
  });
});
