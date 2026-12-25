import { describe, expect, it } from 'vitest';
import { CHASE_PRESETS, SPEED_FOV, SPEED_FOV_MAX, chaseCamera, chaseFov, chaseRig, timedPose, type Pose } from './chase-camera';
import { followCamera, followFov, followedCar, type Follow } from './follow';
import { fovAt, usesFov } from './step-fov';
import { rideAt } from './video-timeline';
import type { Story } from './stories';

// Track 3878 of the afternoon window from 18:00:19, as scripts/bake-track-follow.mts baked it.
const line: [number, number][] = [[23.5073404, 46.7482142], [23.5064927, 46.7480128], [23.5063667, 46.7479842], [23.5062927, 46.7479675], [23.5062612, 46.7479603], [23.5062506, 46.7479579]];
const times = [0, 5, 6, 7, 8, 10];
const follow: Follow = { line, times, lane: 0, vehicle: 'moto', chase: { mode: 'chase' } };
const metres = (a: number[], b: number[]) => Math.hypot((a[0] - b[0]) * 111320 * Math.cos((a[1] * Math.PI) / 180), (a[1] - b[1]) * 110540);

describe('a timed line (follow.times)', () => {
  it('is on the track at the track\'s own seconds, at the stretch\'s speed', () => {
    const a = timedPose(line, times, 0), b = timedPose(line, times, 5), mid = timedPose(line, times, 2.5);
    expect([a.lng, a.lat]).toEqual(line[0]);
    expect([b.lng, b.lat]).toEqual(line[1]);
    expect(metres([mid.lng, mid.lat], line[0])).toBeCloseTo(metres(line[1], line[0]) / 2, 3);
    expect(mid.speed).toBeCloseTo(metres(line[1], line[0]) / 5, 3);
    expect(mid.speed).toBeGreaterThan(12);
  });
  it('brakes into the queue and stands: slower on every stretch, under 0.5 m/s in the last two seconds, held after the end', () => {
    const v = [2.5, 5.5, 6.5, 7.5, 9].map((t) => timedPose(line, times, t).speed);
    for (let i = 1; i < v.length; i++) expect(v[i]).toBeLessThan(v[i - 1]);
    expect(v[v.length - 1]).toBeLessThan(0.5);
    const end = timedPose(line, times, 12);
    expect([end.lng, end.lat]).toEqual(line[line.length - 1]);
    expect(end.speed).toBe(0);
  });
  it('heads west along the street the whole way (towards Floresti), also while standing', () => {
    for (const t of [0, 3, 6, 8, 9.9, 12]) { const b = timedPose(line, times, t).bearing; expect(b).toBeGreaterThan(235); expect(b).toBeLessThan(270); }
  });
  it('is what the followed car and the ride read', () => {
    const c = followedCar(follow, 6.5, 18);
    expect(c.lng).toBeCloseTo(timedPose(line, times, 6.5).lng, 9);
    const story = { steps: [{ duration: 10, follow, t: '2026-11-24T18:00' }] } as unknown as Story;
    const r = rideAt(story, 6.5)!;
    expect(r.moto).toBe(true);
    expect(r.speed).toBeCloseTo(timedPose(line, times, 6.5).speed, 9);
    expect(r.distance).toBeCloseTo(timedPose(line, times, 6.5).s, 9);
  });
});

describe('the chase camera (after slop-newyork js/cameras.js)', () => {
  const pose = (t: number): Pose => timedPose(line, times, t);
  it('sits behind and above the vehicle at the preset\'s distances, looking ahead of it', () => {
    const key = {}, r = chaseRig(key, { mode: 'chase' }, pose, 3, 10), p = CHASE_PRESETS.chase;
    const h = (pose(3).bearing * Math.PI) / 180, back = -(r.eye[0] * Math.sin(h) + r.eye[1] * Math.cos(h));
    expect(back).toBeCloseTo(p.back, 2);
    expect(r.eye[2]).toBeCloseTo(p.height, 6);
    expect(r.look[0] * Math.sin(h) + r.look[1] * Math.cos(h)).toBeCloseTo(p.ahead, 2);
  });
  it('the action preset is low and to the right', () => {
    const r = chaseRig({}, { mode: 'action' }, pose, 3, 10), h = (pose(3).bearing * Math.PI) / 180;
    expect(r.eye[0] * Math.cos(h) - r.eye[1] * Math.sin(h)).toBeCloseTo(CHASE_PRESETS.action.side, 2);
    expect(r.eye[2]).toBeCloseTo(0.92, 6);
  });
  it('widens the field of view with the speed, eased, and narrows as the vehicle stops', () => {
    const key = {}, c = { mode: 'chase' as const };
    expect(chaseFov(key, c, pose, 2, 10)).toBeCloseTo(56 + pose(2).speed * SPEED_FOV, 3);
    const f = [5, 6, 7, 8, 9, 10].map((t) => chaseFov(key, c, pose, t, 10));
    for (let i = 1; i < f.length; i++) expect(f[i]).toBeLessThan(f[i - 1]);
    expect(f[f.length - 1]).toBeLessThan(57.5);
    expect(chaseFov({}, c, () => ({ lng: 23.5, lat: 46.7, bearing: 0, speed: 80 }), 5, 10)).toBeCloseTo(56 + SPEED_FOV_MAX, 6);
  });
  it('gives the map a camera within its range, looking along the street, the same for the same second', () => {
    for (const t of [0, 2.5, 5, 8, 10]) {
      const cam = chaseCamera(follow, follow.chase!, pose, t, 10);
      expect(cam[4]).toBeLessThanOrEqual(84);
      expect(cam[4]).toBeGreaterThan(75);
      expect(Math.abs(((cam[3] - pose(t).bearing + 540) % 360) - 180)).toBeLessThan(2);
      expect(cam[2]).toBeGreaterThan(19);
      expect(cam[2]).toBeLessThan(23);
      // The view's centre is ahead of the vehicle, on the street.
      expect(metres([cam[0], cam[1]], [pose(t).lng, pose(t).lat])).toBeLessThan(30);
      expect(chaseCamera(follow, follow.chase!, pose, t, 10)).toEqual(cam);
    }
  });
  it('moves without a jump from frame to frame (no step over 0.6 m of the centre, 0.5 degrees, 0.02 zoom levels at 60 fps)', () => {
    let prev = followCamera(follow, 0, 10, 18);
    for (let k = 1; k <= 600; k++) {
      const cam = followCamera(follow, k / 60, 10, 18);
      expect(metres([cam[0], cam[1]], [prev[0], prev[1]])).toBeLessThan(0.6);
      expect(Math.abs(cam[3] - prev[3])).toBeLessThan(0.5);
      expect(Math.abs(cam[2] - prev[2])).toBeLessThan(0.02);
      prev = cam;
    }
  });
  it('is the step\'s field of view in the clip, and the next step starts from where it ended', () => {
    const story = { steps: [{ duration: 2, cam: [23.53, 46.754, 13.6, 75, 58] }, { duration: 10, fly: 2.5, follow }, { duration: 4, cam: [23.53, 46.754, 13.6, 75, 58] }] } as unknown as Story;
    expect(usesFov(story)).toBe(true);
    expect(fovAt(story, 2 + 4)).toBeCloseTo(followFov(follow, 4, 10)!, 9);
    expect(fovAt(story, 2 + 0.001)).toBeLessThan(40);
    expect(fovAt(story, 12.0001)).toBeCloseTo(followFov(follow, 10, 10)!, 1);
    expect(fovAt(story, 16)).toBeCloseTo(36.87, 2);
  });
});
