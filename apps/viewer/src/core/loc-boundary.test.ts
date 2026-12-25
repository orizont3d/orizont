import { describe, expect, it } from 'vitest';
import { CIRCLE_RADIUS_M, circlePolygon, locBoundary, polygonContains, type DivisionFeature } from './loc-boundary';

const square = (x0: number, y0: number, x1: number, y1: number) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]] as [number, number][][];
const feat = (id: string, name: string, subtype: string, poly: [number, number][][]): DivisionFeature => ({ type: 'Feature', geometry: { type: 'Polygon', coordinates: poly }, properties: { id, name, subtype } });

const country = feat('c', 'România', 'country', square(20, 43, 30, 49));
const region = feat('r', 'Cluj', 'region', square(22.5, 46.2, 24.3, 47.3));
const uat = feat('u', 'Cluj-Napoca', 'county', square(23.4, 46.7, 23.7, 46.85));
const locality = feat('l', 'Cluj-Napoca', 'locality', square(23.5, 46.72, 23.65, 46.82));

describe('loc-boundary: the real boundary, else the named circle', () => {
  it('takes the smallest admin division holding the point', () => {
    const b = locBoundary([23.59, 46.77], [country, region, uat, locality], null, 'en');
    expect(b.kind).toBe('admin');
    if (b.kind !== 'admin') return;
    expect(b).toMatchObject({ id: 'l', name: 'Cluj-Napoca', subtype: 'locality', label: 'Cluj-Napoca, locality (Overture divisions)', filter: ['==', ['get', 'id'], 'l'] });
  });

  it('falls to the next level when the point is outside the locality, and keeps tile parts of one division', () => {
    const half1 = feat('u', 'Cluj-Napoca', 'county', square(23.4, 46.7, 23.55, 46.85));
    const half2 = feat('u', 'Cluj-Napoca', 'county', square(23.55, 46.7, 23.7, 46.85));
    const b = locBoundary([23.68, 46.71], [country, region, half1, half2, locality], null, 'ro');
    expect(b.kind === 'admin' && b.id).toBe('u');
    expect(b.kind === 'admin' && b.geometry.coordinates).toHaveLength(2);
    expect(b.label).toBe('Cluj-Napoca, unitate administrativă (Overture divisions)');
  });

  it('a point with no admin polygon (or only a region / country) gets the 2 km circle, named', () => {
    const b = locBoundary([24.0, 47.0], [country, region], { name: 'Dej', distanceKm: 9.4 }, 'en');
    expect(b.kind).toBe('circle');
    if (b.kind !== 'circle') return;
    expect(b).toMatchObject({ name: 'Dej', radiusM: 2000, center: [24.0, 47.0], label: 'Area within 2 km of the point near Dej (not an administrative boundary)' });
    expect(b.geometry.coordinates[0]).toHaveLength(65);
    expect(locBoundary([24.0, 47.0], [], { name: 'Dej' }, 'ro').label).toBe('Zona de 2 km din jurul punctului de lângă Dej (nu e o limită administrativă)');
  });

  it('with no place nearby the circle is named by its coordinates', () => {
    const b = locBoundary([-30.5, -12.25], [], null, 'en');
    expect(b).toMatchObject({ kind: 'circle', name: null, label: 'Area within 2 km of the point 12.2500° S, 30.5000° W (not an administrative boundary)' });
  });

  it('ignores features without an id or a name, of non-admin kinds, and respects holes', () => {
    const hood = feat('h', 'Mărăști', 'neighborhood', square(23.58, 46.76, 23.6, 46.78));
    const noName = feat('x', '', 'locality', square(23.5, 46.72, 23.65, 46.82));
    const holed = feat('d', 'Donut', 'locality', [...square(0, 0, 10, 10), ...square(4, 4, 6, 6).map((r) => [...r].reverse())]);
    expect(locBoundary([23.59, 46.77], [hood, noName], null, 'en').kind).toBe('circle');
    expect(polygonContains([5, 5], holed.geometry.coordinates as [number, number][][])).toBe(false);
    expect(polygonContains([2, 2], holed.geometry.coordinates as [number, number][][])).toBe(true);
  });

  it('the circle is 2 km on the ground', () => {
    const ring = circlePolygon([23.59, 46.77]);
    const R = 6371008.8, toRad = Math.PI / 180;
    for (const [lon, lat] of ring.slice(0, -1)) {
      const a = Math.sin(((lat - 46.77) * toRad) / 2) ** 2 + Math.cos(46.77 * toRad) * Math.cos(lat * toRad) * Math.sin(((lon - 23.59) * toRad) / 2) ** 2;
      expect(Math.abs(2 * R * Math.asin(Math.sqrt(a)) - CIRCLE_RADIUS_M)).toBeLessThan(1);
    }
    expect(ring[0]).toEqual(ring[ring.length - 1]);
  });
});
