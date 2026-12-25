import { describe, expect, it } from 'vitest';
import { photoPose, planarPose, type GroundPoint } from './photo-pose';

/** A synthetic camera: at (x, y, z), heading `bearing`, looking `down` degrees below the horizon, focal f, W x H. */
function shoot(cam: { x: number; y: number; z: number; bearing: number; down: number; f: number; W: number; H: number }, ground: [number, number][]): GroundPoint[] {
  const b = (cam.bearing * Math.PI) / 180, d = (cam.down * Math.PI) / 180;
  const fwd = [Math.sin(b) * Math.cos(d), Math.cos(b) * Math.cos(d), -Math.sin(d)];
  const right = [Math.cos(b), -Math.sin(b), 0];
  const down = [fwd[1] * right[2] - fwd[2] * right[1], fwd[2] * right[0] - fwd[0] * right[2], fwd[0] * right[1] - fwd[1] * right[0]];
  return ground.map(([X, Y]) => {
    const v = [X - cam.x, Y - cam.y, -cam.z];
    const xc = v[0] * right[0] + v[1] * right[1] + v[2] * right[2];
    const yc = v[0] * down[0] + v[1] * down[1] + v[2] * down[2];
    const zc = v[0] * fwd[0] + v[1] * fwd[1] + v[2] * fwd[2];
    return { px: [cam.W / 2 + (cam.f * xc) / zc, cam.H / 2 + (cam.f * yc) / zc], at: [X, Y] };
  });
}

const GROUND: [number, number][] = [[0, 40], [30, 45], [-25, 60], [10, 80], [40, 90], [-10, 120], [25, 30]];

describe('where the photographer stood', () => {
  it('recovers a known camera from ground points, with no error', () => {
    const cam = { x: 5, y: -10, z: 1.7, bearing: 10, down: 4, f: 1500, W: 1920, H: 1282 };
    const p = photoPose(shoot(cam, GROUND), cam.W, cam.H, { freeHeight: true, freeRoll: true })!;
    expect(p).not.toBeNull();
    expect(p.position[0]).toBeCloseTo(5, 1);
    expect(p.position[1]).toBeCloseTo(-10, 1);
    expect(p.position[2]).toBeCloseTo(1.7, 1);
    expect(p.bearing).toBeCloseTo(10, 1);
    expect(p.pitch).toBeCloseTo(86, 1);
    expect(Math.abs(p.roll)).toBeLessThan(0.1);
    expect(p.focal).toBeCloseTo(1500, -1);
    expect(p.error).toBeLessThan(0.05);
    // The planar resection alone gets it too, exactly.
    expect(planarPose(shoot(cam, GROUND), cam.W, cam.H)!.position[2]).toBeCloseTo(1.7, 3);
  });

  it('reports the error when the points are off', () => {
    // A photographer standing in the street: the ground points crowd near the horizon.
    const cam = { x: 0, y: 0, z: 1.6, bearing: 5, down: 2, f: 1600, W: 1920, H: 1282 };
    const pts = shoot(cam, GROUND).map((p, i) => ({ ...p, px: [p.px[0] + (i % 2 ? 6 : -6), p.px[1] + (i % 3 ? 5 : -5)] as [number, number] }));
    const pose = photoPose(pts, cam.W, cam.H)!;
    expect(pose.error).toBeGreaterThan(2);
    expect(pose.error).toBeLessThan(10);
    expect(Math.hypot(pose.position[0], pose.position[1])).toBeLessThan(5);
    expect(Math.abs(pose.bearing - 5)).toBeLessThan(2);
  });

  it('needs four points', () => {
    expect(photoPose(shoot({ x: 0, y: 0, z: 2, bearing: 0, down: 5, f: 1000, W: 1000, H: 800 }, GROUND.slice(0, 3)), 1000, 800)).toBeNull();
  });
});
