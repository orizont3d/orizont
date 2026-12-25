// 1. its heading is the GPS segment's own, so it turns in one frame at every recorded point; here the heading is the
//    mean of the line's directions over a window of metres around the vehicle (a Hann weight, a little more ahead than
//    behind, so the camera starts to turn before the bend), and the centre sits on that heading;
//    12 s step); here, when the step is long enough to reach the end, the vehicle brakes evenly and stops on the last
//    point exactly at the step's end.
// The vehicle itself stays on the recorded line (the line is the data). A pure function of the step's time, the same
// on every render; reduced motion is the export's own still frame (cameraAt with `still`), nothing here moves.
import { carAlong, FOLLOW_LANE_M, followSpeed, turnInAt, type Follow, type FollowedCar } from './follow';
// `follow.lane` (the line may already be the lane) and `follow.park` (a stop on the kerb side, then the
// camera pulls back and up from the parked machine), heavyRide below.

export interface HeavyLook {
  /** Metres of line the heading is averaged over. */
  window: number;
  /** Share of the window ahead of the vehicle (0.5 = centred). */
  lead: number;
  /** Samples across the window. */
  samples: number;
}
export const HEAVY: HeavyLook = { window: 60, lead: 0.65, samples: 25 };

const M_LAT = 110540;
const mLng = (lat: number) => 111320 * Math.cos((lat * Math.PI) / 180);
const DEG = Math.PI / 180;

/** The line's length in metres. */
export function lineLength(line: [number, number][]): number {
  const k = mLng(line[0][1]);
  let L = 0;
  for (let i = 1; i < line.length; i++) L += Math.hypot((line[i][0] - line[i - 1][0]) * k, (line[i][1] - line[i - 1][1]) * M_LAT);
  return L;
}

/** Metres along the line `t` seconds into a step of `d` seconds at pace `v`: constant pace, and when v * d would run
 *  past the end, an even brake over the last `2 (d - L / v)` seconds that stops on the end exactly at `d`. */
export function rideDistance(v: number, L: number, t: number, d: number): number {
  const u = Math.max(0, Math.min(t, d));
  if (v <= 0) return 0;
  if (v * d <= L) return v * u;
  const tb = Math.max(0, 2 * (d - L / v)); // braking time; cruise until d - tb
  const tc = d - tb;
  if (tb <= 1e-9) return Math.min(L, v * u);
  if (u <= tc) return v * u;
  const w = u - tc;
  return Math.min(L, v * tc + v * w - (v / (2 * tb)) * w * w);
}

/** The pace (m/s) at `t` under the same profile. */
export function rideSpeed(v: number, L: number, t: number, d: number): number {
  const u = Math.max(0, Math.min(t, d));
  if (v * d <= L) return v;
  const tb = Math.max(0, 2 * (d - L / v)), tc = d - tb;
  if (tb <= 1e-9) return u * v >= L ? 0 : v;
  return u <= tc ? v : Math.max(0, v * (1 - (u - tc) / tb));
}

/** The heading (degrees from north) averaged over the window around `s` metres along the line. */
export function smoothHeading(line: [number, number][], s: number, L: number, look: HeavyLook = HEAVY): number {
  let x = 0, y = 0;
  const back = look.window * (1 - look.lead), n = Math.max(2, look.samples);
  for (let j = 0; j < n; j++) {
    const q = j / (n - 1); // 0..1 across the window
    const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * (0.02 + 0.96 * q)); // Hann, the ends kept above 0
    const at = Math.max(0, Math.min(L - 1e-6, s - back + q * look.window));
    const b = carAlong(line, at).bearing * DEG;
    x += w * Math.sin(b); y += w * Math.cos(b);
  }
  return ((Math.atan2(x, y) / DEG) + 360) % 360;
}

const paceOf = (f: Follow, hour: number) => f.speed ?? followSpeed(hour);

/** A parked ending takes at most this share of the step (a 5 s cut keeps a 1.25 s pull-out). */
export const PARK_SHARE = 0.25;
/** Of the braking, the share over which the vehicle moves across to the kerb (straight again before it stops). */
export const PARK_DRIFT = 0.85;
const smooth01 = (x: number) => { const u = Math.max(0, Math.min(1, x)); return u * u * (3 - 2 * u); };

/** The parked ending's timing in a step of `d` seconds at pace `v`: the stop at `stop` s, the brake from `tc` over `tb`
 *  s (evenly, `v / tb` m/s^2: the follow's `brake`, harder only when the step leaves too little time), and the metres
 *  ridden when it stands. Null without `park`. */
export function parkTiming(f: Follow, v: number, d: number): { stop: number; tc: number; tb: number; at: number } | null {
  const p = f.park;
  if (!p || v <= 0) return null;
  const stop = d - Math.max(0, Math.min(p.hold, d * PARK_SHARE));
  const tb = Math.max(1e-3, Math.min(v / Math.max(0.1, p.brake), stop));
  const tc = stop - tb;
  return { stop, tc, tb, at: v * tc + (v * tb) / 2 };
}

export interface HeavyRide { s: number; speed: number; side: number; yaw: number; stop: number | null }

/** The ride `t` seconds into a step of `d` seconds: the metres along the line, the pace, the metres right of the line
 *  (the lane, plus the move across to the kerb when it parks) and the yaw that move gives the heading (degrees, + to
 *  the right). Without `park`, the even brake to the line's end (rideDistance). */
export function heavyRide(f: Follow, t: number, d: number, hour: number): HeavyRide {
  const L = lineLength(f.line), v = paceOf(f, hour), lane = f.lane ?? FOLLOW_LANE_M;
  const p = parkTiming(f, v, d);
  if (!p) return { s: rideDistance(v, L, t, d), speed: rideSpeed(v, L, t, d), side: lane, yaw: 0, stop: null };
  // A line too short for the parked stop: the even brake onto its end at the stop instead.
  if (p.at > L) {
    const tb = Math.min(p.stop, 2 * Math.max(0, p.stop - L / v)), x = (t - (p.stop - tb)) / Math.max(1e-3, PARK_DRIFT * tb);
    return { s: rideDistance(v, L, t, p.stop), speed: rideSpeed(v, L, t, p.stop), side: lane + f.park!.kerb * smooth01(x), yaw: 0, stop: p.stop };
  }
  const u = Math.max(0, Math.min(t, d));
  const w = Math.max(0, Math.min(u - p.tc, p.tb)), a = v / p.tb;
  const s = u <= p.tc ? v * u : v * p.tc + v * w - (a * w * w) / 2;
  const speed = u <= p.tc ? v : Math.max(0, v - a * w);
  const x = w / (PARK_DRIFT * p.tb);
  const side = lane + f.park!.kerb * smooth01(x);
  const rate = x > 0 && x < 1 ? (f.park!.kerb * 6 * x * (1 - x)) / (PARK_DRIFT * p.tb) : 0; // m/s across
  const yaw = speed > 0.1 ? (Math.atan2(rate, speed) * 180) / Math.PI : 0;
  return { s, speed, side, yaw, stop: p.stop };
}

/** The vehicle `t` seconds into a step of `d` seconds: on the line (in its lane), braking to its end if the pace runs
 *  past, or to its parking place (`park`). */
export function heavyFollowedCar(f: Follow, t: number, d: number, hour: number): FollowedCar & { speed: number } {
  const r = heavyRide(f, t, d, hour);
  const car = carAlong(f.line, r.s, r.side);
  return { ...car, bearing: (car.bearing + r.yaw + 360) % 360, speed: r.speed };
}

/** The heavy camera `t` seconds into a step of `d` seconds: centred `ahead` metres in front of the vehicle along the
 *  smoothed heading, looking along it, with the follow's `orbit`, zoom and pitch. With `park`, once the vehicle
 *  stands, the camera pulls back and up to the park's zoom and pitch, its centre coming onto the vehicle. */
export function heavyFollowCamera(f: Follow, t: number, d: number, hour: number, look: HeavyLook = HEAVY): [number, number, number, number, number] {
  const L = lineLength(f.line);
  const r = heavyRide(f, t, d, hour);
  const car = carAlong(f.line, r.s, r.side);
  const head = smoothHeading(f.line, r.s, L, look);
  const turn = (f.orbit ?? 0) * Math.min(1, Math.max(0, t / Math.max(0.001, d))) + turnInAt(f, t);
  const out = r.stop !== null && f.park ? smooth01((t - r.stop) / Math.max(1e-3, d - r.stop)) : 0;
  const a = (f.ahead ?? 0) * (1 - out), b = head * DEG, rr = car.bearing * DEG, k = mLng(car.lat);
  // The lane's offset turned with the smoothed heading too (on the raw segment's it steps sideways at every point).
  const cx = car.lng - (Math.cos(rr) * r.side) / k + (Math.cos(b) * r.side) / k;
  const cy = car.lat + (Math.sin(rr) * r.side) / M_LAT - (Math.sin(b) * r.side) / M_LAT;
  const lng = cx + (Math.sin(b) * a) / k, lat = cy + (Math.cos(b) * a) / M_LAT;
  const zoom = f.zoom ?? 18, pitch = f.pitch ?? 62;
  // With `north` the camera keeps its bearing (north up, plus the follow's slow `orbit`) and its centre is the walker
  // averaged over ~500 m of the line, so the switchbacks never swing it.
  if (f.north) {
    let sx = 0, sy = 0, n = 0;
    for (let k2 = -2; k2 <= 2; k2++) { const p = carAlong(f.line, Math.min(L, Math.max(0, r.s + k2 * 125)), 0); sx += p.lng; sy += p.lat; n++; }
    return [sx / n, sy / n, zoom, (turn + 360) % 360, pitch];
  }
  return [lng, lat, out ? zoom + (f.park!.pullOutZoom - zoom) * out : zoom, (head + turn + 360) % 360, out ? pitch + (f.park!.pullOutPitch - pitch) * out : pitch];
}

/** The largest change of heading between two frames, and of the centre's speed (m/s) between two frames, sampled at
 *  `fps` over a step of `d` seconds: what a viewer feels as a jolt. */
export function jolts(cam: (t: number) => readonly number[], d: number, fps = 30) {
  let turn = 0, accel = 0, prevV: number | null = null;
  let prev = cam(0);
  for (let i = 1; i <= Math.round(d * fps); i++) {
    const c = cam(Math.min(d, i / fps));
    const db = Math.abs((((c[3] - prev[3]) % 360) + 540) % 360 - 180);
    const k = mLng(c[1]);
    const v = Math.hypot((c[0] - prev[0]) * k, (c[1] - prev[1]) * M_LAT) * fps;
    if (prevV !== null) accel = Math.max(accel, Math.abs(v - prevV));
    if (i > 1) turn = Math.max(turn, db);
    prevV = v; prev = c;
  }
  return { turn, accel };
}
