// The walking tour: where a position sits along the route, the next stop ahead in metres and minutes, arriving at
// a stop, and the shapes drawn for the live position (the accuracy circle and the heading arrow). Pure geometry
// in local metres; the position never leaves the browser (ui/WalkPanel.tsx).

export interface WalkStop { id: string; name: string; what: string; along: number; at: [number, number]; wikidata?: string; wikipedia?: string }
export interface WalkTour { route: [number, number][]; length: number; stops: WalkStop[] }

/** Walking pace for the minutes shown: 4.5 km/h, an unhurried city walk with stops. */
export const PACE_M_PER_MIN = 75;
/** A stop counts as reached inside this radius, widened by a poor GPS fix up to ARRIVE_MAX. */
export const ARRIVE_M = 25, ARRIVE_MAX = 50;

const K_LAT = 110540;
const kx = (lat: number) => 111320 * Math.cos((lat * Math.PI) / 180);

/** The tour from walk.geojson: the route line and the stops in their order along it. */
export function readTour(fc: GeoJSON.FeatureCollection): WalkTour | null {
  const line = fc.features.find((f) => f.properties?.kind === 'route' && f.geometry.type === 'LineString');
  if (!line) return null;
  const route = (line.geometry as GeoJSON.LineString).coordinates.map((c) => [c[0], c[1]] as [number, number]);
  const stops = fc.features.filter((f) => f.properties?.kind === 'stop' && f.geometry.type === 'Point').map((f) => {
    const p = f.properties!, c = (f.geometry as GeoJSON.Point).coordinates;
    return { id: String(p.id), name: String(p.name), what: String(p.what), along: Number(p.along), at: [c[0], c[1]] as [number, number],
      ...(p.wikidata ? { wikidata: String(p.wikidata) } : {}), ...(p.wikipedia ? { wikipedia: String(p.wikipedia) } : {}) };
  }).sort((a, b) => a.along - b.along);
  return { route, length: Number(line.properties?.length) || routeLength(route), stops };
}

export function metres(a: [number, number], b: [number, number]): number {
  return Math.hypot((b[0] - a[0]) * kx((a[1] + b[1]) / 2), (b[1] - a[1]) * K_LAT);
}

export function routeLength(route: [number, number][]): number {
  let s = 0;
  for (let i = 1; i < route.length; i++) s += metres(route[i - 1], route[i]);
  return s;
}

/** Metres along the route to the point nearest `p`, and how far `p` is from the route. */
export function locate(route: [number, number][], p: [number, number]): { along: number; off: number } {
  const x = kx(p[1]);
  let best = { along: 0, off: Infinity }, run = 0;
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1], b = route[i];
    const ax = (a[0] - p[0]) * x, ay = (a[1] - p[1]) * K_LAT, dx = (b[0] - a[0]) * x, dy = (b[1] - a[1]) * K_LAT;
    const seg = Math.hypot(dx, dy);
    const t = seg ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (seg * seg))) : 0;
    const off = Math.hypot(ax + t * dx, ay + t * dy);
    if (off < best.off) best = { along: run + t * seg, off };
    run += seg;
  }
  return best;
}

/** The point `along` metres down the route (the simulated walk for clips and desks without GPS), with its heading. */
export function pointAt(route: [number, number][], along: number): { at: [number, number]; heading: number } {
  let run = 0;
  for (let i = 1; i < route.length; i++) {
    const seg = metres(route[i - 1], route[i]);
    if (run + seg >= along || i === route.length - 1) {
      const t = seg ? Math.max(0, Math.min(1, (along - run) / seg)) : 0;
      const a = route[i - 1], b = route[i];
      return { at: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], heading: bearing(a, b) };
    }
    run += seg;
  }
  return { at: route[0], heading: 0 };
}

/** Compass bearing from a to b, degrees clockwise from north. */
export function bearing(a: [number, number], b: [number, number]): number {
  const deg = (Math.atan2((b[0] - a[0]) * kx((a[1] + b[1]) / 2), (b[1] - a[1]) * K_LAT) * 180) / Math.PI;
  return (deg + 360) % 360;
}

/** The next stop not yet passed (with a few metres' grace), the metres left along the route and the minutes on foot. */
export function nextStop(tour: WalkTour, along: number, visited: ReadonlySet<string> = new Set()): { stop: WalkStop; m: number; min: number } | null {
  const stop = tour.stops.find((s) => s.along >= along - ARRIVE_M && !visited.has(s.id));
  if (!stop) return null;
  const m = Math.max(0, Math.round(stop.along - along));
  return { stop, m, min: Math.max(1, Math.round(m / PACE_M_PER_MIN)) };
}

/** True when the position is at the stop: within ARRIVE_M, or within the GPS accuracy up to ARRIVE_MAX. */
export function arrived(stop: WalkStop, at: [number, number], accuracy = 0): boolean {
  return metres(stop.at, at) <= Math.max(ARRIVE_M, Math.min(accuracy, ARRIVE_MAX));
}

/** A circle of `r` metres round `c` as a polygon ring (the GPS accuracy). */
export function circle(c: [number, number], r: number, n = 48): [number, number][] {
  const ring: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 2 * Math.PI;
    ring.push([c[0] + (Math.sin(a) * r) / kx(c[1]), c[1] + (Math.cos(a) * r) / K_LAT]);
  }
  return ring;
}

/** The heading arrow: a narrow triangle of `size` metres pointing along `heading` from just ahead of `c`. */
export function arrow(c: [number, number], heading: number, size = 14): [number, number][] {
  const h = (heading * Math.PI) / 180;
  const pt = (fwd: number, side: number): [number, number] => [
    c[0] + (Math.sin(h) * fwd + Math.cos(h) * side) / kx(c[1]),
    c[1] + (Math.cos(h) * fwd - Math.sin(h) * side) / K_LAT,
  ];
  return [pt(size, 0), pt(size * 0.25, size * 0.4), pt(size * 0.45, 0), pt(size * 0.25, -size * 0.4), pt(size, 0)];
}

/** This page's address with the tour open, the link the QR code carries to a phone. */
export function tourLink(href: string): string {
  const u = new URL(href);
  u.searchParams.set('walk', '1');
  return u.toString();
}
