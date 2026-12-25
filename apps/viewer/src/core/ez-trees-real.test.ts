// Realism: the street rows keep the trees the data has where they stand, stay off the buildings and stand on
// the pavement by the street's class.
import { describe, expect, it } from 'vitest';
import { STREET_TREES, streetTreesAlong, type StreetTreesLook } from './ez-trees';

const c = STREET_TREES.centre, M_LAT = 110540, kx = 111320 * Math.cos((c[1] * Math.PI) / 180);
const at = (x: number, y: number): [number, number] => [c[0] + x / kx, c[1] + y / M_LAT];
const local = (t: { lng: number; lat: number }) => [(t.lng - c[0]) * kx, (t.lat - c[1]) * M_LAT];
const line = [at(-150, 0), at(150, 0)];
const look: StreetTreesLook = { ...STREET_TREES, enabled: true, sideBy: { primary: 11, residential: 6 }, gap: 5, clear: 1.5 };

describe('streetTreesAlong with the data', () => {
  it('stands each row at its class distance from the axis', () => {
    const p = streetTreesAlong([line], look, [], { classOf: ['primary'] }), r = streetTreesAlong([line], look, [], { classOf: ['residential'] });
    for (const t of p) expect(Math.abs(Math.abs(local(t)[1]) - 11)).toBeLessThan(0.01);
    for (const t of r) expect(Math.abs(Math.abs(local(t)[1]) - 6)).toBeLessThan(0.01);
  });
  it('keeps the real trees (never thinned, the canopy height kept) and leaves a gap around them', () => {
    const real = [{ lng: at(0, 6)[0], lat: at(0, 6)[1], kind: 'osm' as const }, { lng: at(30, -6)[0], lat: at(30, -6)[1], h: 21, kind: 'canopy' as const }];
    const out = streetTreesAlong([line], { ...look, max: 3 }, [], { classOf: ['residential'], real });
    const kept = out.filter((t) => t.real);
    expect(kept.length).toBe(2);
    expect(kept.find((t) => t.real === 'canopy')!.h).toBe(21);
    for (const t of out.filter((t) => !t.real)) for (const r of kept) expect(Math.hypot(local(t)[0] - local(r)[0], local(t)[1] - local(r)[1])).toBeGreaterThan(4.9);
  });
  it('puts no row tree in a building or within `clear` metres of one', () => {
    const b = [[at(-20, 3), at(20, 3), at(20, 30), at(-20, 30), at(-20, 3)]];
    const out = streetTreesAlong([line], look, [], { classOf: ['residential'], buildings: [b] });
    for (const t of out) { const [x, y] = local(t); expect(x >= -21.5 && x <= 21.5 && y >= 1.5 && y <= 31.5).toBe(false); }
    expect(out.length).toBeGreaterThan(10);
  });
  it('is the same every time (hash, no Math.random)', () => {
    expect(streetTreesAlong([line], look, [], { classOf: ['primary'] })).toEqual(streetTreesAlong([line], look, [], { classOf: ['primary'] }));
  });
});
