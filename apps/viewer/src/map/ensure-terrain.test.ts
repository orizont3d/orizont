// The rebuild of the look sets the terrain only when it changes. The fake map keeps MapLibre's semantics:
// setTerrain builds a new terrain bound to the style's current tile manager for that source.
import { readFileSync } from 'node:fs';
import type { Map as MLMap, TerrainSpecification } from 'maplibre-gl';
import { describe, expect, it } from 'vitest';
import { ensureTerrain } from './ensure-terrain';

function fakeMap() {
  const style = { tileManagers: { 'cluj/terrain-3d': { id: 1 }, 'cluj/terrain-z12': { id: 2 } } as Record<string, object> };
  const m = {
    style,
    terrain: null as { options: TerrainSpecification; tileManager: object } | null,
    calls: 0,
    getTerrain() { return m.terrain?.options ?? null; },
    setTerrain(o: TerrainSpecification | null) { m.calls++; m.terrain = o ? { options: o, tileManager: style.tileManagers[o.source] } : null; },
  };
  return m;
}
const as = (m: ReturnType<typeof fakeMap>) => m as unknown as MLMap;
const T = (exaggeration: number, source = 'cluj/terrain-3d'): TerrainSpecification => ({ source, exaggeration });

describe('ensureTerrain', () => {
  it('sets the terrain once for the same source and exaggeration over many rebuilds', () => {
    const m = fakeMap();
    for (let i = 0; i < 10; i++) ensureTerrain(as(m), T(1.5));
    expect(m.calls).toBe(1);
  });
  it('sets it again when the exaggeration or the source changes', () => {
    const m = fakeMap();
    ensureTerrain(as(m), T(1.5));
    expect(ensureTerrain(as(m), T(2))).toBe(true);
    expect(ensureTerrain(as(m), T(2, 'cluj/terrain-z12'))).toBe(true);
    expect(m.calls).toBe(3);
    expect(m.getTerrain()).toEqual(T(2, 'cluj/terrain-z12'));
  });
  it('ignores float noise under 1e-4 in the exaggeration', () => {
    const m = fakeMap();
    ensureTerrain(as(m), T(1.5));
    expect(ensureTerrain(as(m), T(1.5 + 1e-6))).toBe(false);
  });
  it('turns it off once, and leaves a flat map alone', () => {
    const m = fakeMap();
    expect(ensureTerrain(as(m), null)).toBe(false);
    ensureTerrain(as(m), T(1));
    expect(ensureTerrain(as(m), null)).toBe(true);
    expect(ensureTerrain(as(m), null)).toBe(false);
    expect(m.calls).toBe(2);
  });
  it('keeps an exaggeration of 0 (the flat probe) apart from no terrain', () => {
    const m = fakeMap();
    expect(ensureTerrain(as(m), T(0))).toBe(true);
    expect(ensureTerrain(as(m), T(0))).toBe(false);
  });
  it('sets it again when the source was removed and added back since (a stale terrain otherwise)', () => {
    const m = fakeMap();
    ensureTerrain(as(m), T(1.5));
    m.style.tileManagers['cluj/terrain-3d'] = { id: 3 };
    expect(ensureTerrain(as(m), T(1.5))).toBe(true);
    expect(ensureTerrain(as(m), T(1.5))).toBe(false);
  });
  it('sets it when the internals are not readable (another MapLibre): never skips blindly', () => {
    const m = fakeMap();
    ensureTerrain(as(m), T(1.5));
    (m as { style?: unknown }).style = undefined;
    expect(ensureTerrain(as(m), T(1.5))).toBe(true);
  });
  it('the rebuild of the look goes through it, not through setTerrain', () => {
    const src = readFileSync(new URL('./style-layers.ts', import.meta.url), 'utf8');
    expect(src).not.toMatch(/\bm\.setTerrain\(/);
    expect(src).toMatch(/ensureTerrain\(m, /);
  });
});
