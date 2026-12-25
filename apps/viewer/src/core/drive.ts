// Driving and flying through the city: the pure part. A car with a bicycle model (speed with inertia, the front
// wheels steer, the turn tightens at low speed), kept on the real streets by a soft pull towards the nearest road; a
// small plane that climbs, banks and lands. Positions in local metres (x east, y north, z up) around an origin;
// headings in degrees clockwise from north, as the map's bearing.
import { laneLayout } from '../three/roads';
// A drive is recorded as states, so it can be replayed as a pure function of time.

export interface Vehicle { x: number; y: number; alt: number; heading: number; speed: number }
export interface Input { throttle: number; steer: number; brake: boolean; climb: number }
export const IDLE: Input = { throttle: 0, steer: 0, brake: false, climb: 0 };

export interface CarParams { maxSpeed: number; reverseSpeed: number; accel: number; brake: number; drag: number; wheelbase: number; maxSteer: number }
export const CAR: CarParams = { maxSpeed: 22, reverseSpeed: 4, accel: 6, brake: 12, drag: 1.2, wheelbase: 2.7, maxSteer: 32 };

export interface PlaneParams { minSpeed: number; maxSpeed: number; takeoff: number; accel: number; climbRate: number; turnRate: number; groundDrag: number; airDrag: number }
export const PLANE: PlaneParams = { minSpeed: 35, maxSpeed: 90, takeoff: 45, accel: 8, climbRate: 12, turnRate: 22, groundDrag: 10, airDrag: 2.5 };

const RAD = Math.PI / 180;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** The shortest signed turn from heading a to heading b, in degrees. */
export const turn = (a: number, b: number) => ((b - a + 540) % 360) - 180;

/** One step of the car, dt seconds. */
export function stepCar(v: Vehicle, input: Input, dt: number, p: CarParams = CAR): Vehicle {
  let speed = v.speed;
  const throttle = clamp(input.throttle, -1, 1);
  if (input.brake) speed = speed > 0 ? Math.max(0, speed - p.brake * dt) : Math.min(0, speed + p.brake * dt);
  else if (throttle > 0) speed = Math.min(p.maxSpeed, speed + p.accel * throttle * dt);
  else if (throttle < 0) speed = speed > 0.5 ? Math.max(0, speed - p.brake * 0.6 * dt) : Math.max(-p.reverseSpeed, speed + p.accel * 0.5 * throttle * dt);
  else {
    // Rolling: drag brings the car to a stop in a few seconds.
    const k = Math.exp(-p.drag * dt);
    speed *= k;
    if (Math.abs(speed) < 0.05) speed = 0;
  }
  // The front wheels: a full lock at walking pace, gentler as the car speeds up.
  const lock = p.maxSteer * clamp(input.steer, -1, 1) / (1 + Math.abs(speed) / 12);
  const dHeading = speed === 0 ? 0 : (speed / p.wheelbase) * Math.tan(lock * RAD) * dt / RAD;
  const heading = ((v.heading + dHeading) % 360 + 360) % 360;
  const mid = (v.heading + heading) / 2 * RAD;
  return { x: v.x + Math.sin(mid) * speed * dt, y: v.y + Math.cos(mid) * speed * dt, alt: v.alt, heading, speed };
}

export interface Segment { ax: number; ay: number; bx: number; by: number; halfWidth: number; /** A bridge: the car may cross water on it. */ bridge?: boolean; /** The bicycle's preference (metres of distance it is worth: a cycle track over a road). */ pref?: number }

export type VehicleKind = 'car' | 'plane' | 'bike';

/** The nearest point on the roads: its distance, the road's heading there and its half width. */
export function nearestRoad(x: number, y: number, segs: Segment[]): { x: number; y: number; d: number; heading: number; halfWidth: number; bridge?: boolean } | null {
  let best: { x: number; y: number; d: number; heading: number; halfWidth: number; bridge?: boolean } | null = null, bestPref = 0;
  for (const s of segs) {
    const dx = s.bx - s.ax, dy = s.by - s.ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? clamp(((x - s.ax) * dx + (y - s.ay) * dy) / len2, 0, 1) : 0;
    const px = s.ax + dx * t, py = s.ay + dy * t;
    const d = Math.hypot(x - px, y - py);
    if (!best || d - (s.pref ?? 0) < best.d - bestPref) { bestPref = s.pref ?? 0; best = { x: px, y: py, d, heading: ((Math.atan2(dx, dy) / RAD) % 360 + 360) % 360, halfWidth: s.halfWidth, bridge: s.bridge }; }
  }
  return best;
}

/** The lane the car keeps: the middle of the first lane right of the centre line (driving on the right), the same
 *  lane the traffic streams use (laneLayout: lanes that fit the asphalt). */
export function laneOffset(halfWidth: number): number {
  return halfWidth > 0 ? laneLayout(halfWidth).first : 0;
}

/** A point `offset` metres to the right of the road at `n`, for a car going `heading` (the road's way or against it). */
export function rightOf(n: { x: number; y: number; heading: number }, heading: number, offset: number): { x: number; y: number; heading: number } {
  const along = Math.abs(turn(heading, n.heading)) <= 90 ? n.heading : (n.heading + 180) % 360;
  const r = along * RAD;
  return { x: n.x + Math.cos(r) * offset, y: n.y - Math.sin(r) * offset, heading: along };
}

/** Keeps the car on the street: outside the carriageway it is pulled back towards the centre line (sliding along the
 *  kerb rather than stopping) and slowed a little; beyond `margin` metres past the kerb it cannot go. */
export function keepOnRoad(v: Vehicle, segs: Segment[], dt: number, pull = 4, margin = 3, lanePull = 1.2): Vehicle {
  const n = nearestRoad(v.x, v.y, segs);
  if (!n) return v;
  const over = n.d - n.halfWidth;
  if (over <= 0) {
    // On the carriageway: drift gently into the right-hand lane (steering still wins; standing, nothing moves).
    if (!lanePull || Math.abs(v.speed) < 0.5) return v;
    const target = rightOf(n, v.heading, laneOffset(n.halfWidth));
    const k = Math.min(1, lanePull * dt);
    return { ...v, x: v.x + (target.x - v.x) * k, y: v.y + (target.y - v.y) * k };
  }
  const k = Math.min(1, pull * dt);
  let x = v.x + (n.x - v.x) * k, y = v.y + (n.y - v.y) * k;
  const d2 = Math.hypot(x - n.x, y - n.y);
  const max = n.halfWidth + margin;
  if (d2 > max) { x = n.x + (x - n.x) * (max / d2); y = n.y + (y - n.y) * (max / d2); }
  return { ...v, x, y, speed: v.speed * Math.max(0.5, 1 - 1.5 * dt) };
}

/** One step of the plane, dt seconds, over ground at `ground` metres: it must run to its take-off speed before it
 *  lifts, it banks into a turn only in the air, and it rolls to a stop when it has landed. */
export function stepPlane(v: Vehicle, input: Input, dt: number, ground: number, p: PlaneParams = PLANE): Vehicle {
  const onGround = v.alt <= ground + 0.01;
  const throttle = clamp(input.throttle, -1, 1);
  // In the air the plane holds its speed without a key (trimmed): W speeds up, S slows down; on the ground it rolls
  // to a stop unless pushed, and brakes with Space.
  let speed = v.speed + p.accel * throttle * dt;
  if (onGround) speed -= (input.brake ? p.groundDrag * 2.5 : throttle <= 0 ? p.groundDrag : 0) * dt;
  else if (throttle < 0) speed -= p.airDrag * dt;
  speed = clamp(speed, 0, p.maxSpeed);
  const flying = !onGround || speed >= p.takeoff;
  // In the air the plane sinks when it is too slow; on the ground it stays down until it is fast enough.
  const climb = flying ? clamp(input.climb, -1, 1) * p.climbRate - (speed < p.minSpeed ? (p.minSpeed - speed) * 0.5 : 0) : 0;
  const alt = Math.max(ground, v.alt + climb * dt);
  const rate = flying ? p.turnRate * clamp(input.steer, -1, 1) : (speed > 1 ? p.turnRate * 0.6 * clamp(input.steer, -1, 1) : 0);
  const heading = ((v.heading + rate * dt) % 360 + 360) % 360;
  const mid = (v.heading + heading) / 2 * RAD;
  return { x: v.x + Math.sin(mid) * speed * dt, y: v.y + Math.cos(mid) * speed * dt, alt, heading, speed };
}

/** Local metres around an origin <-> lng / lat (equirectangular: fine for a city). */
export function toLocal(origin: [number, number], lng: number, lat: number): [number, number] {
  const k = Math.cos(origin[1] * RAD) * 111320;
  return [(lng - origin[0]) * k, (lat - origin[1]) * 111320];
}
export function toLngLat(origin: [number, number], x: number, y: number): [number, number] {
  const k = Math.cos(origin[1] * RAD) * 111320;
  return [origin[0] + x / k, origin[1] + y / 111320];
}

export interface Cam { lng: number; lat: number; zoom: number; bearing: number; pitch: number }

/** The chase camera: how high above the vehicle the eye sits, how steeply it looks down and, for the
 *  car, how far ahead of it the view is centred; for the plane, how many degrees below the middle of the frame the
 *  plane sits (the view centre follows from that), so it stays in the same spot of the frame at any height. */
import type { ChaseParams } from './story-card-types';
export type { ChaseParams };
export const CHASE: Record<VehicleKind, ChaseParams> = { car: { height: 110, pitch: 72, ahead: 14, below: 0 }, plane: { height: 160, pitch: 55, ahead: 0, below: 7 }, bike: { height: 9, pitch: 70, ahead: 4, below: 0 } };
export const CHASE_DEFAULTS: Readonly<Record<VehicleKind, ChaseParams>> = structuredClone(CHASE);
/** The theme's chase camera (fx.chase) over the defaults, in place: the live drive and the export both read CHASE. */
export function applyChase(fx?: { car?: Partial<ChaseParams>; plane?: Partial<ChaseParams>; bike?: Partial<ChaseParams> }) {
  for (const k of ['car', 'plane', 'bike'] as const) Object.assign(CHASE[k], CHASE_DEFAULTS[k], fx?.[k] ?? {});
}
/** MapLibre's camera: the distance from the eye to the centre is half the view height over tan(fov / 2). */
const FOV = 0.6435011087932844;

/** The zoom at which the eye is `eyeHeight` metres above the ground for a view of `viewHeightPx` pixels at `pitch`. */
export function zoomForEyeHeight(eyeHeight: number, pitch: number, lat: number, viewHeightPx: number, fov: number = FOV): number {
  const distance = eyeHeight / Math.cos(pitch * RAD);
  // At a field of view other than the map's own (radians), for the chase camera whose lens widens with the speed.
  const metresPerPixel = distance / (0.5 * viewHeightPx / Math.tan(fov / 2));
  // MapLibre's world is 512 px wide at zoom 0: 78,271.5 m per pixel at the equator, halving with each zoom.
  return Math.log2((78271.51696 * Math.cos(lat * RAD)) / metresPerPixel);
}

export function chaseCamera(v: Vehicle, origin: [number, number], kind: VehicleKind, viewHeightPx = 1080, ground = 0, params: ChaseParams = CHASE[kind]): Cam {
  const agl = kind === 'plane' ? Math.max(0, v.alt - ground) : 0;
  const eye = params.height + agl; // the eye's height above the ground
  let ahead = params.ahead;
  if (kind === 'plane') {
    // The eye is eye * tan(pitch) behind the view centre. The plane is `height` below the eye; to sit `below` degrees
    // under the middle of the frame it must be height / tan(lookDown + below) in front of the eye, horizontally.
    const lookDown = 90 - params.pitch;
    const fromEye = params.height / Math.tan((lookDown + params.below) * RAD);
    ahead = eye * Math.tan(params.pitch * RAD) - fromEye;
  }
  const [lng, lat] = toLngLat(origin, v.x + Math.sin(v.heading * RAD) * ahead, v.y + Math.cos(v.heading * RAD) * ahead);
  const zoom = clamp(zoomForEyeHeight(eye, params.pitch, lat, viewHeightPx), 10, 24);
  return { lng, lat, zoom, bearing: v.heading, pitch: params.pitch };
}

/** Where a point `metresBelowEye` under the eye and `horizontal` metres in front of it falls, in degrees below the
 *  middle of a frame looking `pitch` degrees from the vertical (for the tests and the tuning panel). */
export function degreesBelowCentre(horizontal: number, metresBelowEye: number, pitch: number): number {
  return Math.atan2(metresBelowEye, horizontal) / RAD - (90 - pitch);
}

/** A recorded drive: the states at a steady rate, replayed by interpolation as a pure function of time. */
export interface Recording { origin: [number, number]; kind: VehicleKind; /** The bicycle seen from the rider's eye. */ pov?: boolean; rate: number; frames: Vehicle[]; /** The route followed, lng / lat, drawn in the clip too. */ route?: [number, number][];
  /** The keys held at each recorded state (parallel to `frames`), so the clip's key capsule lights the keys really
   *  pressed, never keys guessed from the motion. Absent on older recordings. */
  inputs?: Input[];
  /** The challenge's finish gate (lng / lat) when the drive was the place's challenge: the clip's real
   *  stopwatch and km are recomputed from it (core/drive-run.ts). */
  finish?: [number, number] }

export function recordFrame(rec: Recording, v: Vehicle, t: number, input?: Input): void {
  const i = Math.floor(t * rec.rate);
  const f = rec.frames;
  // Ticks skipped by a slow frame repeat the last state; the tick itself takes the new one (its latest value).
  while (f.length < i) f.push({ ...(f[f.length - 1] ?? v) });
  if (f.length === i) f.push({ ...v }); else f[i] = { ...v };
  if (input) {
    const k = (rec.inputs ??= []);
    while (k.length < i) k.push({ ...(k[k.length - 1] ?? input) });
    if (k.length === i) k.push({ ...input }); else k[i] = { ...input };
  }
}

/** The keys held at recording second `t` (the nearest earlier state), null when the recording kept none. */
export function inputAt(rec: Recording, t: number): Input | null {
  const k = rec.inputs;
  if (!k?.length) return null;
  return k[Math.max(0, Math.min(k.length - 1, Math.floor(t * rec.rate)))];
}

export const recordingSeconds = (rec: Recording) => rec.frames.length ? (rec.frames.length - 1) / rec.rate : 0;

export function stateAt(rec: Recording, t: number): Vehicle | null {
  const f = rec.frames;
  if (!f.length) return null;
  const s = clamp(t * rec.rate, 0, f.length - 1);
  const i = Math.floor(s), k = s - i;
  const a = f[i], b = f[Math.min(f.length - 1, i + 1)];
  const heading = ((a.heading + turn(a.heading, b.heading) * k) % 360 + 360) % 360;
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, alt: a.alt + (b.alt - a.alt) * k, heading, speed: a.speed + (b.speed - a.speed) * k };
}

/** The attitude of the vehicle from how its state changes: it banks into a turn and pitches with its climb (degrees;
 *  a model for the picture, tunable). */
export interface Attitude { roll: number; pitch: number }
export function attitude(prev: Vehicle, cur: Vehicle, dt: number, kind: VehicleKind): Attitude {
  if (dt <= 0) return { roll: 0, pitch: 0 };
  const turnRate = turn(prev.heading, cur.heading) / dt; // degrees per second, right positive
  const climb = (cur.alt - prev.alt) / dt;                 // metres per second
  if (kind === 'plane') return { roll: clamp(turnRate * 1.6, -45, 45), pitch: clamp(Math.atan2(climb, Math.max(1, cur.speed)) / RAD * 1.5, -25, 25) };
  // A car leans a little out of the turn, and dips its nose under braking.
  return { roll: clamp(-turnRate * 0.08, -4, 4), pitch: clamp((cur.speed - prev.speed) / dt * 0.6, -4, 4) };
}

/** The trail behind the vehicle: its positions over the last `seconds`, every `step` seconds, oldest first, from a
 *  recording (so the export draws the same trail as the drive did). */
export function trailFrom(rec: Recording, t: number, seconds = 6, step = 0.1): Vehicle[] {
  const out: Vehicle[] = [];
  for (let s = Math.max(0, t - seconds); s <= t + 1e-9; s += step) { const v = stateAt(rec, s); if (v) out.push(v); }
  return out;
}

/** A flat ribbon along a trail, `width` metres wide, lifted `lift` metres; the alpha fades from 0 at the oldest point to
 *  1 at the newest (two triangles per segment, positions x y z and an alpha per vertex). */
export function ribbon(points: Vehicle[], width: number, lift = 0.1): { positions: Float32Array; alphas: Float32Array } {
  const n = points.length;
  if (n < 2) return { positions: new Float32Array(0), alphas: new Float32Array(0) };
  const pos: number[] = [], alpha: number[] = [];
  const side = (i: number): [number, number] => {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(n - 1, i + 1)];
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
    return [(-dy / len) * width / 2, (dx / len) * width / 2];
  };
  for (let i = 0; i < n - 1; i++) {
    const [lx0, ly0] = side(i), [lx1, ly1] = side(i + 1);
    const p = points[i], q = points[i + 1];
    const a0 = i / (n - 1), a1 = (i + 1) / (n - 1);
    const quad: [number, number, number, number][] = [
      [p.x + lx0, p.y + ly0, p.alt + lift, a0], [p.x - lx0, p.y - ly0, p.alt + lift, a0], [q.x + lx1, q.y + ly1, q.alt + lift, a1],
      [q.x + lx1, q.y + ly1, q.alt + lift, a1], [p.x - lx0, p.y - ly0, p.alt + lift, a0], [q.x - lx1, q.y - ly1, q.alt + lift, a1],
    ];
    for (const [x, y, z, a] of quad) { pos.push(x, y, z); alpha.push(a); }
  }
  return { positions: new Float32Array(pos), alphas: new Float32Array(alpha) };
}

/** A water polygon in local metres: its outer ring, then its holes (islands). */
export type WaterPolygon = [number, number][][];
function inRing(x: number, y: number, r: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
export const onWater = (x: number, y: number, water: WaterPolygon[]) => water.some(([outer, ...holes]) => inRing(x, y, outer) && !holes.some((h) => inRing(x, y, h)));

/** The car never drives into the water (finish F0): a step that would end inside a water polygon, away from a bridge,
 *  is refused and the car stops where it was (Somes, Hudson, East River; the kerb's margin by a quay is not a road). */
export function offWater(prev: Vehicle, next: Vehicle, water: WaterPolygon[], segs: Segment[]): Vehicle {
  if (!water.length || !onWater(next.x, next.y, water)) return next;
  const n = nearestRoad(next.x, next.y, segs);
  if (n?.bridge && n.d <= n.halfWidth + 1) return next;
  return { ...prev, speed: 0 };
}
