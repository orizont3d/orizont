// The chase camera behind a followed vehicle, and a vehicle that rides a timed line.
//
// The camera is after slop-newyork (MIT, see THIRD_PARTY.md), js/cameras.js: its two follow presets ('chase': behind
// and above, looking past the vehicle; 'action': low, behind and to the side), the field of view that widens with the
// speed (SPEED_FOV degrees per m/s, at most SPEED_FOV_MAX, on a speed eased at rate 3 per second) and the smoothing of
// the camera in the followed vehicle's own frame (rate 8.5 per second), so a steady drive keeps the camera steady
// while a turn is eased. See THIRD_PARTY.md. It completes the drive mode's chase camera (core/drive.ts chaseCamera,
// fx.chase: an eye over the vehicle at one fixed pitch): the eye's zoom is that module's zoomForEyeHeight, at this
// camera's own field of view.
//
// The timed line: `follow.times` gives the seconds into the step at each point of `follow.line` (a vehicle's own track
// of the traffic scenario, baked by scripts/bake-track-follow.mts). The vehicle is where the track is, so it brakes and
// stands where the model's vehicle did. Pure numbers; tested.

import { zoomForEyeHeight } from './drive';

const RAD = Math.PI / 180;
const M_LAT = 110540;
const mLng = (lat: number) => 111320 * Math.cos(lat * RAD);
const REF_H = 1080;

/** js/cameras.js: degrees the follow cameras widen by per m/s, and at most. */
export const SPEED_FOV = 0.35, SPEED_FOV_MAX = 14;
/** js/cameras.js: the rates (per second) the speed and the camera's place in the vehicle's frame ease at. */
export const SPEED_RATE = 3.0, FOLLOW_RATE = 8.5;
/** js/cameras.js: the camera never under this height (m). */
export const MIN_HEIGHT = 0.55;

export interface ChasePreset { fov: number; back: number; height: number; side: number; ahead: number; lookHeight: number }
/** His two follow presets, in metres about the vehicle. 'chase': chaseDistance 4.8, chaseHeight 2.05, the look 5.2 m
 *  ahead at the rider's height; 'action': 2.8 m behind, 0.95 m to the right, 0.92 m up, the look 3.2 m ahead at 1.05 m. */
export const CHASE_PRESETS: Record<'chase' | 'action', ChasePreset> = {
  chase: { fov: 56, back: 4.8, height: 2.05, side: 0, ahead: 5.2, lookHeight: 1.35 },
  action: { fov: 60, back: 2.8, height: 0.92, side: 0.95, ahead: 3.2, lookHeight: 1.05 },
};
/** A step's chase camera: a preset, any of its numbers replaced, and the greatest pitch handed to the map. */
export interface Chase extends Partial<ChasePreset> { mode?: 'chase' | 'action'; maxPitch?: number; /** The camera's anchor eased towards the vehicle at this rate per second (as his cameras.js lerps), so a time-lapse's stop-and-go does not jolt it; none: the vehicle itself */ smoothPos?: number; /** The rate the camera's offset (its turn round the vehicle) eases at, per second */ followRate?: number }
export const chasePreset = (c: Chase): ChasePreset & { maxPitch: number } => ({ ...CHASE_PRESETS[c.mode ?? 'chase'], maxPitch: 84, ...Object.fromEntries(Object.entries(c).filter(([k, v]) => k !== 'mode' && typeof v === 'number')) });

export interface Pose { lng: number; lat: number; bearing: number; speed: number }
export interface TimedPose extends Pose { /** Metres along the line. */ s: number }

/** A segment shorter than this (m) gives no heading: the vehicle stands (as three/traffic-sample.ts). */
const STILL = 0.09;

/** The vehicle on a timed line at `t`: between two points evenly in time (as the scenario's layer reads a track), held
 *  at the ends; its speed is the stretch's own, its bearing the last stretch it moved on (a standing vehicle keeps it). */
export function timedPose(line: [number, number][], times: number[], t: number): TimedPose {
  const n = Math.min(line.length, times.length), k = mLng(line[0][1]);
  const seg = (i: number) => Math.hypot((line[i + 1][0] - line[i][0]) * k, (line[i + 1][1] - line[i][1]) * M_LAT);
  const heading = (i: number) => {
    let j = i;
    while (j >= 0 && seg(j) < STILL) j--;
    if (j < 0) { j = i + 1; while (j < n - 1 && seg(j) < STILL) j++; }
    if (j < 0 || j >= n - 1) return 0;
    return ((Math.atan2((line[j + 1][0] - line[j][0]) * k, (line[j + 1][1] - line[j][1]) * M_LAT) / RAD) + 360) % 360;
  };
  if (n < 2) return { lng: line[0][0], lat: line[0][1], bearing: 0, speed: 0, s: 0 };
  let i = 0, s = 0;
  while (i < n - 2 && times[i + 1] <= t) { s += seg(i); i++; }
  const dt = Math.max(1e-9, times[i + 1] - times[i]), u = Math.min(1, Math.max(0, (t - times[i]) / dt)), L = seg(i);
  const moving = t >= times[0] && t <= times[n - 1];
  return { lng: line[i][0] + (line[i + 1][0] - line[i][0]) * u, lat: line[i][1] + (line[i + 1][1] - line[i][1]) * u, bearing: heading(i), speed: moving ? L / dt : 0, s: s + L * u };
}

// ---- the camera ----

interface Table { dt: number; n: number; off: Float64Array; look: Float64Array; v: Float64Array; /** The anchor's position eased (lng, lat), when the step asks (`smoothPos`) */ at: Float64Array }
const tables = new WeakMap<object, Table>();
const TABLE_DT = 1 / 60;

/** The camera's and the look's places wanted about the vehicle at a heading (degrees from north): east, north, up. */
function wanted(p: ChasePreset, bearing: number, out: Float64Array, look: Float64Array) {
  const h = bearing * RAD, fx = Math.sin(h), fy = Math.cos(h); // forward; right of it: (fy, -fx)
  out[0] = -fx * p.back + fy * p.side; out[1] = -fy * p.back - fx * p.side; out[2] = Math.max(MIN_HEIGHT, p.height);
  look[0] = fx * p.ahead; look[1] = fy * p.ahead; look[2] = p.lookHeight;
}

/** The smoothing run from the step's start (his update(), at a fixed step): kept per `key` (the step's follow). */
function tableOf(key: object, c: Chase, pose: (t: number) => Pose, d: number): Table {
  let tb = tables.get(key);
  if (tb) return tb;
  const p = chasePreset(c), n = Math.ceil(Math.max(0, d) / TABLE_DT) + 2;
  tb = { dt: TABLE_DT, n, off: new Float64Array(n * 3), look: new Float64Array(n * 3), v: new Float64Array(n), at: new Float64Array(n * 2) };
  const kp = 1 - Math.exp(-TABLE_DT * (c.smoothPos ?? 0)); let alng = 0, alat = 0;
  const want = new Float64Array(3), wantLook = new Float64Array(3), off = new Float64Array(3), look = new Float64Array(3);
  // A step may damp the camera's turn harder (`followRate`, per second; his 8.5 by default)
  const kf = 1 - Math.exp(-TABLE_DT * (c.followRate ?? FOLLOW_RATE)), ks = 1 - Math.exp(-TABLE_DT * SPEED_RATE);
  let v = 0;
  for (let i = 0; i < n; i++) {
    const at = pose(i * TABLE_DT);
    wanted(p, at.bearing, want, wantLook);
    if (i === 0) { off.set(want); look.set(wantLook); v = Math.abs(at.speed); alng = at.lng; alat = at.lat; }
    else {
      for (let j = 0; j < 3; j++) { off[j] += (want[j] - off[j]) * kf; look[j] += (wantLook[j] - look[j]) * kf; }
      v += (Math.abs(at.speed) - v) * ks;
      if (c.smoothPos) { alng += (at.lng - alng) * kp; alat += (at.lat - alat) * kp; } else { alng = at.lng; alat = at.lat; }
    }
    tb.at[i * 2] = alng; tb.at[i * 2 + 1] = alat;
    tb.off.set(off, i * 3); tb.look.set(look, i * 3); tb.v[i] = v;
  }
  tables.set(key, tb);
  return tb;
}
const read = (tb: Table, a: Float64Array, stride: number, t: number, j: number) => {
  const x = Math.min(tb.n - 1, Math.max(0, t / tb.dt)), i = Math.min(tb.n - 2, Math.floor(x)), u = x - i;
  return a[i * stride + j] + (a[(i + 1) * stride + j] - a[i * stride + j]) * u;
};

/** The field of view (degrees) of the chase camera `t` seconds into a step of `d`: the preset's, widened by the eased speed. */
export function chaseFov(key: object, c: Chase, pose: (t: number) => Pose, t: number, d: number): number {
  const tb = tableOf(key, c, pose, d);
  return chasePreset(c).fov + Math.min(SPEED_FOV_MAX, read(tb, tb.v, 1, t, 0) * SPEED_FOV);
}

/** The eye and the look of the chase camera at `t`, metres east / north / up of the vehicle (tests, and the camera below). */
export function chaseRig(key: object, c: Chase, pose: (t: number) => Pose, t: number, d: number): { eye: [number, number, number]; look: [number, number, number] } {
  const tb = tableOf(key, c, pose, d);
  return { eye: [read(tb, tb.off, 3, t, 0), read(tb, tb.off, 3, t, 1), Math.max(MIN_HEIGHT, read(tb, tb.off, 3, t, 2))], look: [read(tb, tb.look, 3, t, 0), read(tb, tb.look, 3, t, 1), read(tb, tb.look, 3, t, 2)] };
}

/** The chase camera as the map takes it: [lng, lat, zoom, bearing, pitch]. The centre is where the gaze meets the
 *  ground; the zoom puts the eye that far from it at this moment's field of view. */
export function chaseCamera(key: object, c: Chase, pose: (t: number) => Pose, t: number, d: number): [number, number, number, number, number] {
  const at0 = pose(t), rig = chaseRig(key, c, pose, t, d), p = chasePreset(c);
  const tb = tableOf(key, c, pose, d), at = c.smoothPos ? { ...at0, lng: read(tb, tb.at, 2, t, 0), lat: read(tb, tb.at, 2, t, 1) } : at0;
  const dx = rig.look[0] - rig.eye[0], dy = rig.look[1] - rig.eye[1], dz = rig.look[2] - rig.eye[2], hd = Math.hypot(dx, dy);
  const bearing = hd > 1e-6 ? ((Math.atan2(dx, dy) / RAD) + 360) % 360 : at.bearing;
  const pitch = Math.min(p.maxPitch, Math.max(0, Math.atan2(hd, -dz) / RAD));
  const fwd = rig.eye[2] * Math.tan(pitch * RAD), b = bearing * RAD;
  const k = mLng(at.lat);
  const lng = at.lng + (rig.eye[0] + Math.sin(b) * fwd) / k, lat = at.lat + (rig.eye[1] + Math.cos(b) * fwd) / M_LAT;
  return [lng, lat, zoomForEyeHeight(rig.eye[2], pitch, lat, REF_H, chaseFov(key, c, pose, t, d) * RAD), bearing, pitch];
}
