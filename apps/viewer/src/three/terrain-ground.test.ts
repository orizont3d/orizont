import { describe, expect, it, vi } from 'vitest';
import { groundAt, groundsGone, groundsKnown, groundsLive, groundsReady, readGrounds, TerrainRevision, waitGrounds, type GroundMap } from './terrain-ground';

/** A map with a terrain whose DEM is in only where `dem` says, at `h` metres (MapLibre answers 0 elsewhere). */
function terrainMap(dem: (lng: number) => boolean, h = 380, counter = { n: 0 }): GroundMap & { counter: { n: number } } {
  return {
    counter,
    queryTerrainElevation: ([lng]) => { counter.n++; return dem(lng) ? h : 0; },
    terrain: { hasElevationForLngLat: (ll) => dem(ll.lng) },
    transform: {},
  };
}

describe('groundAt (B2)', () => {
  it('0 on a map without terrain, as before', () => {
    expect(groundAt({ queryTerrainElevation: () => null }, 23.6, 46.77)).toBe(0);
    expect(groundAt({}, 23.6, 46.77)).toBe(0);
  });
  it('null where the terrain has no DEM data yet (not the 0 MapLibre gives), the height where it has', () => {
    const m = terrainMap((lng) => lng > 23.6);
    expect(groundAt(m, 23.5, 46.77)).toBeNull();
    expect(groundAt(m, 23.7, 46.77)).toBe(380);
  });
  it('MapLibre 6.13: the transform lives on the map\'s camera, and the DEM test still runs (no 0 under the relief)', () => {
    const seen: unknown[] = [];
    const tr = { id: 'camera' };
    const m: GroundMap = {
      queryTerrainElevation: ([lng]) => (lng > 23.6 ? 380 : 0),
      terrain: { hasElevationForLngLat: (ll, t) => { seen.push(t); return ll.lng > 23.6; } },
      _camera: { transform: tr },
    };
    expect(groundAt(m, 23.5, 46.77)).toBeNull();
    expect(groundAt(m, 23.7, 46.77)).toBe(380);
    expect(seen).toEqual([tr, tr]);
  });
  it('a MapLibre without the DEM test keeps the old reading', () => {
    expect(groundAt({ queryTerrainElevation: () => 0, terrain: {}, transform: {} }, 23.6, 46.77)).toBe(0);
  });
});

describe('TerrainRevision', () => {
  it('counts the terrain source\'s tiles and a new terrain, not the other sources', () => {
    const handlers: Record<string, (e?: unknown) => void> = {};
    const m = { getTerrain: () => ({ source: 'dem' }), on: (t: string, f: (e?: unknown) => void) => { handlers[t] = f; }, off: vi.fn() };
    const r = new TerrainRevision();
    r.watch(m);
    handlers.sourcedata({ sourceId: 'osm', tile: {} });
    expect(r.value).toBe(0);
    handlers.sourcedata({ sourceId: 'dem', tile: {} });
    handlers.sourcedata({ sourceId: 'dem', isSourceLoaded: true });
    handlers.terrain();
    expect(r.value).toBe(3);
    r.unwatch();
    expect(m.off).toHaveBeenCalledTimes(2);
  });
});

describe('readGrounds: the settle before a frame', () => {
  it('reads only the unknown grounds when the terrain did not change, all of them when it did; nothing to read when all are known', () => {
    let demIn = false;
    const counter = { n: 0 };
    const m = terrainMap(() => demIn, 380, counter);
    const trees = [{ lng: 23.6, lat: 46.77, ground: null as number | null }, { lng: 23.61, lat: 46.77, ground: null as number | null }];
    // The DEM not in: nothing known, nothing drawn at 0.
    expect(readGrounds(m, trees, true)).toBe(false);
    expect(trees.map((t) => t.ground)).toEqual([null, null]);
    // The tiles arrive: every tree gets its ground.
    demIn = true;
    expect(readGrounds(m, trees, false)).toBe(true);
    expect(trees.map((t) => t.ground)).toEqual([380, 380]);
    // Nothing changed since: an unforced read queries nothing.
    counter.n = 0;
    expect(readGrounds(m, trees, false)).toBe(false);
    expect(counter.n).toBe(0);
  });
  it('a known ground is kept while the terrain says nothing new; a full read after a terrain change takes the new one', () => {
    let h = 380;
    const m: GroundMap = { queryTerrainElevation: () => h, terrain: { hasElevationForLngLat: () => true }, transform: {} };
    const trees = [{ lng: 23.6, lat: 46.77, ground: 380 as number | null }];
    h = 395;
    expect(readGrounds(m, trees, false)).toBe(false);
    expect(trees[0].ground).toBe(380);
    expect(readGrounds(m, trees, true)).toBe(true);
    expect(trees[0].ground).toBe(395);
  });
});

describe('the export\'s readiness for a frame', () => {
  it('only what is in view must have its ground', () => {
    const objs = [{ lng: 1, lat: 0, ground: 5 }, { lng: 9, lat: 0, ground: null }];
    expect(groundsKnown(objs, (lng) => lng < 5)).toBe(true);
    expect(groundsKnown(objs, () => true)).toBe(false);
  });

  it('waits until the mounted layers have their grounds, refreshing once; true with none mounted', async () => {
    const map = {};
    expect(await waitGrounds(map, () => {}, 1, 1)).toBe(true);
    let polls = 0;
    const refresh = vi.fn();
    const user = { refresh, ready: () => ++polls >= 3 };
    groundsLive(map, user);
    expect(groundsReady({})).toBe(true);
    const kick = vi.fn();
    expect(await waitGrounds(map, kick, 1, 1)).toBe(true);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(kick).toHaveBeenCalledTimes(2);
    groundsGone(map, user);
    expect(groundsReady(map)).toBe(true);
  });

  it('gives up after its wait (the frame goes on, the caller says so)', async () => {
    const map = {};
    const user = { ready: () => false };
    groundsLive(map, user);
    expect(await waitGrounds(map, () => {}, 0.02, 1)).toBe(false);
    groundsGone(map, user);
  });
});
