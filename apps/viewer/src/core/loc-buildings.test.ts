import { describe, expect, it } from 'vitest';
import { UNKNOWN_H } from './building-look';
import { LOC_HEIGHT_EXPR, OVERTURE_ATTRIBUTION, LOC_HEIGHT_ORDER, locBuildingsCredits, locBuildingsSource, locHeight, locHeightColourExpr, locHeightExpr, locHeightShares } from './loc-buildings';
import { LICENCE_SWITCHES } from './licence-switches';

const ALL_ON = { ua: true, globfp: true };

describe('loc-buildings: the height cascade', () => {
  it('keeps the order: OSM height, OSM floors, Urban Atlas, 3D-GloBFP, then unknown at 9 m', () => {
    expect(LOC_HEIGHT_ORDER).toEqual(['m', 'l', 'ua', 'globfp', 'unknown']);
    expect(UNKNOWN_H).toBe(9);
  });

  it('labels each step with its source, kind and tier', () => {
    expect(locHeight({ h: 18, h_src: 'm', h_by: 'OpenStreetMap' }, 'en')).toMatchObject({ h: 18, known: true, kind: 'measured', tier: 'A', label: '18 m, OpenStreetMap height tag' });
    expect(locHeight({ h: 9.6, h_src: 'l' }, 'en')).toMatchObject({ kind: 'estimated', tier: 'C', label: '9.6 m, OpenStreetMap floors x 3.2 m' });
    expect(locHeight({ h: 9.6, h_src: 'l' }, 'ro').label).toBe('9,6 m, etajele din OpenStreetMap x 3,2 m');
    expect(locHeight({ h: 14, h_src: 'ua' }, 'en')).toMatchObject({ kind: 'modeled', tier: 'A', label: '14 m, Urban Atlas Building Block Height 2021, block value (model)' });
    expect(locHeight({ h: 7.3, h_src: 'globfp' }, 'en', ALL_ON)).toMatchObject({ kind: 'modeled', tier: 'A', label: '7.3 m, 3D-GloBFP, estimated per building (model)' });
    expect(locHeight({ h_src: 'unknown' }, 'en')).toEqual({ h: 9, known: false, src: 'unknown', kind: 'unknown', tier: null, label: 'height unknown, drawn at 9 m' });
    expect(locHeight({ h_src: 'unknown' }, 'ro').label).toBe('înălțime necunoscută, desenată la 9 m');
  });

  it('null over wrong: a value with no known source, or a source with no value, is unknown', () => {
    for (const p of [{ h: 12 }, { h: 12, h_src: 'guess' }, { h_src: 'm' }, { h: 0, h_src: 'm' }, { h: Number.NaN, h_src: 'ua' }, { h: '12', h_src: 'm' }, {}]) {
      expect(locHeight(p, 'en')).toMatchObject({ h: UNKNOWN_H, known: false, src: 'unknown' });
    }
  });

  it('draws the own height or 9 m, and colours by step with unknown as the default', () => {
    expect(locHeightExpr(ALL_ON)).toEqual(['coalesce', ['get', 'h'], 9]);
    const c = { m: '#1', l: '#2', ua: '#3', globfp: '#4', unknown: '#5' };
    expect(locHeightColourExpr(c, ALL_ON)).toEqual(['match', ['coalesce', ['get', 'h_src'], 'unknown'], 'm', '#1', 'l', '#2', 'ua', '#3', 'globfp', '#4', '#5']);
  });

  it('credits Overture\'s OSM and Esri Community Maps (CC BY 4.0) lines, first in every credit list', () => {
    expect(OVERTURE_ATTRIBUTION).toContain('OpenStreetMap contributors');
    expect(OVERTURE_ATTRIBUTION).toContain('Esri Community Maps contributors (CC BY 4.0)');
    expect(locBuildingsCredits({ m: 1 })[0]).toBe(OVERTURE_ATTRIBUTION);
  });

  it('credits a modeled source only where a building took its height', () => {
    expect(locBuildingsCredits({ m: 3, unknown: 10 })).toHaveLength(1);
    const all = locBuildingsCredits({ m: 1, ua: 2, globfp: 3 }, ALL_ON);
    expect(all).toHaveLength(3);
    expect(all[1]).toMatch(/^Contains modified Copernicus Land Monitoring Service information/);
    expect(all[2]).toMatch(/CC BY 4\.0/);
  });

  it('shares sum to 100 and are zero for an empty place', () => {
    const s = locHeightShares({ m: 1, l: 1, unknown: 1 });
    expect(Object.values(s).reduce((a, b) => a + b, 0)).toBeCloseTo(100, 5);
    expect(locHeightShares({})).toEqual({ m: 0, l: 0, ua: 0, globfp: 0, unknown: 0 });
  });

  it('licence switch: 3D-GloBFP is OFF as committed, Urban Atlas on', () => {
    expect(LICENCE_SWITCHES).toEqual({ ua: true, globfp: false });
  });

  it('switch off: a 3D-GloBFP height falls through to "9 m, unknown", is drawn at 9 m, not coloured, not credited, counted as unknown', () => {
    expect(locHeight({ h: 7.3, h_src: 'globfp' }, 'en')).toEqual({ h: 9, known: false, src: 'unknown', kind: 'unknown', tier: null, label: 'height unknown, drawn at 9 m' });
    expect(locHeight({ h: 14, h_src: 'ua' }, 'en')).toMatchObject({ src: 'ua', known: true });
    expect(LOC_HEIGHT_EXPR).toEqual(['case', ['in', ['coalesce', ['get', 'h_src'], 'unknown'], ['literal', ['globfp']]], 9, ['coalesce', ['get', 'h'], 9]]);
    const c = { m: '#1', l: '#2', ua: '#3', globfp: '#4', unknown: '#5' };
    expect(locHeightColourExpr(c)).toEqual(['match', ['coalesce', ['get', 'h_src'], 'unknown'], 'm', '#1', 'l', '#2', 'ua', '#3', '#5']);
    expect(locBuildingsCredits({ m: 1, ua: 2, globfp: 3 })).toHaveLength(2);
    expect(locBuildingsCredits({ m: 1, ua: 2, globfp: 3 }).join(' ')).not.toMatch(/GloBFP/);
    expect(locHeightShares({ m: 1, globfp: 2, unknown: 1 })).toEqual({ m: 25, l: 0, ua: 0, globfp: 0, unknown: 75 });
  });

  it('the same switch for Urban Atlas: off, its heights are unknown too', () => {
    const uaOff = { ua: false, globfp: false };
    expect(locHeight({ h: 14, h_src: 'ua' }, 'en', uaOff)).toMatchObject({ h: 9, known: false, src: 'unknown' });
    expect(locHeightExpr(uaOff)).toEqual(['case', ['in', ['coalesce', ['get', 'h_src'], 'unknown'], ['literal', ['ua', 'globfp']]], 9, ['coalesce', ['get', 'h'], 9]]);
    expect(locBuildingsCredits({ ua: 2 }, uaOff)).toHaveLength(1);
  });

  it('finds the file covering a point, or null outside every file', () => {
    const m = { base: 'https://data.example/v1/_global/overture-buildings/', files: [{ name: 'ro-x', bbox: [22.5, 46.25, 23.75, 47.5] as [number, number, number, number], release: '2026-11-18.0', bytes: 1, h_src_n: {} }] };
    expect(locBuildingsSource(m, [23.5897, 46.7712])?.url).toBe('https://data.example/v1/_global/overture-buildings/ro-x.pmtiles');
    expect(locBuildingsSource(m, [23.75, 46.7])).toBeNull();
    expect(locBuildingsSource(m, [-73.98, 40.75])).toBeNull();
  });
});
