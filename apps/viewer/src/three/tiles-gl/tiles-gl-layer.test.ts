// The map-context layer keeps its contract without a GPU: a map that is not on WebGL 2 is a status, not a throw (the
// host then keeps the overlay); the counters both paths share follow the tileset renderer's events.
import { describe, expect, it, vi } from 'vitest';
import { BufferGeometry, Float32BufferAttribute, Group, Points } from 'three';
import type { TilesRenderer } from '3d-tiles-renderer';
import type { Map as MLMap } from 'maplibre-gl';
import { TilesGlLayer, quietAfter, tilesPending, watchTiles } from './tiles-gl-layer';
import { emptyCounters } from './bench-stats';
import type { GpuLayerSpec } from '../gpu/layer-spec';

const SPEC: GpuLayerSpec = { id: 'tower', kind: '3dtiles', url: '/data/tiles3d/tower/tileset.json', anchor: { lon: 23.59, lat: 46.77 }, provenance: { source: 'generated' }, license: { name: 'own', tier: 'A' } };

function fakeTiles() {
  const on = new Map<string, ((e: unknown) => void)[]>();
  const t = {
    visibleTiles: new Set([1, 2]), activeTiles: new Set([1, 2, 3]), loadProgress: 0.5,
    addEventListener: (n: string, f: (e: unknown) => void) => on.set(n, [...(on.get(n) ?? []), f]),
    removeEventListener: (n: string, f: (e: unknown) => void) => on.set(n, (on.get(n) ?? []).filter((g) => g !== f)),
    fire: (n: string, e: unknown = {}) => (on.get(n) ?? []).forEach((f) => f(e)),
    listeners: () => [...on.values()].reduce((a, l) => a + l.length, 0),
  };
  return t;
}

const pointsScene = (n: number) => {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(new Array(n * 3).fill(0), 3));
  const s = new Group();
  s.add(new Points(g));
  return s;
};

describe('watchTiles', () => {
  it('counts parsed tiles, resident points, the deepest level, errors and the per-update state; stops when asked', () => {
    const t = fakeTiles();
    const c = emptyCounters();
    const changed = vi.fn();
    const stop = watchTiles(t as unknown as TilesRenderer, c, changed);
    t.fire('load-model', { scene: pointsScene(100), tile: { internal: { depth: 0 } } });
    const deep = pointsScene(40);
    t.fire('load-model', { scene: deep, tile: { internal: { depth: 3 } } });
    t.fire('dispose-model', { scene: deep });
    t.fire('load-error', { error: new Error('404') });
    t.fire('update-after');
    expect(c).toMatchObject({ parsed: 2, points: 100, maxDepth: 3, errors: 1, visible: 2, resident: 3, progress: 0.5 });
    expect(changed).toHaveBeenCalledTimes(3);
    stop();
    expect(t.listeners()).toBe(0);
  });
});

describe('TilesGlLayer', () => {
  it('is a 3d custom layer named after its spec', () => {
    const l = new TilesGlLayer(SPEC);
    expect(l).toMatchObject({ id: 'tiles-gl-tower', type: 'custom', renderingMode: '3d' });
  });
  it('on a map that is not on WebGL 2, says so and draws nothing (no throw)', () => {
    const l = new TilesGlLayer(SPEC);
    const said: string[] = [];
    l.onStatus = (s) => said.push(s);
    l.onAdd({ getCanvas: () => ({}) } as unknown as MLMap, {} as WebGLRenderingContext);
    expect(said[0]).toMatch(/not on WebGL 2/);
    expect(l.tiles).toBeUndefined();
    expect(() => l.render({} as WebGL2RenderingContext, { defaultProjectionData: { projectionTransition: 0, mainMatrix: new Float64Array(16) } } as never)).not.toThrow();
    expect(() => l.onRemove()).not.toThrow();
  });
});

describe('the export\'s wait on the tiles', () => {
  const base = { tiles: true, offFrame: false, error: false, rootKnown: true, quiet: 2, updatedFor: 'cam-a', cam: 'cam-a' };
  it('done only after two quiet updates for the present camera', () => {
    expect(tilesPending(base)).toBe(false);
    expect(tilesPending({ ...base, quiet: 1 })).toBe(true);
    expect(tilesPending({ ...base, cam: 'cam-b' })).toBe(true);
    expect(tilesPending({ ...base, rootKnown: false, quiet: 9 })).toBe(true);
  });
  it('never waits on a layer that has no tiles, failed, or is not drawn this frame (the globe)', () => {
    expect(tilesPending({ ...base, tiles: false, quiet: 0 })).toBe(false);
    expect(tilesPending({ ...base, error: true, quiet: 0 })).toBe(false);
    expect(tilesPending({ ...base, offFrame: true, rootKnown: false })).toBe(false);
  });
  it('an update with anything queued, downloading, parsing or loading resets the quiet count', () => {
    const idle = { isLoading: false, stats: { queued: 0, downloading: 0, parsing: 0 } };
    expect(quietAfter(quietAfter(0, idle), idle)).toBe(2);
    expect(quietAfter(5, { ...idle, stats: { ...idle.stats, parsing: 1 } })).toBe(0);
    expect(quietAfter(5, { ...idle, isLoading: true })).toBe(0);
  });
});
