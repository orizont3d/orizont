import { describe, expect, it } from 'vitest';
import { CITY_TREES, circlePolygon, cityTreeLayers } from './city-trees';
import { inPolygon, streetTreesAlong, streetTreesLook, type RealTree } from '../core/ez-trees';

const c: [number, number] = [23.5405, 46.7578], kx = 111320 * Math.cos((c[1] * Math.PI) / 180), M_LAT = 110540;
const ll = (x: number, y: number): [number, number] => [c[0] + x / kx, c[1] + y / M_LAT];
const d = (p: { lng: number; lat: number }) => Math.hypot((p.lng - c[0]) * kx, (p.lat - c[1]) * M_LAT);

describe('every tree the data has, city-wide (fx.cityTrees)', () => {
  it('two circle layers on the real sources, light green by day, muted at night, never under minPx', () => {
    const day = cityTreeLayers(CITY_TREES, false, { osm: 'cj/trees', canopy: 'cj/trees-canopy' }, 46.77);
    expect(day.map((l) => (l as { source: string }).source)).toEqual(['cj/trees-canopy', 'cj/trees']);
    expect(day.every((l) => l.type === 'circle' && (l as { 'source-layer': string })['source-layer'] === 'trees' && !(l as { filter?: unknown }).filter)).toBe(true);
    const paint = (l: unknown) => (l as { paint: Record<string, unknown> }).paint;
    expect(paint(day[0])['circle-color']).toBe(CITY_TREES.color);
    const night = cityTreeLayers(CITY_TREES, true, { osm: 'cj/trees' }, 46.77);
    expect(night.length).toBe(1);
    expect(paint(night[0])['circle-color']).toBe(CITY_TREES.nightColor);
    expect(JSON.stringify(paint(day[0])['circle-radius'])).toContain(`"max",${CITY_TREES.minPx}`);
  });

  it('gives way only inside the 3D trees\' circle, where the same real points are 3D trees: none drawn by neither', () => {
    const radius = 320, poly = circlePolygon(c, radius);
    const [layer] = cityTreeLayers(CITY_TREES, false, { canopy: 's' }, c[1], { centre: c, radius });
    expect(JSON.stringify((layer as { filter: unknown }).filter)).toContain('within');
    // real points around the circle's edge: each is either outside the discs' hole or inside the 3D layer's radius
    const real: RealTree[] = [];
    for (let i = 0; i < 400; i++) { const a = i * 2.39996, r = 300 + (i % 40); const [lng, lat] = ll(Math.cos(a) * r, Math.sin(a) * r); real.push({ lng, lat, kind: i % 2 ? 'osm' : 'canopy' }); }
    const three = streetTreesAlong([], { ...streetTreesLook({}), centre: c, radius }, [], { real });
    for (const t of real) {
      const discs = !inPolygon([t.lng, t.lat], poly.coordinates as [number, number][][]);
      const in3d = three.some((p) => p.lng === t.lng && p.lat === t.lat && p.real === t.kind);
      expect(discs || in3d).toBe(true);
    }
  });

  it('uses every real point in the frame before any illustrative one', () => {
    const real: RealTree[] = [];
    for (let i = 0; i < 60; i++) { const [lng, lat] = ll(((i * 37) % 200) - 100, ((i * 53) % 200) - 100); real.push({ lng, lat, kind: i % 3 ? 'canopy' : 'osm' }); }
    const look = { ...streetTreesLook({}), centre: c, radius: 300, spacing: 11, side: 7, max: 5, gap: 5 };
    const lines = [[ll(-150, 0), ll(150, 0)], [ll(0, -150), ll(0, 150)]];
    const out = streetTreesAlong(lines, look, [], { real });
    // every real point, first, never thinned (max 5 caps only the illustrative rows)
    expect(out.slice(0, real.length).map((t) => [t.lng, t.lat])).toEqual(real.map((t) => [t.lng, t.lat]));
    expect(out.slice(0, real.length).every((t) => t.real)).toBe(true);
    const ill = out.slice(real.length);
    expect(ill.every((t) => !t.real)).toBe(true);
    expect(ill.length).toBeLessThanOrEqual(5);
    // an illustrative tree only where there is no data point within `gap`
    for (const t of ill) for (const r of real) expect(Math.hypot((t.lng - r.lng) * kx, (t.lat - r.lat) * M_LAT)).toBeGreaterThanOrEqual(5);
    expect(d(out[0])).toBeLessThan(300);
  });
});

// No single object under OBJECT_MIN_ZOOM; the woods are areas at the city's scale.
import { OBJECT_MIN_ZOOM } from '../core/detail-level';
import { CITY_TREES as LOOK, cityTreeLayers as layersOf } from './city-trees';
describe('no single tree at the city scale', () => {
  it('draws the mapped and modelled trees only from OBJECT_MIN_ZOOM', () => {
    const ls = layersOf(LOOK, false, { osm: 'trees', canopy: 'trees-canopy' }, 46.77);
    expect(ls.length).toBe(2);
    for (const l of ls) expect((l as { minzoom?: number }).minzoom ?? 0).toBeGreaterThanOrEqual(OBJECT_MIN_ZOOM);
    expect(OBJECT_MIN_ZOOM).toBeGreaterThanOrEqual(15);
  });
});
