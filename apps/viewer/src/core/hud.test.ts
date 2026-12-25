// The mini-globe: the inverse orthographic projection around the place.
import { describe, expect, it } from 'vitest';
import { HUD, orthoInverse, telemetry, viewLine } from './hud';

describe('hud mini-globe', () => {
  it('puts the place at the centre and the limb at 90 degrees away', () => {
    const [c0, c1] = orthoInverse(0, 0, 23.6, 46.77)!;
    expect(c0).toBeCloseTo(23.6, 9); expect(c1).toBeCloseTo(46.77, 9);
    const [lng, lat] = orthoInverse(1, 0, 0, 0)!;
    expect(lng).toBeCloseTo(90, 6); expect(lat).toBeCloseTo(0, 6);
    expect(orthoInverse(0, 1, 0, 0)![1]).toBeCloseTo(90, 6);
    expect(orthoInverse(0.8, 0.8, 0, 0)).toBeNull();
  });
  it('wraps the longitude across the antimeridian', () => {
    const [lng] = orthoInverse(0.5, 0, 170, 0)!;
    expect(lng).toBeCloseTo(-160, 6);
  });
});

describe('tactical HUD telemetry', () => {
  it('the clock in UTC, the centre with hemispheres, zoom, heading and tilt', () => {
    expect(telemetry(new Date('2026-10-20T11:00:00Z'), { lng: 23.5895, lat: 46.7698, zoom: 14.24, bearing: -30, pitch: 60 }))
      .toBe('UTC 2026-10-20 11:00 · N46.7698 E023.5895 · Z14.2 · HDG 330 · TILT 60');
    expect(telemetry(new Date('2026-10-20T11:00:00Z'), { lng: -73.9857, lat: 40.7484, zoom: 15, bearing: 5, pitch: 0 }))
      .toBe('UTC 2026-10-20 11:00 · N40.7484 W073.9857 · Z15.0 · HDG 005 · TILT 00');
  });
  it('without a clock it says so', () => {
    expect(telemetry(null, { lng: 0, lat: 0, zoom: 2, bearing: 0, pitch: 0 }).startsWith('UTC -- · ')).toBe(true);
  });
  it('off by default', () => {
    expect(HUD.tactical).toBe(false);
    expect(HUD.tacticalMode).toBe('normal');
  });
});

describe('the view line', () => {
  it('says 2D or 3D, the zoom, the tilt when tilted, the bearing', () => {
    expect(viewLine({ zoom: 16.24, pitch: 60, bearing: -20 })).toBe('3D · z16.2 · 60° · 340°');
    expect(viewLine({ zoom: 12, pitch: 2, bearing: 0 })).toBe('2D · z12.0 · 0°');
    expect(viewLine(undefined)).toBe('-');
  });
});
