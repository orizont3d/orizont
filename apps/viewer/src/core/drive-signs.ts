// The driving signs: what OpenStreetMap says about the street ahead, as a panel in the scene and a header over the
// map: the speed limit (or "unknown"), an arrow per lane from turn:lanes, the next crossing's distance and the traffic
// signals ahead. Pure; never a guess where the tag is missing.
import type { CrossingPt } from './street-info';

const RAD = Math.PI / 180;

const ARROW: Record<string, string> = {
  left: '←', sharp_left: '↰', slight_left: '↖', through: '↑', slight_right: '↗', right: '→', sharp_right: '↱',
  reverse: '↶', merge_to_left: '⇠', merge_to_right: '⇢', none: '',
};

/** One entry per lane, left to right, each the arrows its turn:lanes value lists ('' for a lane with no marking,
 *  '?' for a value OSM does not define). Null without the tag. */
export function laneArrows(turnLanes: string | null): string[][] | null {
  if (!turnLanes) return null;
  return turnLanes.split('|').map((lane) => (lane.trim() === '' ? [''] : lane.split(';').map((v) => ARROW[v.trim()] ?? '?')));
}

/** The traffic signals within `ahead` metres along the heading (and `lateral` to the side): how many lights to come. */
export function signalsAhead(points: CrossingPt[], x: number, y: number, heading: number, ahead = 500, lateral = 9): number {
  const fx = Math.sin(heading * RAD), fy = Math.cos(heading * RAD);
  let n = 0;
  for (const c of points) {
    if (!c.signals) continue;
    const dx = c.x - x, dy = c.y - y;
    const along = dx * fx + dy * fy;
    if (along >= 2 && along <= ahead && Math.abs(dx * fy - dy * fx) <= lateral) n++;
  }
  return n;
}

/** The speed against the limit: 'unknown' without a limit, 'over' above it (+3 km/h of a speedometer's margin). */
export function speedState(kmh: number, limit: number | null): 'unknown' | 'ok' | 'over' {
  if (limit === null) return 'unknown';
  return kmh > limit + 3 ? 'over' : 'ok';
}

/** How close the next crossing is, 0 (150 m or none) to 1 (there): the vertical bar's fill. */
export const crossingProgress = (distance: number | null, range = 150) => (distance === null ? 0 : Math.max(0, Math.min(1, 1 - distance / range)));
