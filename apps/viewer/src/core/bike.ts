// The bicycle: a model, simplified speeds, the ways from OpenStreetMap as the base map
// carries them (OpenMapTiles' transportation layer: class, subclass, bicycle, access, brunnel). The same rules as
// the pipeline's bicycle reach (pipeline/sources/region_reach.py): never on motorways, trunk roads or steps, nor where
// bicycle=no; footways and pedestrian areas only where bicycles are allowed; a cycle track preferred over a road.
import { turn, type Attitude, type CarParams, type ChaseParams, type Vehicle } from './drive';

/** About 18 km/h at the top, a gentle start and a firm brake; a short wheelbase turns tight. */
export const BIKE: CarParams = { maxSpeed: 5, reverseSpeed: 0.8, accel: 1.4, brake: 4, drag: 0.35, wheelbase: 1.05, maxSteer: 38 };

const NO = new Set(['no', 'private', 'dismount', 'use_sidepath']);
const OK = new Set(['yes', 'designated', 'permissive']);
const BANNED = new Set(['motorway', 'trunk', 'rail', 'transit', 'ferry', 'aerialway', 'busway', 'bus_guideway', 'raceway']);
const PATH_NO = new Set(['steps', 'platform', 'corridor', 'elevator', 'escalator', 'bridleway']);
const ROAD_M: Record<string, number> = { primary: 14, secondary: 12, tertiary: 10, minor: 8, service: 5, track: 3.5 };

/**
 * May a bicycle use this way, how wide it is and how much it is preferred (metres of distance a better way is worth):
 * 6 for a cycle track or a way designated for bicycles, 2 for a quiet street or one where bicycles are named, 0 for a
 * busy road. Null where it may not go (and in tunnels, which the car skips too).
 */
export function bikeWay(p: Record<string, unknown>): { width: number; pref: number } | null {
  const cls = String(p.class ?? ''), sub = String(p.subclass ?? ''), bicycle = p.bicycle ? String(p.bicycle) : '', access = p.access ? String(p.access) : '';
  if (!cls || BANNED.has(cls) || p.brunnel === 'tunnel' || p.ramp === 1 && (cls === 'motorway' || cls === 'trunk')) return null;
  if (NO.has(bicycle)) return null;
  if ((access === 'no' || access === 'private') && !OK.has(bicycle)) return null;
  if (cls === 'path') {
    if (PATH_NO.has(sub)) return null;
    if (sub === 'cycleway' || bicycle === 'designated') return { width: 3, pref: 6 };
    if ((sub === 'footway' || sub === 'pedestrian') && !OK.has(bicycle)) return null;
    return { width: 3, pref: OK.has(bicycle) ? 2 : 1 };
  }
  const width = ROAD_M[cls];
  if (!width) return null;
  if (bicycle === 'designated') return { width, pref: 6 };
  return { width, pref: cls === 'minor' || cls === 'service' || cls === 'track' || bicycle === 'yes' ? 2 : 0 };
}

const RAD = Math.PI / 180;

/** The rider's eye (the V key): 1.5 m up, looking ahead; the view centre sits where the eye's ray meets the ground. */
export const POV: ChaseParams = { height: 1.5, pitch: 82, ahead: 1.5 * Math.tan(82 * RAD), below: 0 };

/** The bicycle leans into the turn (tan lean = speed x yaw rate / g, at most 20 degrees); none with reduced motion. */
export function bikeAttitude(prev: Vehicle, cur: Vehicle, dt: number, still = false): Attitude {
  if (dt <= 0 || still) return { roll: 0, pitch: 0 };
  const yaw = (turn(prev.heading, cur.heading) / dt) * RAD;
  return { roll: Math.max(-20, Math.min(20, Math.atan2(cur.speed * yaw, 9.81) / RAD)), pitch: 0 };
}
