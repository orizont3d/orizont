// The Overture buildings layer (core/overture-buildings.ts): which footprints are left to draw (the base map has OpenStreetMap's),
// the height and its words, the ONE copy on the prod host in every build, and the credit lines as the licence file has them.
import { readFileSync } from 'node:fs';
import { createExpression, featureFilter } from '@maplibre/maplibre-gl-style-spec';
import { describe, expect, it } from 'vitest';
import { GLOBAL_REGISTRY, type Registry } from './layer-cascade/resolve';
import { planetCredits, planetUrl, resolvePlanet, resolvePlanetLayer } from './layer-cascade/planet';
import { planetSources } from './layer-cascade/planet-sources';
import { drawnByBasemap, FLOOR_M, OVERTURE_BUILDINGS_LAYER, OVERTURE_HEIGHT_EXPR, OVERTURE_NOT_OSM_FILTER, overtureHeight } from './overture-buildings';

const ATTR = JSON.parse(readFileSync(new URL('../../../../tools/catalog/global-data/attribution.json', import.meta.url), 'utf8')) as { sources: Record<string, { attribution: string; url: string; release: string; perSource: string[] }> };
const entry = () => GLOBAL_REGISTRY.layers[OVERTURE_BUILDINGS_LAYER].planet![0];
const served = (): Registry => { const r = structuredClone(GLOBAL_REGISTRY); const e = r.layers[OVERTURE_BUILDINGS_LAYER].planet![0]; e.served = true; delete e.verify; return r; };

// feature properties as the tiles of the release 2026-11-18.0 carry them
const sourcesOf = (dataset: string, provider: string) => JSON.stringify([{ resource: 'x', version: 'v', license: 'ODbL-1.0', provider, property: '', dataset }]);
const OSM_BLD = { id: 'a', '@geometry_source': 'OpenStreetMap', sources: sourcesOf('OpenStreetMap', 'osm'), is_underground: false, has_parts: false, version: 1 };
const GOOGLE = { id: 'b', '@geometry_source': 'Google Open Buildings', sources: sourcesOf('Google Open Buildings', 'google'), is_underground: false, version: 2 };
const ML = { id: 'c', '@geometry_source': 'Microsoft ML Buildings', sources: sourcesOf('Microsoft ML Buildings', 'microsoft'), is_underground: false, version: 4 };
const ML_WITH_OSM_HEIGHT = { ...ML, sources: JSON.stringify([...JSON.parse(ML.sources), ...JSON.parse(OSM_BLD.sources)]), height: 12 };
const keep = featureFilter(OVERTURE_NOT_OSM_FILTER as never, 'layers[0].filter' as never).filter;
const kept = (p: Record<string, unknown>) => keep({ zoom: 14 } as never, { type: 3, properties: p } as never);

describe('no double drawing: the footprints the base map already has are skipped', () => {
  it('an OpenStreetMap footprint is skipped; imagery and open-dataset footprints are kept', () => {
    expect(kept(OSM_BLD)).toBe(false);
    expect(kept(GOOGLE)).toBe(true);
    expect(kept(ML)).toBe(true);
  });
  it('a footprint whose record names OpenStreetMap among its sources is skipped too (the OSM building is on the base map)', () => {
    expect(kept(ML_WITH_OSM_HEIGHT)).toBe(false);
  });
  it('an underground building is not drawn; a feature with no @geometry_source or sources is kept (null over wrong: not hidden by a guess)', () => {
    expect(kept({ ...GOOGLE, is_underground: true })).toBe(false);
    expect(kept({ id: 'z' })).toBe(true);
  });
  it('the code and the expression agree', () => {
    for (const p of [OSM_BLD, GOOGLE, ML, ML_WITH_OSM_HEIGHT, { id: 'z' }]) expect(drawnByBasemap(p), JSON.stringify(p).slice(0, 40)).toBe(!kept(p));
  });
});

describe('heights', () => {
  const ev = (p: Record<string, unknown>) => {
    const r = createExpression(OVERTURE_HEIGHT_EXPR as never, { type: 'number' } as never, 'layers[0].paint.fill-extrusion-height' as never);
    if (r.result !== 'success') throw new Error(JSON.stringify(r.value));
    return r.value.evaluate({ zoom: 14 } as never, { type: 3, properties: p } as never);
  };
  it('the height Overture holds, else floors x 3.2 m, else 9 m', () => {
    expect(ev({ height: 14.5 })).toBe(14.5);
    expect(ev({ num_floors: 5 })).toBeCloseTo(5 * FLOOR_M);
    expect(ev({ height: 8, num_floors: 5 })).toBe(8);
    expect(ev(GOOGLE)).toBe(9);
    expect(ev({ height: 0 })).toBe(9);
  });
  it('says which: a height with its source, floors with the sum, and "height unknown, drawn at 9 m" otherwise', () => {
    expect(overtureHeight({ height: 14.5, '@height_source': 'OpenStreetMap' }, 'en')).toMatchObject({ h: 14.5, known: true, kind: 'height', label: '14.5 m, from OpenStreetMap' });
    expect(overtureHeight({ num_floors: 5 }, 'en').label).toBe('5 floors x 3.2 m = 16 m');
    expect(overtureHeight({ num_floors: 5 }, 'ro').label).toBe('5 etaje x 3,2 m = 16 m');
    expect(overtureHeight(GOOGLE, 'en')).toEqual({ h: 9, known: false, kind: 'unknown', label: 'height unknown, drawn at 9 m' });
    expect(overtureHeight({ height: -3, num_floors: 'x' }, 'ro').label).toBe('înălțime necunoscută, desenată la 9 m');
  });
});

describe('the registry entry', () => {
  it('is the file Overture publishes, mirrored unchanged at _global/overture-buildings-v1, not served until the mirror exists', () => {
    const e = entry();
    expect(e).toMatchObject({ set: 'overture-buildings-v1', kind: 'pmtiles', url: '_global/overture-buildings-v1/planet.pmtiles', sourceLayer: 'building', served: false, minzoom: 14, maxzoom: 14 });
    expect(resolvePlanetLayer(OVERTURE_BUILDINGS_LAYER)).toMatchObject({ source: 'unavailable', why: 'planet-not-served' });
    expect(planetSources(resolvePlanet()).sources[OVERTURE_BUILDINGS_LAYER]).toBeUndefined();
  });
  it('the ONE copy is read from the prod data host in every build: the entry\'s own base beats VITE_GLOBAL_BASE and a staging base', () => {
    const prod = 'https://data.maptheclouds.com/v1/_global/overture-buildings-v1/planet.pmtiles';
    expect(entry().base).toBe('https://data.maptheclouds.com/v1/');
    expect(planetUrl(entry())).toBe(prod);
    expect(planetUrl(entry(), { planetBase: 'https://staging.example.invalid/v1/' })).toBe(prod);
    expect(planetUrl(entry(), { planetBase: 'data/' })).toBe(prod);
    const r = resolvePlanetLayer(OVERTURE_BUILDINGS_LAYER, { registry: served(), planetBase: 'https://staging.example.invalid/v1/' });
    expect(r).toMatchObject({ source: 'planet', url: prod, minzoom: 14, sourceLayer: 'building' });
    // the H3 files of the same registry still follow the build's base
    expect(planetUrl(GLOBAL_REGISTRY.layers['h3-ccby'].planet![0], { planetBase: 'https://staging.example.invalid/v1/' })).toBe('https://staging.example.invalid/v1/_global/h3-ccby-v1/planet.pmtiles');
  });
  it('the credit is the licence file\'s: its attribution, its page, its release, and the 8 source lines, word for word', () => {
    const a = ATTR.sources['overture-buildings'];
    const e = entry();
    expect(e.perSource).toEqual(a.perSource);
    expect(e.perSource).toHaveLength(8);
    expect(e.citation).toBe(a.attribution);
    expect(e.sourceUrl).toBe(a.url);
    expect(e.version).toBe(a.release);
    const row = planetCredits(resolvePlanet({ registry: served() }), 'en').find((c) => c.details);
    expect(row?.details).toEqual(a.perSource);
  });
  it('heights: Overture height, floors, then the stand-in, said as "height unknown, drawn at 9 m"', () => {
    const h = entry().heights!;
    expect(h.map((x) => x.id)).toEqual(['overture-height', 'overture-floors', 'unknown']);
    expect(h[2]).toMatchObject({ meters: 9, label: { en: 'height unknown, drawn at 9 m' } });
  });
});
