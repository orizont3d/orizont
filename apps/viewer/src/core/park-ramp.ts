// Placed from the data, never by hand coordinates:
// - the entrance is where an OSM way of today's car park (an access road or a service way) crosses the footprint's
//   outline, the one nearest the story's `near` point when it gives one (the two-lane access road
//   that comes south from the roundabouts on DJ107R into the north corner), else the best by the road it joins (the
//   main road first), always more than `liftClear` metres from the landing pad;
// - the ramp goes in along that way: `width` metres (2 lanes), `length` metres at `slope`, side walls with a parapet,
//   a portal with a green roof at the bottom and `tunnel` metres covered under the lawn;
// - the cars: the ramp is one more two-way street in the lane graph (core/car-lanes.ts), joined to the public road at
//   the way's own vertex; its lanes sink with the ramp's floor and the cars past the portal are not drawn (they turn
//   in the dark, out of sight, and come back up on the other lane).
// Pure (lng / lat in, the plan out); the plan of the moment is kept here so the cars layer, the trees and the ramp
// layer share it.
import { CAR_CLASSES, type CarRoad, type Lane, nodeKey } from './car-lanes';
import { inPolygon } from './ez-trees';
import { localOf } from './park-alleys';

type Pt = [number, number];

export interface ParkRampLook {
  enabled: boolean;
  /** The car park's footprint (GeoJSON). */
  src: string;
  /** A point the entrance is chosen nearest to [lng, lat]; without it the best by the road it joins. */
  near?: Pt;
  /** The ramp's width between its walls (m), its length on the slope (m), its slope (rise / run). */
  width: number; length: number; slope: number;
  /** Covered metres past the portal (under the green roof), the walls' thickness and the parapet's height (m). */
  tunnel: number; wall: number; parapet: number;
  /** The landing pad [lng, lat] and the least distance (m) from it to the ramp. */
  lift?: Pt; liftClear: number;
}
export const PARK_RAMP: ParkRampLook = { enabled: false, src: 'data/cluj-napoca/utopia-hero.geojson', width: 6.5, length: 22, slope: 0.13, tunnel: 8, wall: 0.3, parapet: 1.0, liftClear: 30 };
export const parkRampLook = (fx: Record<string, unknown> | undefined): ParkRampLook => ({ ...PARK_RAMP, ...((fx?.parkRamp ?? {}) as Partial<ParkRampLook>) });
/** The step's label part (the story keeps its own). */
export const PARK_RAMP_LABEL = { en: 'The ramp to the underground car park is illustrative', ro: 'Rampa spre parcarea subterană este ilustrativă' };

const RANK: Record<string, number> = { motorway: 6, trunk: 6, primary: 5, secondary: 4, tertiary: 3, minor: 2, service: 1 };

export interface RoadLine { cls: string; coords: Pt[] }
export interface RampEntrance {
  /** Where the way crosses the outline [lng, lat]. */
  at: Pt;
  /** The way's direction into the footprint (rad from east, counter-clockwise). */
  angle: number;
  /** Where the ramp's street joins the public road [lng, lat] (`at` itself when the way is a car street). */
  join: Pt;
  /** The way from `join` to `at` [lng, lat] (both included). */
  approach: Pt[];
  cls: string;
}

const segX = (a: Pt, b: Pt, c: Pt, d: Pt): number | null => {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-12) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
};
const nearestOn = (p: Pt, a: Pt, b: Pt): { q: Pt; d: number } => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  const q: Pt = [a[0] + dx * t, a[1] + dy * t];
  return { q, d: Math.hypot(p[0] - q[0], p[1] - q[1]) };
};
const lineDist = (p: Pt, line: Pt[]) => { let d = Infinity; for (let i = 1; i < line.length; i++) d = Math.min(d, nearestOn(p, line[i - 1], line[i]).d); return d; };

/** The entrances: the ways (service or car streets) that cross the footprint's outer ring, best first: nearest `near`
 *  when given, else by the road they join, then the farthest from the pad; none within `liftClear` m of the pad. */
export function findEntrances(polys: Pt[][][], roads: RoadLine[], look: Pick<ParkRampLook, 'near' | 'lift' | 'liftClear'>): RampEntrance[] {
  const ring0 = polys[0]?.[0];
  if (!ring0 || ring0.length < 3) return [];
  const L = localOf(ring0[0]);
  const lp = polys.map((p) => p.map((r) => r.map(L.to)));
  const pubRoads = roads.filter((r) => CAR_CLASSES.includes(r.cls)), pub = pubRoads.map((r) => r.coords.map(L.to)), pubCls = pubRoads.map((r) => r.cls);
  const lift = look.lift ? L.to(look.lift) : null, near = look.near ? L.to(look.near) : null;
  const found: (RampEntrance & { score: number; p: Pt })[] = [];
  for (const r of roads) {
    if (!(r.cls === 'service' || CAR_CLASSES.includes(r.cls)) || r.coords.length < 2) continue;
    const c = r.coords.map(L.to);
    for (const poly of lp) {
      const ring = poly[0];
      for (let i = 1; i < c.length; i++) for (let k = 1; k < ring.length; k++) {
        const t = segX(c[i - 1], c[i], ring[k - 1], ring[k]);
        if (t === null) continue;
        const p: Pt = [c[i - 1][0] + (c[i][0] - c[i - 1][0]) * t, c[i - 1][1] + (c[i][1] - c[i - 1][1]) * t];
        let dx = c[i][0] - c[i - 1][0], dy = c[i][1] - c[i - 1][1];
        const len = Math.hypot(dx, dy); dx /= len; dy /= len;
        const ahead = inPolygon([p[0] + dx * 2, p[1] + dy * 2], poly);
        const inward = ahead ? 1 : -1;
        // the way outside, from the crossing back to its end
        const out: Pt[] = [p, ...(ahead ? c.slice(0, i).reverse() : c.slice(i))];
        let join: Pt = p, approach: Pt[] = [p], joins = r.cls;
        if (!CAR_CLASSES.includes(r.cls)) {
          // a service way: its outer end on a public road (within 2 m), snapped onto it
          const end = out[out.length - 1];
          let best: { q: Pt; d: number; k: number } | null = null;
          for (let k = 0; k < pub.length; k++) for (let j = 1; j < pub[k].length; j++) { const n = nearestOn(end, pub[k][j - 1], pub[k][j]); if (!best || n.d < best.d) best = { ...n, k }; }
          if (!best || best.d > 2) continue;
          joins = pubCls[best.k]; join = best.q; approach = [best.q, ...out.slice(0, -1).reverse()];
          if (Math.hypot(approach[0][0] - approach[1][0], approach[0][1] - approach[1][1]) < 0.3) approach.splice(1, 1);
        }
        if (lift && Math.hypot(p[0] - lift[0], p[1] - lift[1]) < look.liftClear) continue;
        const score = near ? -lineDist(near, c) : (RANK[joins] ?? 0) * 1000 + (lift ? Math.hypot(p[0] - lift[0], p[1] - lift[1]) : 0);
        found.push({ at: L.from(p), p, angle: Math.atan2(dy * inward, dx * inward), join: L.from(join), approach: approach.map(L.from), cls: r.cls, score });
      }
    }
  }
  found.sort((a, b) => b.score - a.score);
  // one per place (the tiles' overlap repeats a way)
  const out: RampEntrance[] = [];
  const kept: Pt[] = [];
  for (const f of found) {
    if (kept.some((k) => Math.hypot(k[0] - f.p[0], k[1] - f.p[1]) < 10)) continue;
    kept.push(f.p);
    out.push({ at: f.at, angle: f.angle, join: f.join, approach: f.approach, cls: f.cls });
  }
  return out;
}

export interface RampPlan {
  at: Pt; angle: number; join: Pt; width: number; length: number; slope: number; drop: number; tunnel: number; wall: number; parapet: number;
  /** The street the cars take [lng, lat]: from the public road to the end of the covered part. */
  street: Pt[];
  /** The footprint, walls included, open part and covered part [lng, lat] (a closed ring). */
  footprint: Pt[];
  key: string;
}

/** The ramp's frame: metres along it (s, from the outline in) and across it (w, + to the left). */
export function rampFrame(plan: Pick<RampPlan, 'at' | 'angle'>) {
  const L = localOf(plan.at), c = Math.cos(plan.angle), s = Math.sin(plan.angle);
  return {
    to: (p: Pt): Pt => { const [x, y] = L.to(p); return [x * c + y * s, -x * s + y * c]; },
    from: ([a, w]: Pt): Pt => L.from([a * c - w * s, a * s + w * c]),
  };
}

/** The plan for an entrance, or null when the ramp (walls and covered part) does not fit in the footprint or comes
 *  within `liftClear` m of the pad. */
export function rampPlan(e: RampEntrance, polys: Pt[][][], look: ParkRampLook): RampPlan | null {
  const ring0 = polys[0]?.[0];
  if (!ring0) return null;
  const L = localOf(ring0[0]), lp = polys.map((p) => p.map((r) => r.map(L.to)));
  const inside = (q: Pt) => lp.some((poly) => inPolygon(L.to(q), poly));
  const E = rampFrame(e), half = look.width / 2 + look.wall, run = look.length + look.tunnel;
  // the ramp's top: the first place along the way (within 8 m of the outline) where both walls are inside (an
  // outline crossed at a slant leaves a corner out at the crossing itself)
  let s0 = -1;
  for (let s = 0.5; s <= 8; s += 0.5) if (inside(E.from([s, -half])) && inside(E.from([s, half]))) { s0 = s; break; }
  if (s0 < 0) return null;
  const top = E.from([s0, 0]), F = rampFrame({ at: top, angle: e.angle });
  for (let k = 0; k <= 12; k++) for (const w of [-half, 0, half]) if (!inside(F.from([(run * k) / 12, w]))) return null;
  if (look.lift) {
    const lf = F.to(look.lift);
    const dx = Math.max(0, -lf[0], lf[0] - run), dy = Math.max(0, Math.abs(lf[1]) - half);
    if (Math.hypot(dx, dy) < look.liftClear) return null;
  }
  const footprint: Pt[] = ([[0, -half], [run, -half], [run, half], [0, half], [0, -half]] as Pt[]).map(F.from);
  const street = [...e.approach.slice(0, -1), e.at, ...(s0 > 0.6 ? [top] : []), F.from([look.length, 0]), F.from([run - 1, 0])];
  const drop = look.length * look.slope;
  const key = `${nodeKey(top[0], top[1])}|${e.angle.toFixed(3)}|${look.width}|${look.length}|${look.slope}|${look.tunnel}`;
  return { at: top, angle: e.angle, join: e.join, width: look.width, length: look.length, slope: look.slope, drop, tunnel: look.tunnel, wall: look.wall, parapet: look.parapet, street, footprint, key };
}

/** The first entrance whose ramp fits (null: none). */
export function planRamp(polys: Pt[][][], roads: RoadLine[], look: ParkRampLook): RampPlan | null {
  for (const e of findEntrances(polys, roads, look)) { const p = rampPlan(e, polys, look); if (p) return p; }
  return null;
}

/** The floor's depth under the ground (m, >= 0) at a point: 0 before the outline, down the slope, flat past the portal. */
export function rampDepth(plan: RampPlan, p: Pt): number {
  const [s, w] = rampFrame(plan).to(p);
  if (Math.abs(w) > plan.width / 2 + plan.wall + 0.5) return 0;
  return Math.max(0, Math.min(plan.length, s)) * plan.slope;
}

/** Whether a point is on the ramp's footprint (walls included), `margin` m wider. */
export function onRamp(plan: RampPlan, p: Pt, margin = 0): boolean {
  const [s, w] = rampFrame(plan).to(p);
  return s >= -margin && s <= plan.length + plan.tunnel + margin && Math.abs(w) <= plan.width / 2 + plan.wall + margin;
}

/** Whether a point is past the portal (under the green roof: a car there is not drawn). */
export function pastPortal(plan: RampPlan, p: Pt, beyond = 1): boolean {
  const [s, w] = rampFrame(plan).to(p);
  return s > plan.length + beyond && Math.abs(w) <= plan.width / 2 + 0.5;
}

/** The roads with the ramp's street: the join inserted as a vertex into the public roads it lies on (so the lane
 *  graph has a node there), and the ramp as a two-way street of two lanes from it to the end of the covered part. */
export function withRamp(roads: CarRoad[], plan: RampPlan): CarRoad[] {
  const L = localOf(plan.join), J = L.to(plan.join), jk = nodeKey(plan.join[0], plan.join[1]);
  const out = roads.map((r) => {
    if (!CAR_CLASSES.includes(r.cls) || r.coords.some(([x, y]) => nodeKey(x, y) === jk)) return r;
    const c = r.coords.map(L.to);
    for (let i = 1; i < c.length; i++) if (nearestOn(J, c[i - 1], c[i]).d < 0.6) return { ...r, coords: [...r.coords.slice(0, i), plan.join, ...r.coords.slice(i)] };
    return r;
  });
  out.push({ cls: 'minor', oneway: 0, coords: plan.street });
  return out;
}

/** The ramp's lanes sunk with its floor (their points' depth under the ground taken off their height). */
export function sinkRampLanes(lanes: Lane[], plan: RampPlan): void {
  for (const l of lanes) {
    if (!l.ll) continue;
    for (let i = 0; i < l.ll.length && i < l.z.length; i++) { const d = rampDepth(plan, l.ll[i]); if (d > 0) l.z[i] -= d; }
  }
}

// The plan of the moment (set by the ramp layer from the loaded tiles; null when the effect is off).
let now: RampPlan | null = null;
const listeners = new Set<(p: RampPlan | null) => void>();
export const parkRampNow = () => now;
export function setParkRamp(p: RampPlan | null) {
  if ((p?.key ?? '') === (now?.key ?? '')) return;
  now = p;
  for (const f of listeners) f(p);
}
export function onParkRamp(f: (p: RampPlan | null) => void): () => void { listeners.add(f); return () => listeners.delete(f); }

/** pastPortal in another layer's local metres (`toLocal`, as the cars layer's): whether a car's centre there is not drawn. */
export function portalHider(plan: RampPlan, toLocal: (lng: number, lat: number) => [number, number], beyond = 1): (x: number, y: number) => boolean {
  const F = rampFrame(plan), a = toLocal(...plan.at), b = toLocal(...F.from([plan.length, 0]));
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len;
  const reach = plan.length + plan.tunnel + 2, side = plan.width / 2 + 0.5;
  return (x, y) => { const s = (x - a[0]) * ux + (y - a[1]) * uy, w = -(x - a[0]) * uy + (y - a[1]) * ux; return s > len + beyond && s < len + reach && Math.abs(w) <= side; };
}

/** The park's trees off the ramp (their trunk 2 m clear of its footprint) and its alleys cut where they cross it
 *  (pieces under 4 m dropped). Unchanged without a plan. */
export function rampCut<T extends { lng: number; lat: number }>(plan: RampPlan | null, trees: T[], alleys: Pt[][] | null): { trees: T[]; alleys: Pt[][] | null } {
  if (!plan) return { trees, alleys };
  const kept = trees.filter((t) => !onRamp(plan, [t.lng, t.lat], 2));
  if (!alleys) return { trees: kept, alleys };
  const out: Pt[][] = [];
  for (const line of alleys) {
    let cur: Pt[] = [];
    for (const p of line) {
      if (onRamp(plan, p, 1.5)) { if (cur.length > 1) out.push(cur); cur = []; } else cur.push(p);
    }
    if (cur.length > 1) out.push(cur);
  }
  const L = localOf(plan.at);
  return { trees: kept, alleys: out.filter((l) => { let d = 0; for (let i = 1; i < l.length; i++) { const a = L.to(l[i - 1]), b = L.to(l[i]); d += Math.hypot(b[0] - a[0], b[1] - a[1]); } return d >= 4; }) };
}
