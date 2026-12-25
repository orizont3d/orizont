import { describe, expect, it } from 'vitest';
import { domePoint, SUN_ARC, sunArcs, sunDiscs } from './sun-arc';

const CLUJ = { lat: 46.77, lng: 23.59, tz: 'Europe/Bucharest' };

describe('the Sun over the map', () => {
  it('puts a direction on the dome: south at noon is -y, the zenith is up', () => {
    const s = domePoint(0, 180, 100);
    expect(s[0]).toBeCloseTo(0, 6); expect(s[1]).toBeCloseTo(-100, 6); expect(s[2]).toBeCloseTo(0, 6);
    expect(domePoint(90, 0, 100)[2]).toBeCloseTo(100, 6);
  });

  it('draws a higher arc in June than in December, both on the dome', () => {
    const { day, solstices } = sunArcs('2026-10-20', CLUJ.lat, CLUJ.lng, CLUJ.tz, SUN_ARC);
    const top = (a: [number, number, number][]) => Math.max(...a.map((p) => p[2]));
    expect(top(solstices[0])).toBeGreaterThan(top(day));
    expect(top(day)).toBeGreaterThan(top(solstices[1]));
    for (const p of day) expect(Math.hypot(...p)).toBeCloseTo(SUN_ARC.radius, 3);
  });

  it('has a disc per daylight hour and the Sun now; no Moon on an ordinary day', () => {
    const discs = sunDiscs('2026-10-20T14:30', CLUJ.lat, CLUJ.lng, CLUJ.tz, SUN_ARC);
    const hours = discs.filter((d) => d.kind === 'hour');
    expect(hours.length).toBeGreaterThanOrEqual(9);
    expect(hours.length).toBeLessThanOrEqual(12);
    expect(hours.some((d) => d.label === '12')).toBe(true);
    expect(discs.filter((d) => d.kind === 'now')).toHaveLength(1);
    expect(discs.every((d) => d.moon === null)).toBe(true);
  });

  it('strings the phases of the 2 Aug 2027 eclipse, the deepest near 12:25', () => {
    const discs = sunDiscs('2027-08-02T12:25', CLUJ.lat, CLUJ.lng, CLUJ.tz, SUN_ARC);
    const phases = discs.filter((d) => d.kind === 'phase');
    expect(phases.length).toBeGreaterThan(10);
    const deepest = Math.max(...phases.map((d) => d.moon?.obscured ?? 0));
    expect(deepest).toBeGreaterThan(0.35);
    expect(discs.find((d) => d.kind === 'now')?.moon?.obscured).toBeGreaterThan(0.3);
  });
});
