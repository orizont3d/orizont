// The evening queue at the Grigorescu roundabout, ILLUSTRATIVE. The SUMO scenario sees almost no queue there (the
// step's own text says so: "Here the model is untested against real data"); people who drive it see one every evening.
// A queue is a line (lng, lat) in the direction of travel ending at the stop line, a lane `offset` metres right of it,
// filled bumper to bumper (`gap` m per car, a little uneven by each car's seed) and crawling forward at `crawl` m/s.
// No number of the model is tied to it; the step labels the cars illustrative.

export interface CarQueue {
  /** The road's line in the direction of travel, its last point the stop line. */
  line: [number, number][];
  /** Metres right of the line the lane runs (driving on the right). */
  offset?: number;
  /** Metres from one car's middle to the next's (a 4.4 m car and its gap). */
  gap?: number;
  /** The crawl, m/s; the front car leaves and every car takes the next slot each gap / crawl seconds. */
  crawl?: number;
  /** 'dark': darker bodies than the fleet's (the queue at dusk); absent = the fleet's colours. */
  palette?: 'dark';
  /** The metres the queue has moved by the step's second, knots [second, metres] (linear between, held at the ends),
   *  instead of `crawl` x the clock. */
  moveAt?: [number, number][];
  /** The queue's place (its car id, counted from the queue's start) that the motorcycle takes: no car drawn there. */
  skip?: number;
}

export interface QueueSlot { x: number; y: number; z: number; hx: number; hy: number; seed: number }
export interface QueueLane { pts: [number, number][]; cum: number[]; z?: number[] }

const GAP = 6.6, CRAWL = 0.12;

/** A queue's lane in local metres (`toLocal`), offset right of the line, as cumulative distances. */
export function queueLane(q: CarQueue, toLocal: (lng: number, lat: number) => [number, number]): { pts: [number, number][]; cum: number[] } {
  const raw = q.line.map(([lng, lat]) => toLocal(lng, lat));
  const off = q.offset ?? 0;
  const pts: [number, number][] = raw.map((p, i) => {
    const a = raw[Math.max(0, i - 1)], b = raw[Math.min(raw.length - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    return [p[0] + (dy / L) * off, p[1] - (dx / L) * off];
  });
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, cum };
}

/** A small seeded 0..1 per car index (the same car the same colour and gap at every frame). */
export const queueSeed = (k: number, i: number) => { const s = Math.sin((k + 1) * 127.1 + i * 311.7) * 43758.5453; return s - Math.floor(s); };

/** The cars of one queue at time `t` (s): from the stop line back to the line's start. Each car's identity is its
 *  place counted from the queue's start (`n` the index from the back), so a car keeps its colour as the queue moves;
 *  the front car leaves past the stop line only when its slot wraps (each gap / crawl seconds). */
export function queueCars(lane: QueueLane, q: CarQueue, t: number, k: number, stepSecond: number | null = null): QueueSlot[] {
  const gap = q.gap ?? GAP, crawl = q.crawl ?? CRAWL, L = lane.cum[lane.cum.length - 1] ?? 0;
  if (L <= 0 || gap <= 0) return [];
  const moved = q.moveAt?.length ? movedAt(q.moveAt, stepSecond ?? 0) : Math.max(0, t) * crawl, shift = moved % gap, turns = Math.floor(moved / gap);
  const out: QueueSlot[] = [];
  for (let j = 0; ; j++) {
    const back = j * gap - shift + 1.2; // the front car's middle 1.2 m behind the stop line at the slot's start
    if (back > L - 2.2) break;
    if (back < 0.4) continue;
    const id = turns + j, seed = queueSeed(k, id);
    if (q.skip !== undefined && id === q.skip) continue;
    const s = L - back + (seed - 0.5) * 0.9;
    let i = 1;
    while (i < lane.cum.length - 1 && lane.cum[i] < s) i++;
    const a = lane.pts[i - 1], b = lane.pts[i], seg = lane.cum[i] - lane.cum[i - 1] || 1, u = Math.min(1, Math.max(0, (s - lane.cum[i - 1]) / seg));
    const z = lane.z ? lane.z[i - 1] + (lane.z[i] - lane.z[i - 1]) * u : 0;
    out.push({ x: a[0] + (b[0] - a[0]) * u, y: a[1] + (b[1] - a[1]) * u, z, hx: (b[0] - a[0]) / seg, hy: (b[1] - a[1]) / seg, seed });
  }
  return out;
}

/** Whether a point (local m) heading (hx, hy) lies in one of the queues' lanes, same way: the model's own moving cars
 *  stay out of the queued lane (within `half` m of it, heading within ~70 degrees). */
export function inQueueLane(lanes: { pts: [number, number][] }[], x: number, y: number, hx: number, hy: number, half = 2.2): boolean {
  for (const l of lanes) {
    for (let i = 1; i < l.pts.length; i++) {
      const a = l.pts[i - 1], b = l.pts[i], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1;
      const u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L2));
      const cx = a[0] + dx * u - x, cy = a[1] + dy * u - y;
      if (cx * cx + cy * cy > half * half) continue;
      const hl = Math.hypot(hx, hy) || 1;
      if ((hx * dx + hy * dy) / (hl * Math.sqrt(L2)) > 0.34) return true;
    }
  }
  return false;
}

/** The metres moved at second `u` on knots [second, metres]: linear between, held at the ends. Pure. */
export function movedAt(knots: [number, number][], u: number): number {
  if (u <= knots[0][0]) return knots[0][1];
  for (let i = 1; i < knots.length; i++) if (u <= knots[i][0]) { const [a, ma] = knots[i - 1], [b, mb] = knots[i]; return ma + (mb - ma) * ((u - a) / Math.max(1e-9, b - a)); }
  return knots[knots.length - 1][1];
}
