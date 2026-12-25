import { describe, expect, it } from 'vitest';
import { allInDisc, buildingInDisc, discClause, discWithin, clipLineToDisc, clipRingToDisc, discFromFx, geometryInDisc, inDisc, setDisc, discOf, withoutDistance, type Disc } from './disc-clip';
import { maquetteInDisc } from '../three/maquettes';
import { pavedInDisc } from '../three/paving-layer';

// St Michael's, 300 m.
const D: Disc = { centre: [23.58955, 46.76995], radius: 300 };
const kx = 111320 * Math.cos((D.centre[1] * Math.PI) / 180), ky = 110574;
const at = (east: number, north: number): [number, number] => [D.centre[0] + east / kx, D.centre[1] + north / ky];
const dist = ([lng, lat]: [number, number]) => Math.hypot((lng - D.centre[0]) * kx, (lat - D.centre[1]) * ky);
const square = (e: number, n: number, s = 10): [number, number][] => [at(e, n), at(e + s, n), at(e + s, n + s), at(e, n + s), at(e, n)];

describe('disc-clip (only the globe)', () => {
  it('reads the disc from fx only with onlyGlobe', () => {
    expect(discFromFx({ glassDome: { enabled: true, onlyGlobe: true, centre: D.centre, radius: 300 } })).toEqual(D);
    expect(discFromFx({ glassDome: { enabled: true, onlyGlobe: false, centre: D.centre, radius: 300 } })).toBeNull();
    expect(discFromFx({ glassDome: { enabled: false, onlyGlobe: true, centre: D.centre, radius: 300 } })).toBeNull();
    const m = {};
    setDisc(m, D); expect(discOf(m)).toEqual(D); setDisc(m, null); expect(discOf(m)).toBeNull();
  });

  it('points and whole geometries', () => {
    expect(inDisc(D, ...at(0, 299))).toBe(true);
    expect(inDisc(D, ...at(0, 301))).toBe(false);
    expect(inDisc(null, ...at(0, 5000))).toBe(true);
    expect(geometryInDisc(D, { type: 'Polygon', coordinates: [square(280, 0, 30)] })).toBe(false);
    expect(geometryInDisc(D, { type: 'Polygon', coordinates: [square(100, 0, 30)] })).toBe(true);
  });

  it('volumes / roofs: a building straddling the circle or beyond it is not kept', () => {
    const buildings = [square(0, 0), square(250, 0), square(295, 0), square(400, 400), square(-310, 0)];
    const kept = buildings.filter((r) => buildingInDisc(D, [[r]]));
    expect(kept.length).toBe(2);
    for (const r of kept) for (const p of r) expect(dist(p)).toBeLessThanOrEqual(300);
  });

  it('maquettes: only those wholly inside (rings and round volumes)', () => {
    const vol = (ring: [number, number][]) => ({ ring, base: 0, top: 10, roof: 'flat' }) as never;
    const inside = { volumes: [vol(square(10, 10))] }, outside = { volumes: [vol(square(500, 0))] };
    const round = (e: number, r: number) => ({ volumes: [{ centre: at(e, 0), radius: r, base: 0, top: 5, roof: 'flat' } as never] });
    expect(maquetteInDisc(inside, D)).toBe(true);
    expect(maquetteInDisc(outside, D)).toBe(false);
    expect(maquetteInDisc(round(290, 20), D)).toBe(false);
    expect(maquetteInDisc(round(200, 20), D)).toBe(true);
    expect(maquetteInDisc(outside, null)).toBe(true);
  });

  it('street surface: a way crossing the disc is cut at the circle, one beyond it goes', () => {
    const across = [at(-600, 20), at(600, 20)];
    const parts = clipLineToDisc(D, across);
    expect(parts.length).toBe(1);
    for (const p of parts[0]) expect(dist(p)).toBeLessThanOrEqual(300.01);
    expect(dist(parts[0][0])).toBeGreaterThan(299);
    expect(clipLineToDisc(D, [at(400, 0), at(400, 300)])).toEqual([]);
    // in, out, in again: two stretches
    expect(clipLineToDisc(D, [at(-100, 0), at(0, 500), at(100, 0)]).length).toBe(2);
    expect(allInDisc(D, clipLineToDisc(D, [at(-100, 0), at(100, 0)])[0])).toBe(true);
  });

  it('paving: rings cut to the circle, an area beyond it goes', () => {
    const big = { kind: 'sett' as const, rings: [square(-400, -400, 800)] };
    const far = { kind: 'slabs' as const, rings: [square(500, 500)] };
    const out = pavedInDisc([big, far], D);
    expect(out.length).toBe(1);
    for (const p of out[0].rings[0]) expect(dist(p)).toBeLessThanOrEqual(300.01);
    expect(clipRingToDisc(D, square(500, 500))).toBeNull();
  });

  it('points layers (furniture, lamps, crossings, shops): the same inDisc keeps none beyond the radius', () => {
    const pts = Array.from({ length: 200 }, (_, i) => at(Math.cos(i) * i * 3, Math.sin(i) * i * 3));
    const kept = pts.filter(([lng, lat]) => inDisc(D, lng, lat));
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.length).toBeLessThan(pts.length);
    for (const p of kept) expect(dist(p)).toBeLessThanOrEqual(300);
  });

  it("the volumes read the style's filter without the disc's distance clause (NaN there)", () => {
    const own = ['==', ['get', 'kind'], 'house'];
    const clipped = ['all', ['all', own, ['<', ['distance', { type: 'Point', coordinates: D.centre }], 300]], ['!', ['in', ['get', 'id'], ['literal', ['1']]]]];
    expect(withoutDistance(clipped)).toEqual(['all', ['all', own, true], ['!', ['in', ['get', 'id'], ['literal', ['1']]]]]);
    expect(withoutDistance(own)).toEqual(own);
    expect(withoutDistance(undefined)).toBeUndefined();
  });

  it('style layers: buildings and labels always, the flat layers only above the mask, lines wholly inside', () => {
    expect(discClause({ id: 'od:cladiri-3d', type: 'fill-extrusion' }, false)).toBe('distance');
    expect(discClause({ id: 'place_label', type: 'symbol' }, false)).toBe('distance');
    expect(discClause({ id: 'highway_minor', type: 'line' }, false)).toBeNull();
    expect(discClause({ id: 'fx:cycle-lanes', type: 'line' }, true)).toBe('within');
    expect(discClause({ id: 'fx:crossings', type: 'fill' }, true)).toBe('distance');
    expect(discClause({ id: 'fx:sheet-window-mask', type: 'fill' }, true)).toBeNull();
    expect(discClause({ id: 'fx:sheet-window-ring', type: 'line' }, true)).toBeNull();
    expect(discClause({ id: 'three:paving', type: 'custom' }, true)).toBeNull();
    expect(discClause({ id: 'istorie', type: 'raster' }, true)).toBeNull();
    const ring = (discWithin(D)[1] as { coordinates: [number, number][][] }).coordinates[0];
    for (const p of ring) expect(dist(p)).toBeCloseTo(300, 0);
  });
});
