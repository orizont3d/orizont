// A route on the map: the ribbon of a ride or of a landing approach, with the part done and the part left. Pure
// geometry here (metres on the sphere, the share done along the line); map/route-ribbon.ts draws it.

/** fx.route.*: the ribbon's look. Colours empty = white for the route, the theme's sun for the part done. */
export const ROUTE = {
  width: 5,
  color: '',
  remainingOpacity: 0.45,
  doneColor: '',
  /** Px between chevrons along the line; 0 = none. */
  chevronSpacing: 70,
  chevronSize: 0.6,
  /** Width of the soft glow under the ribbon, px; 0 = none. */
  glow: 14,
  glowOpacity: 0.35,
  /** The ribbon as round dots; with remainingOpacity 0 the route draws itself as it is done. */
  dotted: false,
  /** Gap between dots, in line widths. */
  dotGap: 2.2,
  /** A column on the move: short dashes marching along the route (off with reduced motion). */
  march: false,
  /** Line widths a second. */
  marchSpeed: 4,
};
export type RouteLook = typeof ROUTE;

const R = 6371008.8;
export function metres(a: [number, number], b: [number, number]): number {
  const rad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * rad, dLng = (b[0] - a[0]) * rad;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** Distance from the start to every vertex, m. */
export function cumulative(route: [number, number][]): number[] {
  const out = [0];
  for (let i = 1; i < route.length; i++) out.push(out[i - 1] + metres(route[i - 1], route[i]));
  return out;
}

/** The share of the route done (0..1) at the point nearest to `p` (a local flat projection around p, fine for routes
 *  of a few tens of km); `cum` = cumulative(route). An empty or single-point route = 0. */
export function progressAt(route: [number, number][], cum: number[], p: [number, number]): number {
  const total = cum[cum.length - 1] ?? 0;
  if (route.length < 2 || total <= 0) return 0;
  const k = Math.cos((p[1] * Math.PI) / 180);
  const xy = (q: [number, number]) => [(q[0] - p[0]) * k * 111320, (q[1] - p[1]) * 111320];
  let best = Infinity, along = 0;
  for (let i = 0; i < route.length - 1; i++) {
    const [ax, ay] = xy(route[i]), [bx, by] = xy(route[i + 1]);
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
    const d = Math.hypot(ax + dx * t, ay + dy * t);
    if (d < best) { best = d; along = cum[i] + (cum[i + 1] - cum[i]) * t; }
  }
  return Math.min(1, Math.max(0, along / total));
}

/** The share done at a fractional vertex index (the ride counts `done` in vertices). */
export function progressAtIndex(cum: number[], index: number): number {
  const total = cum[cum.length - 1] ?? 0;
  if (total <= 0) return 0;
  const i = Math.max(0, Math.min(cum.length - 1, Math.floor(index)));
  const f = Math.min(1, Math.max(0, index - i));
  const d = i < cum.length - 1 ? cum[i] + (cum[i + 1] - cum[i]) * f : cum[i];
  return Math.min(1, d / total);
}

/** The landing approach as a route: `outM` metres out on the runway's line, to the threshold `a`, down the runway to `b`. */
export function approachRoute(a: [number, number], b: [number, number], outM = 8000): [number, number][] {
  const k = Math.cos((a[1] * Math.PI) / 180);
  const dx = (b[0] - a[0]) * k, dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const outDeg = outM / 111320;
  return [[a[0] - ((dx / len) * outDeg) / k, a[1] - (dy / len) * outDeg], a, b];
}

/** The route from its start to the share `p` done (0..1), the last vertex cut on its leg; `cum` = cumulative(route).
 *  Fewer than two points or nothing done = the first point twice (a line of no length that draws nothing). */
export function sliceRoute(route: [number, number][], cum: number[], p: number): [number, number][] {
  const total = cum[cum.length - 1] ?? 0;
  if (route.length < 2 || total <= 0 || p <= 0) return route.length ? [route[0], route[0]] : [];
  const d = Math.min(1, p) * total;
  const out: [number, number][] = [route[0]];
  for (let i = 1; i < route.length; i++) {
    if (cum[i] < d) { out.push(route[i]); continue; }
    const t = (d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1);
    const a = route[i - 1], b = route[i];
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    break;
  }
  return out;
}

/** The dash pattern (in line widths, butt caps) of dashes `dash` long every `dash + gap`, shifted `shift` along
 *  the line: a zero-length dash draws nothing, so a dash that wraps the period is split in two. */
export function marchPattern(shift: number, dash = 1.2, gap = 2.4): number[] {
  const period = dash + gap;
  const s = ((shift % period) + period) % period;
  return s <= gap ? [0, s, dash, gap - s] : [s - gap, gap, dash - (s - gap)];
}

