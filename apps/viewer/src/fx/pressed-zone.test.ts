import { describe, expect, it } from 'vitest';
import { PRESSED_ZONE, metresToPx, signedArea, zoneEdges } from './pressed-zone';
import { fxDefaults } from '../core/fx';

// A square around VIVO!, counter-clockwise (south, east, north, west edges in that order).
const ccw: [number, number][] = [[23.539, 46.757], [23.540, 46.757], [23.540, 46.758], [23.539, 46.758], [23.539, 46.757]];

describe('The pressed zone', () => {
  it('is off by default', () => { expect(fxDefaults().pressedZone.enabled).toBe(false); expect(PRESSED_ZONE.mode).toBe('pressed'); });
  it('turns any ring clockwise, so the band sits inside', () => {
    expect(signedArea(ccw)).toBeGreaterThan(0);
    const e = zoneEdges([ccw], 180, 'pressed').features;
    expect(e).toHaveLength(4);
    const ring = [e[0].geometry.coordinates[0], ...e.map((f) => f.geometry.coordinates[1])] as [number, number][];
    expect(signedArea(ring)).toBeLessThan(0);
  });
  it('darkens the edge facing the sun when pressed, lights it when raised', () => {
    // Sun due south (180): the south edge faces it.
    const south = (fc: ReturnType<typeof zoneEdges>) => fc.features.find((f) => f.geometry.coordinates.every((c) => c[1] === 46.757))!;
    expect(south(zoneEdges([ccw], 180, 'pressed')).properties!.tone).toBe(-1);
    expect(south(zoneEdges([ccw], 180, 'pressed')).properties!.facing).toBeCloseTo(1, 6);
    expect(south(zoneEdges([ccw], 180, 'raised')).properties!.tone).toBe(1);
    const north = zoneEdges([ccw], 180, 'pressed').features.find((f) => f.geometry.coordinates.every((c) => c[1] === 46.758))!;
    expect(north.properties!.tone).toBe(1);
  });
  it('sizes the band in metres at the latitude', () => {
    expect(metresToPx(9, 16, 46.76)).toBeCloseTo(9 / 0.8187, 1);
    expect(metresToPx(9, 17, 46.76)).toBeCloseTo(2 * metresToPx(9, 16, 46.76), 6);
  });
});
