import { describe, expect, it } from 'vitest';
import { fadedOpacity, setTunnelsOnTerrain, tunnelLayerIds, TUNNEL_ON_TERRAIN } from './tunnels-terrain';

describe('tunnels on the terrain', () => {
  it('finds the basemap tunnel lines by id or by their brunnel filter, nothing else', () => {
    const ids = tunnelLayerIds([
      { id: 'tunnel_motorway_casing', type: 'line' },
      { id: 'tunnel-path', type: 'line' },
      { id: 'road_minor', type: 'line', 'source-layer': 'transportation', filter: ['all', ['==', 'class', 'minor'], ['!=', 'brunnel', 'bridge']] },
      { id: 'roads-under', type: 'line', 'source-layer': 'transportation', filter: ['==', ['get', 'brunnel'], 'tunnel'] },
      { id: 'tunnel_label', type: 'symbol' },
      { id: 'bridge_major', type: 'line' },
    ]);
    expect(ids).toEqual(['tunnel_motorway_casing', 'tunnel-path', 'roads-under']);
  });

  it('fades a plain opacity, leaves an expression alone', () => {
    expect(fadedOpacity(undefined)).toBe(TUNNEL_ON_TERRAIN);
    expect(fadedOpacity(0.8)).toBeCloseTo(0.8 * TUNNEL_ON_TERRAIN);
    expect(fadedOpacity(['interpolate', ['linear'], ['zoom'], 10, 0, 14, 1])).toBeUndefined();
  });

  it('faded once with a terrain, given back without it, never faded twice', () => {
    const paint: Record<string, unknown> = { tunnel_a: 0.9, road: 1 };
    let terrain: object | null = { source: 'dem', exaggeration: 1 };
    const on: Record<string, () => void> = {};
    const m = {
      getStyle: () => ({}), getTerrain: () => terrain, getLayersOrder: () => Object.keys(paint),
      getLayer: (id: string) => (id in paint ? { type: 'line', filter: undefined, sourceLayer: 'transportation' } : undefined),
      getPaintProperty: (id: string) => paint[id], setPaintProperty: (id: string, _k: string, v: unknown) => { paint[id] = v; },
      on: (t: string, f: () => void) => { on[t] = f; },
    };
    setTunnelsOnTerrain(m as never);
    expect(paint.tunnel_a).toBeCloseTo(0.9 * TUNNEL_ON_TERRAIN);
    expect(paint.road).toBe(1);
    setTunnelsOnTerrain(m as never); // addEffects again (another step): not faded twice
    expect(paint.tunnel_a).toBeCloseTo(0.9 * TUNNEL_ON_TERRAIN);
    terrain = null; on.terrain();
    expect(paint.tunnel_a).toBe(0.9);
  });
});
