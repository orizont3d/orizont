import { describe, expect, it } from 'vitest';
import { Matrix4, PerspectiveCamera } from 'three';
import { cameraFromMatrix, gmst, moonEquatorial, skyToEarth, subsolarPoint, toUnitSphere } from './globe-math';

describe('globe math', () => {
  it('follows MapLibre: (0, 0) is +z, the north pole +y, 90 E is +x', () => {
    expect(toUnitSphere(0, 0)).toEqual([0, 0, 1]);
    expect(toUnitSphere(0, 90)[1]).toBeCloseTo(1, 12);
    expect(toUnitSphere(90, 0)[0]).toBeCloseTo(1, 12);
  });
  it('puts the sun over the Greenwich meridian at noon UTC, north in June and south in December', () => {
    const june = subsolarPoint(new Date('2026-06-21T12:00:00Z'));
    expect(Math.abs(june.lng)).toBeLessThan(1); // the equation of time: under 2 minutes in June
    expect(june.lat).toBeGreaterThan(23);
    expect(subsolarPoint(new Date('2026-12-21T12:00:00Z')).lat).toBeLessThan(-23);
    expect(Math.abs(subsolarPoint(new Date('2026-06-21T18:00:00Z')).lng + 90)).toBeLessThan(1);
    // early November the sun runs about 16 minutes ahead of the clock: at 12:00 UTC it is already 4 degrees west
    expect(subsolarPoint(new Date('2026-11-03T12:00:00Z')).lng).toBeLessThan(-3.5);
  });
  it('finds the eye of a real perspective view matrix', () => {
    const cam = new PerspectiveCamera(36, 1.6, 0.1, 50);
    cam.position.set(1.2, 2.5, 3.1);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
    const mvp = new Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    const eye = cameraFromMatrix(mvp.clone().invert().elements);
    expect(eye[0]).toBeCloseTo(1.2, 4);
    expect(eye[1]).toBeCloseTo(2.5, 4);
    expect(eye[2]).toBeCloseTo(3.1, 4);
  });
});

describe('the sky over the Earth', () => {
  it('turns once per sidereal day', () => {
    const a = gmst(new Date('2026-10-14T00:00:00Z'));
    const b = gmst(new Date(new Date('2026-10-14T00:00:00Z').getTime() + 86164090.5));
    expect(Math.abs(((b - a + 540) % 360) - 180)).toBeLessThan(0.01);
    // GMST at J2000.0 noon is 280.46 degrees
    expect(gmst(new Date('2000-01-01T12:00:00Z'))).toBeCloseTo(280.46, 1);
  });
  it('puts a star with RA = GMST over Greenwich', () => {
    const date = new Date('2026-10-14T09:30:00Z');
    expect(skyToEarth(gmst(date) / 15, 20, date)).toEqual({ lng: expect.closeTo(0, 6), lat: 20 });
  });
  it('keeps the Moon within its band of declination', () => {
    for (let i = 0; i < 30; i++) {
      const m = moonEquatorial(new Date(Date.UTC(2026, 9, 1 + i)));
      expect(Math.abs(m.dec)).toBeLessThan(29);
      expect(m.ra).toBeGreaterThanOrEqual(0);
      expect(m.ra).toBeLessThan(24);
    }
  });
});
