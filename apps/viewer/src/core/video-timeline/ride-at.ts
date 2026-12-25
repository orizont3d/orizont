import { type Story } from '../stories';
import { stepAt } from './step-at';
import { followSpeed, followedCar, hourOf } from '../follow';
import { clockAt } from './clock-at';
import { heavyFollowedCar, heavyRide, lineLength } from '../heavy-follow';
import { CIRRUS, bikeModelOf } from '../cirrus';
import { leanAt, trailAt, type TrailPoint } from '../cirrus-pose';
import { timedPose } from '../chase-camera';

/** The two-wheeler at `t` on a follow step that draws one (`follow.vehicle: 'bike'`), with its
 *  pace in m/s; null elsewhere (the cars layer then draws no followed car on such a step). */
export interface RideAt { lng: number; lat: number; bearing: number; speed: number; moto?: boolean; model?: 'classic' | 'cirrus'; distance: number;
  /** Cirrus only: the bank in degrees (signed, + = right) and the light trail in metres east / north of the vehicle, oldest first. */
  lean?: number; trail?: TrailPoint[];
  /** The ride's line and the seconds into the step, for the cars that keep out of its lane (core/car-yield.ts). */
  line?: [number, number][]; elapsed?: number }
export function rideAt(s: Story, t: number, still = false): RideAt | null {
  const { i, start } = stepAt(s, t);
  const f = s.steps[i]?.follow;
  if (!f || (f.vehicle !== 'bike' && f.vehicle !== 'moto')) return null;
  const hour = hourOf(clockAt(s, t));
  const moto = f.vehicle === 'moto' ? { moto: true, model: bikeModelOf(f.model) } : {};
  // `distance`: the metres ridden along the line at t (what a model that turns by distance, Cirrus, reads).
  // Cirrus (stage 2): the lean from the line's bend and the trail from its points, none under reduced motion.
  // The trail is a streak of the tail light in motion: it shortens with the pace as the machine brakes and is
  // gone when it stands (parked, or at the line's end).
  const pace = f.speed ?? followSpeed(hour);
  const streak = (pts: TrailPoint[], speed: number) => { const n = Math.ceil(pts.length * Math.min(1, Math.max(0, speed / Math.max(1e-6, pace)))); return n < 2 ? [] : pts.slice(pts.length - n); };
  const extra = (at0: Omit<RideAt, 'lean' | 'trail'>): RideAt => {
    const at = { ...at0, line: f.line, elapsed: Math.max(0, t - start) };
    return at.model === 'cirrus' && !still
      ? { ...at, lean: leanAt(f.line, at.distance, at.speed), trail: streak(trailAt(f.line, at.distance, at.speed, CIRRUS.trail.height), at.speed) } : at;
  };
  if (f.smooth) {
    // The metres from the same ride as the position (a parked ending stops short of the line's end).
    const d = s.steps[i].duration;
    return extra({ ...heavyFollowedCar(f, t - start, d, hour), ...moto, distance: heavyRide(f, t - start, d, hour).s });
  }
  // A timed line (a vehicle's track of the traffic scenario): the place, the pace and the metres are the track's.
  if (f.times) { const p = timedPose(f.line, f.times, t - start); return extra({ lng: p.lng, lat: p.lat, bearing: p.bearing, speed: p.speed, ...moto, distance: p.s }); }
  const speed = f.speed ?? followSpeed(hour);
  return extra({ ...followedCar(f, t - start, hour), speed, ...moto, distance: Math.min(lineLength(f.line), Math.max(0, t - start) * speed) });
}
