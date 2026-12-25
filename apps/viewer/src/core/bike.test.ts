import { describe, expect, it } from 'vitest';
import { bikeAttitude, bikeWay, POV } from './bike';
import { chaseCamera, nearestRoad, toLocal, type Segment } from './drive';

describe('where a bicycle may go', () => {
  it('never on motorways, trunk roads, steps, tunnels or where bicycle=no', () => {
    expect(bikeWay({ class: 'motorway' })).toBeNull();
    expect(bikeWay({ class: 'trunk' })).toBeNull();
    expect(bikeWay({ class: 'path', subclass: 'steps' })).toBeNull();
    expect(bikeWay({ class: 'primary', brunnel: 'tunnel' })).toBeNull();
    expect(bikeWay({ class: 'primary', bicycle: 'no' })).toBeNull();
    expect(bikeWay({ class: 'minor', access: 'private' })).toBeNull();
  });
  it('on footways only where bicycles are allowed', () => {
    expect(bikeWay({ class: 'path', subclass: 'footway' })).toBeNull();
    expect(bikeWay({ class: 'path', subclass: 'footway', bicycle: 'yes' })).toEqual({ width: 3, pref: 2 });
    expect(bikeWay({ class: 'path', subclass: 'pedestrian', bicycle: 'designated' })).toEqual({ width: 3, pref: 6 });
  });
  it('prefers a cycle track, then a quiet street, then a busy road', () => {
    const track = bikeWay({ class: 'path', subclass: 'cycleway' })!, quiet = bikeWay({ class: 'minor' })!, busy = bikeWay({ class: 'primary' })!;
    expect(track.pref).toBeGreaterThan(quiet.pref);
    expect(quiet.pref).toBeGreaterThan(busy.pref);
    expect(bikeWay({ class: 'minor', access: 'no', bicycle: 'yes' })).not.toBeNull();
  });
  it('the pull goes to the cycle track beside a road even when the road is a little nearer', () => {
    const road: Segment = { ax: -50, ay: 0, bx: 50, by: 0, halfWidth: 7, pref: 0 };
    const track: Segment = { ax: -50, ay: 4, bx: 50, by: 4, halfWidth: 1.5, pref: 6 };
    expect(nearestRoad(0, 1, [road, track])!.y).toBe(4);
    // Without a preference (the car) the nearest wins.
    expect(nearestRoad(0, 1, [{ ...road, pref: undefined }, { ...track, pref: undefined }])!.y).toBe(0);
  });
  it('leans into a turn, at most 20 degrees, and not at all with reduced motion', () => {
    const a = { x: 0, y: 0, alt: 0, heading: 0, speed: 5 }, b = { ...a, heading: 10 };
    expect(bikeAttitude(a, b, 0.5).roll).toBeGreaterThan(5);
    expect(bikeAttitude(a, { ...a, heading: 90 }, 0.1).roll).toBe(20);
    expect(bikeAttitude(a, b, 0.5, true).roll).toBe(0);
  });
  it("puts the rider's eye on the bicycle, 1.5 m up", () => {
    const origin: [number, number] = [23.566, 46.768];
    const cam = chaseCamera({ x: 0, y: 0, alt: 0, heading: 90, speed: 0 }, origin, 'bike', 1080, 0, POV);
    const [x, y] = toLocal(origin, cam.lng, cam.lat);
    // The view centre lies straight ahead (east), where the eye's ray meets the ground; the eye is that far behind it.
    expect(Math.abs(y)).toBeLessThan(0.01);
    expect(x).toBeCloseTo(POV.height * Math.tan((POV.pitch * Math.PI) / 180), 1);
    expect(cam.pitch).toBe(82);
    expect(cam.zoom).toBeGreaterThan(22);
  });
});
