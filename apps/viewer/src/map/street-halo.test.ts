// The halo's data-driven opacity set once per value, again after a
// style reload (a new layer object), never on every clock tick.
import { describe, expect, it } from 'vitest';
import { setStreetHalo } from './streets';

function fakeMap() {
  let layer = { id: 'x' }, sets = 0;
  const m = { getLayer: () => layer, setPaintProperty: () => { sets++; }, getStyle: () => ({ layers: [] }) };
  return { m: m as never, sets: () => sets, reload: () => { layer = { id: 'x' }; } };
}
const sun = (altitude: number) => ({ altitude, azimuth: 180, day: 1, night: 0, golden: 0 }) as never;

describe('the street halo', () => {
  it('the same light: not set again; another light or a reloaded style: set', () => {
    const f = fakeMap();
    setStreetHalo(f.m, sun(30)); const once = f.sets();
    expect(once).toBeGreaterThan(0);
    for (let i = 0; i < 50; i++) setStreetHalo(f.m, sun(30 + i * 0.1));
    expect(f.sets()).toBe(once);
    setStreetHalo(f.m, sun(-5)); expect(f.sets()).toBeGreaterThan(once);
    const after = f.sets(); f.reload(); setStreetHalo(f.m, sun(-5)); expect(f.sets()).toBeGreaterThan(after);
  });
});
