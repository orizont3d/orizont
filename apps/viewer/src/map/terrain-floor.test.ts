import { describe, expect, it } from 'vitest';
import { terrainFloor } from './terrain-floor';
import { HeightFogLayer } from '../three/height-fog-layer';
import { HEIGHT_FOG } from '../core/height-fog';

const at = (elev: (lng: number, lat: number) => number | null, terrain = true) => ({
  getTerrain: () => (terrain ? { source: 'dem' } : null), getCenter: () => ({ lng: 23.58, lat: 46.77 }),
  queryTerrainElevation: ([lng, lat]: [number, number]) => elev(lng, lat),
}) as never;

describe('the fog floor after a cut', () => {
  it('0 m without 3D terrain (as before)', () => { expect(terrainFloor(at(() => null, false))).toBe(0); });
  it('null while the terrain under the view is not loaded (not 0 m)', () => {
    expect(terrainFloor(at(() => null))).toBeNull();
  });
  it('the valley floor once it is', () => {
    expect(terrainFloor(at((_, lat) => 330 + (lat - 46.77) * 10000))).toBeLessThan(330);
    expect(terrainFloor(at(() => 342))).toBe(342);
  });
  it('the layer draws no fog while the floor is unknown, then measures it itself', () => {
    let elev: number | null = null;
    const layer = new HeightFogLayer({ ...HEIGHT_FOG, enabled: true, base: -1 }, '#ffffff', () => elev);
    expect(layer.ready).toBe(true);
    layer.floorUnknown();
    expect(layer.ready).toBe(false);
    elev = 335; layer.setFloor(elev);
    expect(layer.ready).toBe(true);
    // A fixed floor (base >= 0) never waits.
    const fixed = new HeightFogLayer({ ...HEIGHT_FOG, enabled: true, base: 300 }, '#ffffff');
    fixed.floorUnknown();
    expect(fixed.ready).toBe(true);
  });
});
