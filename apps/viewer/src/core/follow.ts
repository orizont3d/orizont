// A car followed down a boulevard: a step whose camera rides with one car of the hourly traffic model along a real
// OSM street line, at the model's own pace for the clock's hour. The camera and the car are both functions of the
// story's time, so the clip is the same on every render (N7); the cars of the model keep their own lanes, and the
// followed car is drawn by the cars layer at the point this module gives. A model, not a measured car.
import { CARS } from './cars';
import { eyeCam } from './eye-cam';
import { bearing as geoBearing, cumulative, pointAlong } from './walk-geo';
import { trafficFlow, trafficShare } from '../three/roads';
import { chaseCamera, chaseFov, timedPose, type Chase, type Pose } from './chase-camera';

export interface Follow {
  /** The street's centre line, in the direction of travel (OSM). */
  line: [number, number][];
  /** A heavy camera: the heading averaged over the line, an even brake at its end (core/heavy-follow.ts). */
  smooth?: boolean;
  zoom?: number;
  pitch?: number;
  /** Degrees the camera turns round the car over the step (a slow orbit; 0 = straight behind). */
  orbit?: number;
  /** A fixed pace in m/s instead of the traffic model's. */
  speed?: number;
  /** The vehicle drawn at the followed point: 'bike' = the two-wheeler model of the drive mode
   *  (illustrative), instead of a car of the traffic model. */
  vehicle?: 'bike' | 'moto' | 'walker';
  /** The camera stays north up over the walker instead of turning with the street. */
  north?: boolean;
  /** Degrees the camera starts turned
   *  off the way's heading (the heading it arrived with), easing to the way's own over `seconds`, so a walk leaving a
   *  stop turns the camera smoothly instead of in one frame. */
  turnIn?: { deg: number; seconds: number };
  /** The camera starts at `from` and eases into this step's own over `seconds` (centre, zoom,
   *  bearing the short way round, pitch), so a walk leaving a stop (or a stop reached) has no cut. */
  easeIn?: { from: number[]; seconds: number };
  /** A fixed camera for the step (a stop seen in perspective), eased into from `easeIn.from`; a sixth
   *  number is the view centre's elevation (m), for a camera looking up (core/eye-cam.ts). */
  hold?: number[];
  /** With `hold`, the camera rides with the vehicle (centred `ahead` m in front of it, at `zoom` / `pitch`, turned
   *  with its heading) until `at` s, then lands on `hold` over `seconds`, eased. */
  land?: { at: number; seconds: number; /** The landing as MapLibre's flyTo (van Wijk), the centre and the zoom bound, so a long zoom-out does not race sideways */ curve?: boolean; /** The chase frozen at `at` (its centre and bearing kept), only the zoom and pitch move */ freeze?: boolean };
  /** The camera at a person's eye `height` m up,
   *  `behind` m behind the walker along the way, looking `pitch` (82: ahead and a little down); the way's heading
   *  smoothed over a few metres either side, so a corner turns the view instead of snapping it. */
  eye?: { height: number; behind: number; pitch: number };
  /** The motorcycle's model: 'classic' (the box-built one, the default) or 'cirrus' (the concept design, core/cirrus.ts). */
  model?: 'classic' | 'cirrus';
  /** Metres the camera's centre sits ahead of the vehicle, along its heading (the drive mode's chase framing). */
  ahead?: number;
  /** Metres right of `line` the vehicle rides (FOLLOW_LANE_M without; 0 when `line` is already the
   *  lane, as scripts/snap-follow.mts writes it). */
  lane?: number;
  /** The recorded track the line was snapped from (a phone's GPX), kept as the source; not drawn. */
  gpx?: [number, number][];
  /** The road the line was put on (scripts/snap-follow.mts): the OSM way, its carriageway as drawn
   *  (class, width m, lanes of the direction of travel, one-way), the rider's lane and the kerb side (m right of the
   *  axis) and the axis itself, cut to the ride. Read by the tests (the bike stays on the asphalt). */
  road?: { source: string; cls: string; width: number; lanes: number; oneway: boolean; lane: number; kerb: number; axis: [number, number][] };
  /** The vehicle
   *  brakes evenly (`brake` m/s^2) to a stop `kerb` metres right of the line (the kerb side of its lane, off the
   *  pavement) and stands there for the step's last `hold` seconds (at most PARK_SHARE of the step, so a short cut
   *  keeps it in proportion) while the camera pulls back and up to `pullOutZoom` / `pullOutPitch`, centred on it
   *  (core/heavy-follow.ts, the same in Play and the export). Smooth (heavy) follow only. */
  park?: { hold: number; brake: number; kerb: number; pullOutZoom: number; pullOutPitch: number };
  /** The seconds into the step at each point of `line`: the vehicle is where a vehicle's own track of the traffic
   *  scenario is (baked by scripts/bake-track-follow.mts), braking and standing with it, instead of running the line
   *  at one pace. The line is then the lane itself (`lane` is not applied). */
  times?: number[];
  /** Where the timed line comes from (the scenario's window, the track, its seconds), for the sources line. */
  source?: string;
  /** The chase camera behind the vehicle, after slop-newyork's follow cameras (MIT; core/chase-camera.ts): low and
   *  behind, eased in the vehicle's frame, the field of view widening with the speed. */
  chase?: Chase;
}

export interface FollowedCar { lng: number; lat: number; bearing: number }

const M_LAT = 110540;
const mLng = (lat: number) => 111320 * Math.cos((lat * Math.PI) / 180);
/** The first lane right of the centre line (driving on the right), as the cars layer lays it out. */
export const FOLLOW_LANE_M = 1.75;

/** The car's pace in m/s at a local hour: the model's free-flow speed slowed by the hour's traffic. */
export const followSpeed = (hour: number) => CARS.speed * trafficFlow(trafficShare(hour)).pace;

/** The car `s` metres along the line (held at the end), in its lane, heading along the street (bearing from north). */
export function carAlong(line: [number, number][], s: number, lane: number = FOLLOW_LANE_M): FollowedCar {
  const k = mLng(line[0][1]);
  let left = Math.max(0, s);
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1], [bx, by] = line[i];
    const dx = (bx - ax) * k, dy = (by - ay) * M_LAT, seg = Math.hypot(dx, dy);
    if (left <= seg || i === line.length - 1) {
      const u = seg > 0 ? Math.min(1, left / seg) : 0;
      const ex = seg > 0 ? dx / seg : 0, ey = seg > 0 ? dy / seg : 1;
      // Right of the direction of travel: (ey, -ex).
      return { lng: ax + (bx - ax) * u + (ey * lane) / k, lat: ay + (by - ay) * u + (-ex * lane) / M_LAT, bearing: ((Math.atan2(ex, ey) * 180) / Math.PI + 360) % 360 };
    }
    left -= seg;
  }
  return { lng: line[0][0], lat: line[0][1], bearing: 0 };
}

/** The local hour of a clock string ('2026-11-24T18:00'); noon without one. */
export const hourOf = (clock: string | undefined) => (clock ? Number(clock.slice(11, 13)) + Number(clock.slice(14, 16)) / 60 : 12);

/** The followed car `t` seconds into the step. */
export const followedCar = (f: Follow, t: number, hour: number): FollowedCar => (f.times ? timedPose(f.line, f.times, t) : carAlong(f.line, Math.max(0, t) * (f.speed ?? followSpeed(hour)), f.lane));

/** The followed vehicle with its pace (m/s) at `t`: the timed line's own, else the step's one pace. */
export function followedPose(f: Follow, t: number, hour: number): Pose {
  if (f.times) return timedPose(f.line, f.times, t);
  return { ...carAlong(f.line, Math.max(0, t) * (f.speed ?? followSpeed(hour)), f.lane), speed: f.speed ?? followSpeed(hour) };
}

/** The chase camera's field of view (degrees) `t` seconds into a step of `d`; undefined on a step without one. */
export const followFov = (f: Follow | undefined, t: number, d: number, hour = 12): number | undefined => {
  if (!f?.chase) return undefined;
  const fov = chaseFov(f, f.chase, (u) => followedPose(f, u, hour), t, d);
  if (!f.land) return fov;
  // Landing, the field of view eases back to the map's own (36.87 degrees) with the camera.
  const k0 = Math.min(1, Math.max(0, (t - f.land.at) / Math.max(0.001, f.land.seconds))), k = k0 * k0 * (3 - 2 * k0);
  return fov + (36.87 - fov) * k;
};

/** The camera on the car `t` seconds into a step of `d` seconds: centred on it, looking along the street, turning
 *  `orbit` degrees over the step. */
/** The camera eased in from `easeIn.from` over its seconds (a smoothstep on every component, the bearing the short way). */
export function easeCamera(f: Follow, t: number, cam: number[]): [number, number, number, number, number] {
  const out = (c: number[]) => c as unknown as [number, number, number, number, number]; // a sixth (elevation) rides along
  if (!f.easeIn) return out(cam);
  const k0 = Math.min(1, Math.max(0, t / Math.max(0.001, f.easeIn.seconds))), k = k0 * k0 * (3 - 2 * k0);
  if (k >= 1) return out(cam);
  const a = f.easeIn.from, db = ((cam[3] - a[3] + 540) % 360) - 180, ea = a[5] ?? 0, eb = cam[5] ?? 0;
  const c = [a[0] + (cam[0] - a[0]) * k, a[1] + (cam[1] - a[1]) * k, a[2] + (cam[2] - a[2]) * k, (a[3] + db * k + 360) % 360, a[4] + (cam[4] - a[4]) * k];
  if (a[5] !== undefined || cam[5] !== undefined) c.push(ea + (eb - ea) * k);
  return out(c);
}

const cums = new WeakMap<[number, number][], number[]>();
/** The camera at the walker's eye (follow.eye): where the walker is at t, the way's heading there, the eye behind. */
export function eyeFollowCamera(f: Follow, t: number): number[] {
  const e = f.eye!;
  let cum = cums.get(f.line);
  if (!cum) { cum = cumulative(f.line); cums.set(f.line, cum); }
  const L = cum[cum.length - 1] ?? 0, d = Math.min(L, Math.max(0, t) * (f.speed ?? 1.4));
  const a = pointAlong(f.line, cum, Math.max(0, d - 6)).point, b = pointAlong(f.line, cum, Math.min(L, d + 10)).point;
  const h = geoBearing(a, b), at = pointAlong(f.line, cum, d).point, r = (h * Math.PI) / 180, lat = (at[1] * Math.PI) / 180;
  const eye: [number, number] = [at[0] - (Math.sin(r) * e.behind) / (111320 * Math.cos(lat)), at[1] - (Math.cos(r) * e.behind) / 110540];
  return eyeCam(eye, e.height, h, e.pitch);
}

export function followCamera(f: Follow, t: number, d: number, hour: number): [number, number, number, number, number] {
  // With a chase rig (the chase camera, core/chase-camera.ts) the ride is his camera, then it lands.
  if (f.hold && f.land && (f.land as { freeze?: boolean }).freeze && t >= f.land.at) {
    const own = f.chase ? chaseCamera(f, f.chase, (u) => followedPose(f, u, hour), f.land.at, d) : followCameraOwn(f, f.land.at, d, hour);
    return easeCamera(f, t, landCamera(own, [own[0], own[1], f.hold[2], own[3], f.hold[4]], f.land, t));
  }
  if (f.hold && f.land) return easeCamera(f, t, landCamera(f.chase ? chaseCamera(f, f.chase, (u) => followedPose(f, u, hour), t, d) : followCameraOwn(f, t, d, hour), f.hold, f.land, t));
  if (f.hold) return easeCamera(f, t, f.hold);
  if (f.eye) return easeCamera(f, t, eyeFollowCamera(f, t));
  if (f.chase) return easeCamera(f, t, chaseCamera(f, f.chase, (u) => followedPose(f, u, hour), t, d));
  return easeCamera(f, t, followCameraOwn(f, t, d, hour));
}

/** The riding camera eased onto the fixed one (follow.land): smoothstep from `at` over `seconds`, the bearing the
 *  short way round. */
export function landCamera(own: number[], hold: number[], land: { at: number; seconds: number; curve?: boolean }, t: number): [number, number, number, number, number] {
  const k0 = Math.min(1, Math.max(0, (t - land.at) / Math.max(0.001, land.seconds))), k = k0 * k0 * (3 - 2 * k0);
  if (land.curve && k > 0) return flyCurve(own, hold, k);
  const db = ((hold[3] - own[3] + 540) % 360) - 180;
  return [own[0] + (hold[0] - own[0]) * k, own[1] + (hold[1] - own[1]) * k, own[2] + (hold[2] - own[2]) * k, (own[3] + db * k + 360) % 360, own[4] + (hold[4] - own[4]) * k];
}

function followCameraOwn(f: Follow, t: number, d: number, hour: number): [number, number, number, number, number] {
  const car = followedCar(f, t, hour);
  const turn = (f.orbit ?? 0) * Math.min(1, Math.max(0, t / Math.max(0.001, d))) + turnInAt(f, t);
  const a = f.ahead ?? 0, b = (car.bearing * Math.PI) / 180;
  if (a) { car.lng += (Math.sin(b) * a) / mLng(car.lat); car.lat += (Math.cos(b) * a) / M_LAT; }
  return [car.lng, car.lat, f.zoom ?? 18, f.north ? turn : (car.bearing + turn + 360) % 360, f.pitch ?? 62];
}

/** The camera's starting turn easing out (follow.turnIn), 0 without. */
export function turnInAt(f: Follow, t: number): number {
  if (!f.turnIn) return 0;
  const k = Math.min(1, Math.max(0, t / Math.max(0.001, f.turnIn.seconds)));
  return f.turnIn.deg * (1 - k * k * (3 - 2 * k));
}

/** The car currently followed, shared with the cars layer (set by the export each frame; null otherwise). */
let current: FollowedCar | null = null;
export const setFollowedCar = (c: FollowedCar | null) => { current = c; };
export const followed = () => current;

/** Van Wijk & Nuij's smooth zoom-and-pan, as MapLibre's flyTo (rho 1.42, a 1000 px viewport): the centre and the
 *  zoom at progress `k` (0..1) from `a` to `b`; bearing and pitch eased along. Pure. */
export function flyCurve(a: number[], b: number[], k: number): [number, number, number, number, number] {
  const merc = (lng: number, lat: number) => [(lng + 180) / 360, (1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) / 2];
  const unmerc = (x: number, y: number) => [x * 360 - 180, (360 / Math.PI) * Math.atan(Math.exp(Math.PI * (1 - 2 * y))) - 90];
  const z0 = a[2], z1 = b[2], W = 512 * 2 ** z0;
  const [x0, y0] = merc(a[0], a[1]), [x1, y1] = merc(b[0], b[1]);
  const u1 = Math.hypot((x1 - x0) * W, (y1 - y0) * W), w0 = 1000, w1 = w0 / 2 ** (z1 - z0), rho = 1.42, r2 = rho * rho;
  const db = ((b[3] - a[3] + 540) % 360) - 180, bear = (a[3] + db * k + 360) % 360, pitch = a[4] + (b[4] - a[4]) * k;
  let u: number, z: number;
  if (u1 < 1e-6) { z = z0 + (z1 - z0) * k; u = 1; }
  else {
    const bb = (i: number) => (w1 * w1 - w0 * w0 + (i ? -1 : 1) * r2 * r2 * u1 * u1) / (2 * (i ? w1 : w0) * r2 * u1);
    const r = (i: number) => Math.log(Math.sqrt(bb(i) * bb(i) + 1) - bb(i));
    const r0 = r(0), S = (r(1) - r0) / rho, s = k * S;
    const w = Math.cosh(r0) / Math.cosh(r0 + rho * s);
    u = (w0 * ((Math.cosh(r0) * Math.tanh(r0 + rho * s) - Math.sinh(r0)) / r2)) / u1;
    z = z0 + Math.log2(1 / w);
  }
  const [lng, lat] = unmerc(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u);
  return [lng, lat, k >= 1 ? z1 : z, bear, pitch];
}
