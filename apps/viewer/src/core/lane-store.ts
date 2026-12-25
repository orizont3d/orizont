// ONE geometry for the Grigorescu street. The SUMO net's lanes round the roundabout (pipeline/sources/street_lanes.py
// -> data/<place>/traffic/street-lanes.json): each lane's shape, width, role and the lanes it leads into (the
// junctions' internal lanes, the ring among them), and the junctions' polygons. The asphalt and the kerb
// (three/street-surface-layer.ts), the cars, the queue, the parked rows and the motorcycle all ask this one store
// where a lane is (`pointAt`), as slop-newyork's traffic asks its network (lanePoint, pathPoint: the principle taken,
// not the code; MIT). On the boulevard the SUMO inner lane is the traffic lane (3.5 m) and the outer one the parking
// lane (2.3 m); their drawn centres shift so the two fill the same half road (`drawShift`, + right of travel).

export interface StoreLane {
  id: string; edge: string; index: number; lanes: number; internal: boolean; width: number; role: 'traffic' | 'parking';
  osm: string | null; twoway: boolean; speed: number; coords: [number, number][]; next: string[];
}
export interface LaneFile { centre: [number, number]; radius: number; profile: { traffic: number; parking: number }; lanes: StoreLane[]; junctions: { id: string; type: string; coords: [number, number][] }[] }

export interface LocalLane { id: string; lane: StoreLane; pts: [number, number][]; cum: number[]; length: number; width: number; shift: number }

export function drawnLane(l: StoreLane, profile: { traffic: number; parking: number }): { width: number; shift: number } {
  const profiled = !l.internal && l.lanes === 2 && l.twoway && l.osm !== null && (l.role === 'parking' || l.role === 'traffic') && l.id.endsWith(l.role === 'parking' ? '_0' : '_1');
  if (!profiled) return { width: l.width, shift: 0 };
  // SUMO's lanes of a two-way edge lie right of the axis: index 1 centred at w/2, index 0 at 1.5 w (w = 3.2).
  const half = l.width * 2;                       // the half road the two SUMO lanes fill
  const inner = profile.traffic, outer = Math.min(profile.parking, half - inner);
  return l.role === 'traffic' ? { width: inner, shift: inner / 2 - l.width / 2 } : { width: outer, shift: inner + outer / 2 - 1.5 * l.width };
}

/** The store in a layer's local metres (`toLocal`). */
export function localLanes(f: LaneFile, toLocal: (lng: number, lat: number) => [number, number]): Map<string, LocalLane> {
  const out = new Map<string, LocalLane>();
  for (const l of f.lanes) {
    const pts = l.coords.map(([lng, lat]) => toLocal(lng, lat));
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const d = drawnLane(l, f.profile);
    out.set(l.id, { id: l.id, lane: l, pts, cum, length: cum[cum.length - 1] ?? 0, width: d.width, shift: d.shift });
  }
  return out;
}

/** The point `s` m along a lane (clamped), `lateral` m right of its drawn centre: position, unit heading. Pure. */
export function pointAt(l: LocalLane, s: number, lateral = 0): { x: number; y: number; hx: number; hy: number } {
  const L = l.length, d = Math.max(0, Math.min(L, s));
  let i = 1;
  while (i < l.cum.length - 1 && l.cum[i] < d) i++;
  const a = l.pts[i - 1], b = l.pts[i], seg = l.cum[i] - l.cum[i - 1] || 1, u = (d - l.cum[i - 1]) / seg;
  const hx = (b[0] - a[0]) / seg, hy = (b[1] - a[1]) / seg, off = l.shift + lateral;
  return { x: a[0] + (b[0] - a[0]) * u + hy * off, y: a[1] + (b[1] - a[1]) * u - hx * off, hx, hy };
}

/** A lane's drawn centre line (its points shifted), for the asphalt. Pure. */
export function drawnLine(l: LocalLane): [number, number][] {
  if (!l.shift) return l.pts;
  return l.pts.map((p, i) => {
    const a = l.pts[Math.max(0, i - 1)], b = l.pts[Math.min(l.pts.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [p[0] + ((b[1] - a[1]) / L) * l.shift, p[1] - ((b[0] - a[0]) / L) * l.shift];
  });
}

/** The outermost lane of each direction of an edge (the kerb's side): index 0 of a normal edge. */
export const isOuter = (l: StoreLane) => !l.internal && l.index === 0;

const files = new Map<string, Promise<LaneFile | null>>();
export function loadLanes(url: string): Promise<LaneFile | null> {
  let p = files.get(url);
  if (!p) { p = fetch(url).then((r) => (r.ok ? (r.json() as Promise<LaneFile>) : null)).catch(() => null); files.set(url, p); }
  return p;
}

/** The store's traffic lanes as the cars' lane graph (core/car-lanes.ts Lane, core/car-flow.ts): the drawn centre
 *  line, the drawn road's height, each lane's next lanes by index (the parking lanes left out). Pure but for `zAt`. */
export function storeCarLanes(f: LaneFile, toLocal: (lng: number, lat: number) => [number, number], zAt: (lng: number, lat: number) => number, lift: number): import('./car-lanes').Lane[] {
  const local = localLanes(f, toLocal);
  const keep = [...local.values()].filter((l) => l.lane.role === 'traffic' && l.length > 0.3);
  const index = new Map(keep.map((l, i) => [l.id, i]));
  return keep.map((l, i) => {
    const pts = drawnLine(l);
    const at = [0];
    for (let k = 1; k < pts.length; k++) at.push(at[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
    return { pts, at, z: l.lane.coords.map(([lng, lat]) => zAt(lng, lat) + lift), length: at[at.length - 1], offset: 0, dir: 1 as const,
      seed: ((i * 0.6180339887) % 1), key: l.id, next: l.lane.next.map((n) => index.get(n)).filter((n): n is number => n !== undefined), ll: l.lane.coords };
  });
}
