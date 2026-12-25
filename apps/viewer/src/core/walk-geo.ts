// The walking map's own geometry (guam walking map, src/geo.js), ported as it is: the walked part of the route is
// the slice of the WHOLE route up to the metres walked, and the dot is the point that far along it, its heading the
// segment's. Pure.
export type LngLat = [number, number];
const R = 6371008.8;
const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance in metres between [lon, lat] points. */
export function distance(a: LngLat, b: LngLat): number {
  const dLat = rad(b[1] - a[1]), dLon = rad(b[0] - a[0]);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}
/** Initial bearing in degrees (0 = north, clockwise) from a to b. */
export function bearing(a: LngLat, b: LngLat): number {
  const y = Math.sin(rad(b[0] - a[0])) * Math.cos(rad(b[1]));
  const x = Math.cos(rad(a[1])) * Math.sin(rad(b[1])) - Math.sin(rad(a[1])) * Math.cos(rad(b[1])) * Math.cos(rad(b[0] - a[0]));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}
/** Cumulative distance along a line, one value per vertex. */
export function cumulative(coords: LngLat[]): number[] {
  const out = [0];
  for (let i = 1; i < coords.length; i++) out.push(out[i - 1] + distance(coords[i - 1], coords[i]));
  return out;
}
/** Point at distance d (metres) along the line, plus the heading there. */
export function pointAlong(coords: LngLat[], cum: number[], d: number): { point: LngLat; heading: number; index: number } {
  const total = cum[cum.length - 1];
  const t = Math.max(0, Math.min(total, d));
  let i = 1;
  while (i < cum.length - 1 && cum[i] < t) i++;
  const seg = cum[i] - cum[i - 1] || 1;
  const f = (t - cum[i - 1]) / seg;
  const a = coords[i - 1], b = coords[i];
  return { point: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], heading: bearing(a, b), index: i };
}
/** The part of the line already walked, up to distance d. */
export function sliceTo(coords: LngLat[], cum: number[], d: number): LngLat[] {
  const { point, index } = pointAlong(coords, cum, d);
  return [...coords.slice(0, index), point];
}
/** The legs joined into the one route of the tour (each leg's first point dropped when it repeats the last). */
export function joinLegs(legs: LngLat[][]): LngLat[] {
  const out: LngLat[] = [];
  for (const l of legs) for (const p of l) { const q = out[out.length - 1]; if (!q || q[0] !== p[0] || q[1] !== p[1]) out.push(p); }
  return out;
}
