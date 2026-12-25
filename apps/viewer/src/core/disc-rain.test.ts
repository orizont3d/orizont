// The rain falls inside the disc's cylinder, the same on every run (the clip's clock), and its amounts are states
// (0 draws nothing).
import { describe, expect, it } from 'vitest';
import { DISC_RAIN, discRainOf, dropAt, dropsDrawn, fresnel, inCylinder, seedsOf, splashAt } from './disc-rain';

describe('the rain inside the disc (fx.discRain)', () => {
  it('places every drop the same way on every run (no Math.random): a pure function of the seed and t', () => {
    for (const t of [0, 1.25, 7.5, 31.2]) for (const i of [0, 7, 4999]) expect(dropAt(seedsOf(i), t, DISC_RAIN, 300)).toEqual(dropAt(seedsOf(i), t, DISC_RAIN, 300));
    expect(seedsOf(3)).toEqual(seedsOf(3));
    expect(seedsOf(3)).not.toEqual(seedsOf(4));
  });
  it('falls: lower a moment later in the same fall, at the speed asked', () => {
    const s = seedsOf(11), a = dropAt(s, 0.0, DISC_RAIN, 300);
    const dt = 0.1, b = dropAt(s, dt, DISC_RAIN, 300);
    if (b.cycle === a.cycle) expect(a.z - b.z).toBeCloseTo(DISC_RAIN.speed * dt, 6);
  });
  it('starts each fall inside the disc, in a new place each time', () => {
    const l = { ...DISC_RAIN, wind: [0, 0] as [number, number] };
    const fallT = l.height / l.speed;
    for (let i = 0; i < 2000; i++) {
      const p = dropAt(seedsOf(i), 3.7, l, 300);
      expect(inCylinder(p.x, p.y, p.z, 300, l.height)).toBe(true);
    }
    const a = dropAt(seedsOf(5), 0.5, l, 300), b = dropAt(seedsOf(5), 0.5 + fallT, l, 300);
    expect(b.cycle).toBe(a.cycle + 1);
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(0.01);
  });
  it('the cylinder test keeps the inside only (the shader discards the rest, wind-drifted drops at the rim too)', () => {
    expect(inCylinder(0, 0, 10, 300, 120)).toBe(true);
    expect(inCylinder(299, 0, 0, 300, 120)).toBe(true);
    expect(inCylinder(301, 0, 10, 300, 120)).toBe(false);
    expect(inCylinder(0, 0, 121, 300, 120)).toBe(false);
    expect(inCylinder(0, 0, -1, 300, 120)).toBe(false);
  });
  it('is a state: off or rain 0 draws no drop, the amount a share of count', () => {
    expect(dropsDrawn(DISC_RAIN)).toBe(0);
    expect(dropsDrawn({ enabled: true, rain: 0, count: 9000 })).toBe(0);
    expect(dropsDrawn({ enabled: true, rain: 1, count: 9000 })).toBe(9000);
    expect(dropsDrawn({ enabled: true, rain: 0.5, count: 9000 })).toBe(4500);
    expect(dropsDrawn({ enabled: false, rain: 1, count: 9000 })).toBe(0);
  });
  it('reads fx.discRain over the defaults', () => {
    const l = discRainOf({ discRain: { enabled: true, rain: 1, wet: 0.8 } });
    expect(l.enabled).toBe(true); expect(l.wet).toBe(0.8); expect(l.height).toBe(DISC_RAIN.height);
    expect(discRainOf(undefined)).toEqual(DISC_RAIN);
  });
  it('splashes grow and fade over the first 12% of the next fall, then nothing', () => {
    expect(splashAt(0).alpha).toBe(1);
    expect(splashAt(0.06).size).toBeGreaterThan(splashAt(0.01).size);
    expect(splashAt(0.12).alpha).toBe(0);
    expect(splashAt(0.5).alpha).toBe(0);
  });
  it('the wet ground mirrors more of the sky at a grazing view (Fresnel, F0 0.02)', () => {
    expect(fresnel(1)).toBeCloseTo(0.02, 9);
    expect(fresnel(0.4)).toBeGreaterThan(fresnel(0.9));
    expect(fresnel(0)).toBeCloseTo(1, 9);
  });
});
