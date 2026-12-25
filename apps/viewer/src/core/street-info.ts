// What the street under the car says (N12): the nearest drivable way and its tags from the streets source, the next
// pedestrian crossing ahead. Pure geometry in the drive's local frame (metres east / north of the origin); null where
// OpenStreetMap has no tag, never a guess.

export interface WaySeg { ax: number; ay: number; bx: number; by: number; props: Record<string, unknown> }
export interface CrossingPt { x: number; y: number; signals: boolean; kind: string | null }

export interface StreetInfo {
  name: string | null;
  /** km/h, or null when the way has no usable maxspeed tag. */
  maxspeed: number | null;
  lanes: number | null;
  /** The turn:lanes tag as written ("left|through|through;right"), or null. */
  turnLanes: string | null;
  surface: string | null;
  oneway: boolean;
  /** Metres to the car, so the readout can say when it is between streets. */
  distance: number;
}

const RAD = Math.PI / 180;

/** Metres from (x, y) to a segment. */
const segDistance = (s: WaySeg, x: number, y: number) => { const dx = s.bx - s.ax, dy = s.by - s.ay; const len2 = dx * dx + dy * dy || 1; const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (y - s.ay) * dy) / len2)); return Math.hypot(s.ax + dx * t - x, s.ay + dy * t - y); };

/** The way whose segment is nearest to (x, y), within `within` metres. */
export function nearestWay(segs: WaySeg[], x: number, y: number, within = 14): StreetInfo | null {
  let best: { d: number; s: WaySeg } | null = null;
  for (const s of segs) {
    const dx = s.bx - s.ax, dy = s.by - s.ay;
    const len2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (y - s.ay) * dy) / len2));
    const d = Math.hypot(s.ax + dx * t - x, s.ay + dy * t - y);
    if (d <= within && (!best || d < best.d)) best = { d, s };
  }
  if (!best) return null;
  const p = best.s.props;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const str = (v: unknown) => (typeof v === 'string' && v ? v : null);
  return { name: str(p.name), maxspeed: num(p.maxspeed), lanes: num(p.lanes), turnLanes: str(p.turn_lanes), surface: str(p.surface), oneway: p.oneway === 1 || p.oneway === true, distance: best.d };
}

/** The nearest crossing ahead of the car: within `ahead` metres along the heading and `lateral` metres to the side. */
export function crossingAhead(points: CrossingPt[], x: number, y: number, heading: number, ahead = 150, lateral = 7): { distance: number; signals: boolean; kind: string | null } | null {
  const fx = Math.sin(heading * RAD), fy = Math.cos(heading * RAD);
  let best: { distance: number; signals: boolean; kind: string | null } | null = null;
  for (const c of points) {
    const dx = c.x - x, dy = c.y - y;
    const along = dx * fx + dy * fy;
    const side = Math.abs(dx * fy - dy * fx);
    if (along < 2 || along > ahead || side > lateral) continue;
    if (!best || along < best.distance) best = { distance: along, signals: c.signals, kind: c.kind };
  }
  return best;
}

/** "50" / "50 km/h" / "30 mph" / "RO:urban" as km/h; anything else null. */
export function parseMaxspeed(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const s = v.trim();
  const implicit: Record<string, number> = { 'RO:urban': 50, 'RO:rural': 90, 'RO:trunk': 100, 'RO:motorway': 130, walk: 7 };
  if (s in implicit) return implicit[s];
  const m = /^(\d+(?:\.\d+)?)\s*(mph|km\/h|kmh)?$/.exec(s);
  if (!m) return null;
  const n = Number(m[1]);
  return m[2] === 'mph' ? Math.round(n * 1.609344) : Math.round(n);
}

/**  (after slop-newyork's "X & Y"): the other street at the car's place: the nearest segment within `within` metres
 *  whose name differs from the street under the car; null away from a junction or where the other way has no name. */
export function crossStreet(segs: WaySeg[], x: number, y: number, name: string | null, within = 22): string | null {
  let best: { d: number; name: string } | null = null;
  for (const s of segs) {
    const n = s.props.name;
    if (typeof n !== 'string' || !n || n === name) continue;
    const d = segDistance(s, x, y);
    if (d <= within && (!best || d < best.d)) best = { d, name: n };
  }
  return best?.name ?? null;
}
