import { describe, expect, it } from 'vitest';
import { arcgisQueryUrl, areaM2, floodClass, floodFeatures, readArcgis } from './arcgis';

const LAYER = 'https://services.example.org/arcgis/rest/services/Flood/FeatureServer/0/';
const box: [number, number, number, number] = [-74.03, 40.69, -73.9, 40.88];
const sq = (x: number, y: number, d: number) => ({ type: 'Polygon' as const, coordinates: [[[x, y], [x + d, y], [x + d, y + d], [x, y + d], [x, y]]] });

describe('reading a layer published in ArcGIS, live', () => {
  it('asks /query for the box in WGS 84 as GeoJSON, one page at a time, in a stable order', () => {
    const u = new URL(arcgisQueryUrl(LAYER, box, { outFields: ['FLD_ZONE', 'ZONE_SUBTY'], offset: 500, pageSize: 500 }));
    expect(u.pathname).toBe('/arcgis/rest/services/Flood/FeatureServer/0/query');
    const q = Object.fromEntries(u.searchParams);
    expect(q).toMatchObject({ where: '1=1', geometry: '-74.03,40.69,-73.9,40.88', geometryType: 'esriGeometryEnvelope', inSR: '4326', outSR: '4326', spatialRel: 'esriSpatialRelIntersects', outFields: 'FLD_ZONE,ZONE_SUBTY', resultOffset: '500', resultRecordCount: '500', orderByFields: 'OBJECTID', f: 'geojson' });
  });

  it('pages until the service says nothing is left, then keeps the answer for the session', async () => {
    const asked: string[] = [];
    const pages = [{ features: [{ type: 'Feature', geometry: sq(0, 0, 1), properties: { OBJECTID: 1 } }], properties: { exceededTransferLimit: true } }, { features: [{ type: 'Feature', geometry: sq(1, 0, 1), properties: { OBJECTID: 2 } }] }];
    const fake = async (url: string) => { asked.push(url); return { ok: true, status: 200, json: async () => pages[asked.length - 1] }; };
    const fc = await readArcgis(LAYER, [0, 0, 1, 1], { pageSize: 1 }, { fetch: fake });
    expect(fc.features).toHaveLength(2);
    expect(asked.map((u) => new URL(u).searchParams.get('resultOffset'))).toEqual(['0', '1']);
    await readArcgis(LAYER, [0, 0, 1, 1], { pageSize: 1 }, { fetch: fake });
    expect(asked).toHaveLength(2);
  });

  it('fails on an HTTP error or an ArcGIS error answer, and forgets the failure so a retry asks again', async () => {
    let n = 0;
    const bad = async () => { n++; return { ok: true, status: 200, json: async () => ({ error: { code: 400, message: 'Invalid query' } }) }; };
    await expect(readArcgis(LAYER, [5, 5, 6, 6], {}, { fetch: bad })).rejects.toThrow('Invalid query');
    await expect(readArcgis(LAYER, [5, 5, 6, 6], {}, { fetch: bad })).rejects.toThrow();
    expect(n).toBe(2);
    await expect(readArcgis(LAYER, [7, 7, 8, 8], {}, { fetch: async () => ({ ok: false, status: 503, json: async () => ({}) }) })).rejects.toThrow('HTTP 503');
  });

  it('gives up on a silent service after the timeout', async () => {
    const silent = (_u: string, init?: { signal?: AbortSignal }) => new Promise<never>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))));
    await expect(readArcgis(LAYER, [9, 9, 10, 10], {}, { fetch: silent, timeoutMs: 20 })).rejects.toThrow('aborted');
  });
});

describe('the flood zones in plain words', () => {
  it('reads FEMA codes: coastal, the 100-year and 500-year zones, behind a levee; the rest left out', () => {
    expect(floodClass('VE', null)).toBe('coastal');
    expect(floodClass('AE', null)).toBe('pct1');
    expect(floodClass('AO', '')).toBe('pct1');
    expect(floodClass('X', '0.2 PCT ANNUAL CHANCE FLOOD HAZARD')).toBe('pct02');
    expect(floodClass('X', 'AREA WITH REDUCED FLOOD RISK DUE TO LEVEE')).toBe('levee');
    expect(floodClass('X', 'AREA OF MINIMAL FLOOD HAZARD')).toBeNull();
    expect(floodClass('D', null)).toBeNull();
  });

  it('maps the service features to the layer: class, code, elevation, area', () => {
    const fc = floodFeatures({ type: 'FeatureCollection', features: [
      { type: 'Feature', geometry: sq(-74, 40.7, 0.001), properties: { OBJECTID: 7, FLD_ZONE: 'AE', ZONE_SUBTY: null, STATIC_BFE: 11 } },
      { type: 'Feature', geometry: sq(-74, 40.7, 0.001), properties: { OBJECTID: 8, FLD_ZONE: 'X', ZONE_SUBTY: '0.2 PCT ANNUAL CHANCE FLOOD HAZARD', STATIC_BFE: -9999 } },
      { type: 'Feature', geometry: sq(-74, 40.7, 0.001), properties: { OBJECTID: 9, FLD_ZONE: 'X', ZONE_SUBTY: 'AREA OF MINIMAL FLOOD HAZARD' } },
    ] });
    expect(fc.features.map((f) => f.properties)).toEqual([
      { id: '7', cls: 'pct1', code: 'AE', bfe_ft: 11, area_m2: expect.any(Number) },
      { id: '8', cls: 'pct02', code: 'X', bfe_ft: null, area_m2: expect.any(Number) },
    ]);
    // 0.001 degrees at 40.7 N: ~84 m x ~111 m.
    expect(areaM2(sq(-74, 40.7, 0.001))).toBeGreaterThan(9000);
    expect(areaM2(sq(-74, 40.7, 0.001))).toBeLessThan(9700);
  });
});
