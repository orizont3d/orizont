// The relief in 3D wherever the place has elevation tiles (core/default-relief.ts, map/style-layers.ts terrainWanted):
// a picked point with only its land cover stands on its ground in 3D, on the terrain's own source with its credit; a
// module's own exaggeration wins; the 2D map stays flat and gets the relief back with the 3D; a place without
// elevation tiles stays flat, with no error.
import { afterEach, describe, expect, it } from 'vitest';
import type { Map as MLMap } from 'maplibre-gl';
import { resolveTheme } from '../core/config';
import { DEFAULT_TERRAIN_EXAGGERATION, hasElevation, reliefByDefaultOn, terrainBase } from '../core/default-relief';
import { setLiteOn } from '../core/lite-mode';
import { locPlace } from '../core/loc-place';
import { modules as allModules } from '../core/modules';
import { setReliefByDefault } from '../core/terrain-scale';
import type { Place, Theme } from '../core/types';
import { ensureTerrain } from './ensure-terrain';
import { applyLite, installLite } from './lite-map';
import { terrainWanted } from './style-layers';

type Src = { type: string; attribution?: string; tiles?: string[] };

/** A map that keeps its sources and its terrain, with what the 2D net reads and binds. */
function fakeMap() {
  const sources: Record<string, Src> = {};
  const m = {
    sources, terrain: null as unknown,
    getSource: (id: string) => sources[id],
    addSource: (id: string, s: Src) => { if (sources[id]) throw new Error(`source ${id} already there`); sources[id] = s; return m; },
    getTerrain: () => m.terrain,
    setTerrain: (o: unknown) => { m.terrain = o ?? null; return m; },
    getStyle: () => ({ layers: [] }),
    addLayer: () => m, setPaintProperty: () => m, getPaintProperty: () => undefined, getLayer: () => undefined,
    setProjection: () => m, getProjection: () => ({ type: 'mercator' }),
    jumpTo: () => m, easeTo: () => m, flyTo: () => m, rotateTo: () => m, setMaxPitch: () => m, setPitch: () => m, setBearing: () => m,
    getPitch: () => 50, getZoom: () => 13, stop: () => m, on: () => m, triggerRepaint: () => {},
    getContainer: () => ({ clientWidth: 1440 }),
    dragRotate: { enable() {}, disable() {} }, touchZoomRotate: { enableRotation() {}, disableRotation() {} },
    touchPitch: { enable() {}, disable() {} }, keyboard: { enableRotation() {}, disableRotation() {} },
  };
  return m;
}
const asMap = (m: ReturnType<typeof fakeMap>) => m as unknown as MLMap;

// A point in western Tennessee, with no town in reach: its place comes only from the planet registry.
const loc = () => locPlace({ lat: 35.5047, lon: -89.8521 }, null).place;
const civic = () => resolveTheme('civic');
const withFx = (t: Theme, exaggeration: number): Theme => ({ ...t, fx: { ...(t.fx ?? {}), terrain: { exaggeration } } } as Theme);
const landcover = () => [allModules.acoperire];

afterEach(() => setLiteOn(false));

describe('the default relief', () => {
  it('a picked point in 3D, its land cover only: the terrain on its own source, at the true heights, credited', () => {
    const place = loc();
    expect(hasElevation(place)).toBe(true);
    expect(landcover()[0]?.terrain).toBeUndefined();
    const m = fakeMap();
    setReliefByDefault(m, true);
    const want = terrainWanted(asMap(m), place, civic(), landcover());
    expect(want).toEqual({ source: `${place.id}/terrain-3d`, exaggeration: DEFAULT_TERRAIN_EXAGGERATION });
    // the terrain's own raster-dem, not the hillshade's (`<place>/terrain`), with the registry's citation for the footer
    expect(m.sources[`${place.id}/terrain`]).toBeUndefined();
    const src = m.sources[`${place.id}/terrain-3d`];
    expect(src?.type).toBe('raster-dem');
    expect(src?.tiles?.[0]).toMatch(/terrarium\/\{z\}\/\{x\}\/\{y\}\.png$/);
    expect(src?.attribution).toContain('U.S. Geological Survey');
    ensureTerrain(asMap(m), want);
    expect(m.terrain).toEqual(want);
  });

  it('the theme\'s fx.terrain.exaggeration scales the default as it scales a module\'s', () => {
    const m = fakeMap();
    setReliefByDefault(m, true);
    expect(terrainWanted(asMap(m), loc(), withFx(civic(), 1.5), landcover())?.exaggeration).toBe(1.5);
  });

  it('a module\'s own exaggeration wins over the default', () => {
    const place = loc(), relief = allModules.relief;
    expect(relief?.terrain).toBe(1.3);
    const m = fakeMap();
    setReliefByDefault(m, true);
    // the module's own source, as addSource puts it for the module that requires the terrain
    m.sources[`${place.id}/terrain`] = { type: 'raster-dem' };
    expect(terrainWanted(asMap(m), place, civic(), [...landcover(), relief])?.exaggeration).toBe(1.3);
    expect(terrainBase(place, [{ terrain: 1.5 }], { moduleSource: true, byDefault: true })).toBe(1.5);
  });

  it('2D gets none: not asked for on the flat map, held by the 2D net if asked, given back with the 3D', () => {
    expect(reliefByDefaultOn({ lite: true, home: false, story: false, exporting: false })).toBe(false);
    expect(reliefByDefaultOn({ lite: false, home: false, story: false, exporting: false })).toBe(true);
    const place = loc(), m = fakeMap();
    installLite(asMap(m));
    setReliefByDefault(m, true);
    const want = terrainWanted(asMap(m), place, civic(), landcover());
    ensureTerrain(asMap(m), want);
    expect(m.terrain).toEqual(want);
    // to 2D: the terrain goes
    setLiteOn(true); applyLite(asMap(m), true);
    expect(m.terrain).toBeNull();
    // a rebuild while flat asks again: the net keeps it, the map stays flat
    ensureTerrain(asMap(m), terrainWanted(asMap(m), place, civic(), landcover()));
    expect(m.terrain).toBeNull();
    // back to 3D: the relief comes back
    setLiteOn(false); applyLite(asMap(m), false);
    expect(m.terrain).toEqual(want);
  });

  it('no default on the start globe, in a story or in a clip\'s export, and on a map nobody set', () => {
    expect(reliefByDefaultOn({ lite: false, home: true, story: false, exporting: false })).toBe(false);
    expect(reliefByDefaultOn({ lite: false, home: false, story: true, exporting: false })).toBe(false);
    expect(reliefByDefaultOn({ lite: false, home: false, story: false, exporting: true })).toBe(false);
    const m = fakeMap();
    expect(terrainWanted(asMap(m), loc(), civic(), landcover())).toBeNull();
    expect(Object.keys(m.sources)).toEqual([]);
  });

  it('a place without elevation tiles stays flat, with no error', () => {
    const flat = { ...loc(), id: 'flat-place', sources: {} } as Place;
    expect(hasElevation(flat)).toBe(false);
    const m = fakeMap();
    setReliefByDefault(m, true);
    expect(() => terrainWanted(asMap(m), flat, civic(), landcover())).not.toThrow();
    expect(terrainWanted(asMap(m), flat, civic(), landcover())).toBeNull();
    expect(Object.keys(m.sources)).toEqual([]);
    // a terrain source of another kind is not elevation
    expect(hasElevation({ sources: { terrain: { kind: 'pmtiles', url: 'x.pmtiles' } } } as unknown as Place)).toBe(false);
  });
});
