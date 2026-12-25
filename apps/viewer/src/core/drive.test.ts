// Driving and flying: the car's model, the pull onto the streets, the plane, the recording.
import { describe, expect, it } from 'vitest';
import { laneOffset, rightOf, attitude, ribbon, trailFrom, CAR, CHASE, chaseCamera, degreesBelowCentre, zoomForEyeHeight, IDLE, keepOnRoad, nearestRoad, PLANE, recordFrame, recordingSeconds, stateAt, stepCar, stepPlane, toLngLat, toLocal, turn, type Recording, type Vehicle } from './drive';

const still: Vehicle = { x: 0, y: 0, alt: 0, heading: 0, speed: 0 };
const run = (v: Vehicle, input: Partial<typeof IDLE>, seconds: number, step = (s: Vehicle, i: typeof IDLE, dt: number) => stepCar(s, i, dt)) => {
  let s = v;
  for (let t = 0; t < seconds; t += 1 / 60) s = step(s, { ...IDLE, ...input }, 1 / 60);
  return s;
};

describe('stepCar', () => {
  it('accelerates with the throttle, tops out at the maximum, rolls to a stop without it', () => {
    const fast = run(still, { throttle: 1 }, 10);
    expect(fast.speed).toBeCloseTo(CAR.maxSpeed, 1);
    expect(fast.y).toBeGreaterThan(100);
    expect(fast.x).toBeCloseTo(0, 5);
    const rolled = run(fast, {}, 8);
    expect(rolled.speed).toBe(0);
  });
  it('brakes to zero and never past it; reverses slowly', () => {
    const fast = run(still, { throttle: 1 }, 5);
    expect(run(fast, { brake: true }, 3).speed).toBe(0);
    expect(run(still, { throttle: -1 }, 5).speed).toBeCloseTo(-CAR.reverseSpeed, 1);
  });
  it('steers right with +1 and left with -1, and not at all when standing', () => {
    expect(run(still, { steer: 1 }, 1).heading).toBe(0);
    const moving = { ...still, speed: 8 };
    expect(run(moving, { steer: 1, throttle: 0.4 }, 1).heading).toBeGreaterThan(20);
    expect(run(moving, { steer: -1, throttle: 0.4 }, 1).heading).toBeLessThan(340);
  });
  it('a second straight north at 10 m/s is 10 m north', () => {
    const v = stepCar({ ...still, speed: 10 }, IDLE, 1, { ...CAR, drag: 0 });
    expect(v.y).toBeCloseTo(10, 6);
  });
});

describe('nearestRoad / keepOnRoad', () => {
  const road = [{ ax: 0, ay: -50, bx: 0, by: 50, halfWidth: 4 }];
  it('projects onto the segment, clamped to its ends, with the road heading', () => {
    const n = nearestRoad(3, 10, road)!;
    expect([n.x, n.y, n.d, n.heading]).toEqual([0, 10, 3, 0]);
    expect(nearestRoad(3, 80, road)!.y).toBe(50);
    expect(nearestRoad(0, 0, [])).toBeNull();
  });
  it('the lane: the middle of the first lane that fits the asphalt, right of the centre line, right of the way the car goes', () => {
    expect(laneOffset(6)).toBeCloseTo(1.875); expect(laneOffset(2.75)).toBeCloseTo(1.625); expect(laneOffset(0)).toBe(0);
    const north = rightOf({ x: 0, y: 10, heading: 0 }, 10, 1.65);
    expect(north.x).toBeCloseTo(1.65); expect(north.y).toBeCloseTo(10); expect(north.heading).toBe(0);
    const south = rightOf({ x: 0, y: 10, heading: 0 }, 170, 1.65);
    expect(south.x).toBeCloseTo(-1.65); expect(south.heading).toBe(180);
  });
  it('a moving car on the carriageway drifts into its lane, a standing one stays', () => {
    const moving = keepOnRoad({ ...still, x: 0, y: 0, speed: 10 }, road, 0.1);
    expect(moving.x).toBeGreaterThan(0); expect(moving.x).toBeLessThan(laneOffset(4));
    let v = { ...still, x: 0, y: 0, speed: 10 };
    for (let i = 0; i < 300; i++) v = keepOnRoad(v, road, 1 / 60);
    expect(v.x).toBeCloseTo(laneOffset(4), 1);
    expect(keepOnRoad({ ...still, x: 0, y: 0 }, road, 0.1).x).toBe(0);
  });
  it('leaves a car on the carriageway alone when the lane pull is off, pulls one off it back, and never lets it past the margin', () => {
    const on = { ...still, x: 2, y: 0, speed: 10 };
    expect(keepOnRoad(on, road, 1 / 60, 4, 3, 0)).toEqual(on);
    const off = { ...still, x: 9, y: 0, speed: 10 };
    const back = keepOnRoad(off, road, 1 / 60);
    expect(back.x).toBeLessThan(9);
    expect(back.x).toBeLessThanOrEqual(7);
    expect(back.speed).toBeLessThan(10);
    expect(keepOnRoad({ ...still, x: 40, y: 0, speed: 10 }, road, 1 / 60).x).toBeLessThanOrEqual(7);
  });
});

describe('stepPlane', () => {
  const fly = (v: Vehicle, input: Partial<typeof IDLE>, seconds: number, ground = 300) => run(v, input, seconds, (s, i, dt) => stepPlane(s, i, dt, ground));
  it('stays on the ground until take-off speed, then climbs', () => {
    const grounded = { ...still, alt: 300 };
    const slow = fly(grounded, { throttle: 1, climb: 1 }, 2);
    expect(slow.speed).toBeLessThan(PLANE.takeoff);
    expect(slow.alt).toBe(300);
    const up = fly(grounded, { throttle: 1, climb: 1 }, 15);
    expect(up.alt).toBeGreaterThan(320);
  });
  it('descends to the ground and rolls to a stop', () => {
    const airborne = { ...still, alt: 400, speed: 60 };
    const landed = fly(airborne, { throttle: 0, climb: -1 }, 40);
    expect(landed.alt).toBeCloseTo(300, 6);
    expect(landed.speed).toBe(0);
  });
  it('holds its speed in the air without a key, slows with S, rolls to a stop on the ground', () => {
    const cruise = fly({ ...still, alt: 500, speed: 60 }, {}, 10);
    expect(cruise.speed).toBeCloseTo(60, 5);
    expect(fly({ ...still, alt: 500, speed: 60 }, { throttle: -1 }, 5).speed).toBeLessThan(40);
    expect(fly({ ...still, alt: 300, speed: 20 }, {}, 5).speed).toBe(0);
  });
  it('turns only when it flies or rolls', () => {
    expect(fly({ ...still, alt: 300 }, { steer: 1 }, 1).heading).toBe(0);
    expect(fly({ ...still, alt: 400, speed: 60 }, { steer: 1, throttle: 1 }, 1).heading).toBeCloseTo(PLANE.turnRate, 0);
  });
});

describe('local frame, camera, turn', () => {
  it('round-trips lng / lat through local metres', () => {
    const o: [number, number] = [23.59, 46.77];
    const [x, y] = toLocal(o, 23.6, 46.78);
    expect(x).toBeGreaterThan(700); expect(y).toBeCloseTo(1113.2, 0);
    const [lng, lat] = toLngLat(o, x, y);
    expect(lng).toBeCloseTo(23.6, 9); expect(lat).toBeCloseTo(46.78, 9);
  });
  it('the chase camera looks the way the car goes, from behind and close; the plane from a fixed height above it', () => {
    const c = chaseCamera({ ...still, heading: 90, speed: 10 }, [23.59, 46.77], 'car', 1080);
    expect(c.bearing).toBe(90); expect(c.lng).toBeGreaterThan(23.59); expect(c.pitch).toBe(72);
    expect(c.zoom).toBeGreaterThan(17); expect(c.zoom).toBeLessThan(19);
    const low = chaseCamera({ ...still, alt: 350, heading: 0, speed: 60 }, [23.59, 46.77], 'plane', 1080, 300);
    const high = chaseCamera({ ...still, alt: 900, heading: 0, speed: 60 }, [23.59, 46.77], 'plane', 1080, 300);
    expect(low.pitch).toBe(55); expect(high.zoom).toBeLessThan(low.zoom); expect(low.zoom).toBeLessThan(c.zoom);
    expect(high.lat).toBeGreaterThan(low.lat); // the view centre moves further ahead as the plane climbs
  });
  it('the plane sits the asked degrees below the middle of the frame, at any height', () => {
    for (const alt of [320, 500, 1200]) {
      const p = CHASE.plane;
      const cam = chaseCamera({ ...still, alt, heading: 0, speed: 60 }, [23.59, 46.77], 'plane', 1080, 300);
      const [, aheadM] = toLocal([23.59, 46.77], cam.lng, cam.lat);        // the view centre, north of the plane
      const eye = p.height + (alt - 300);
      const eyeBehindCentre = eye * Math.tan(p.pitch * Math.PI / 180);
      const planeFromEye = eyeBehindCentre - aheadM;
      expect(planeFromEye).toBeGreaterThan(0);                               // in front of the eye
      expect(degreesBelowCentre(planeFromEye, p.height, p.pitch)).toBeCloseTo(p.below, 3);
    }
  });
  it('a higher eye means a smaller zoom; a taller view needs a larger one for the same eye height; the scale is MapLibre\'s (512 px world)', () => {
    // Straight down over the equator from 78,271 m, a 1080 px view: the centre pixel is 78271 / 1620 m, i.e. zoom 1620/1 ... checked by the ratio below
    expect(Math.pow(2, zoomForEyeHeight(1000, 0, 0, 1080))).toBeCloseTo(78271.51696 / (1000 / (0.5 * 1080 / Math.tan(0.6435011087932844 / 2))), 3);
    expect(zoomForEyeHeight(100, 60, 46.77, 1080)).toBeGreaterThan(zoomForEyeHeight(400, 60, 46.77, 1080));
    expect(zoomForEyeHeight(100, 60, 46.77, 2160)).toBeCloseTo(zoomForEyeHeight(100, 60, 46.77, 1080) + 1, 6);
  });
  it('turn is the shortest signed way round', () => {
    expect(turn(350, 10)).toBe(20); expect(turn(10, 350)).toBe(-20); expect(turn(0, 180)).toBe(-180);
  });
});

describe('recording', () => {
  it('stores a state per tick, fills gaps, and replays by interpolation with headings the short way round', () => {
    const rec: Recording = { origin: [23.59, 46.77], kind: 'car', rate: 20, frames: [] };
    recordFrame(rec, { ...still, heading: 350 }, 0);
    recordFrame(rec, { ...still, x: 10, heading: 10, speed: 5 }, 0.5);
    expect(rec.frames).toHaveLength(11);
    expect(recordingSeconds(rec)).toBeCloseTo(0.5);
    const mid = stateAt(rec, 0.475)!;
    expect(mid.x).toBeCloseTo(5);
    expect(mid.heading).toBeCloseTo(0, 5);
    expect(stateAt(rec, 99)!.x).toBe(10);
    expect(stateAt({ ...rec, frames: [] }, 0)).toBeNull();
  });
});

describe('attitude, trail, ribbon', () => {
  it('the plane banks into a right turn and pitches up when climbing; the car leans and dips a little', () => {
    const a = attitude({ ...still, heading: 0, speed: 60, alt: 500 }, { ...still, heading: 2, speed: 60, alt: 501 }, 0.1, 'plane');
    expect(a.roll).toBeGreaterThan(20); expect(a.pitch).toBeGreaterThan(5);
    const c = attitude({ ...still, heading: 0, speed: 20 }, { ...still, heading: 2, speed: 18 }, 0.1, 'car');
    expect(c.roll).toBeLessThan(0); expect(c.pitch).toBeLessThan(0);
    expect(attitude(still, still, 0, 'car')).toEqual({ roll: 0, pitch: 0 });
  });
  it('the trail is the last seconds of the recording, oldest first, and the ribbon fades from old to new', () => {
    const rec: Recording = { origin: [23.59, 46.77], kind: 'plane', rate: 20, frames: [] };
    for (let i = 0; i <= 200; i++) recordFrame(rec, { ...still, x: i * 3, alt: 500, speed: 60 }, i / 20);
    const tr = trailFrom(rec, 10, 2, 0.5);
    expect(tr).toHaveLength(5);
    expect(tr[0].x).toBeLessThan(tr[4].x);
    const r = ribbon(tr, 2);
    expect(r.positions.length).toBe(4 * 6 * 3);
    expect(r.alphas[0]).toBe(0); expect(r.alphas[r.alphas.length - 1]).toBe(1);
    expect(ribbon([still], 2).positions.length).toBe(0);
  });
});

describe('the car never drives into the water (finish F0)', async () => {
  const { offWater, onWater } = await import('./drive');
  // A river 40 m wide across the map, an island in it, a bridge over it and a quay road along its bank.
  const river: [number, number][][] = [[[-500, -20], [500, -20], [500, 20], [-500, 20], [-500, -20]], [[100, -5], [120, -5], [120, 5], [100, 5], [100, -5]]];
  const bridge = { ax: 0, ay: -60, bx: 0, by: 60, halfWidth: 5, bridge: true };
  const quay = { ax: -500, ay: 24, bx: 500, by: 24, halfWidth: 4 };
  const car = (x: number, y: number) => ({ x, y, alt: 0, heading: 180, speed: 10 });

  it('knows the water from the island', () => {
    expect(onWater(50, 0, [river])).toBe(true);
    expect(onWater(110, 0, [river])).toBe(false);
    expect(onWater(50, 30, [river])).toBe(false);
  });

  it('stops the car at the edge of the river, keeps it on a bridge', () => {
    expect(offWater(car(-200, 21), car(-200, 18), [river], [quay])).toEqual({ ...car(-200, 21), speed: 0 });
    expect(offWater(car(0, 21), car(0, 18), [river], [bridge, quay])).toEqual(car(0, 18));
    expect(offWater(car(-200, 30), car(-200, 26), [river], [quay])).toEqual(car(-200, 26));
    expect(offWater(car(-200, 21), car(-200, 18), [], [quay])).toEqual(car(-200, 18));
  });
});
