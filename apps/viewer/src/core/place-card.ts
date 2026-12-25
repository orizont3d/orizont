// The place card for a stranger: what is near a chosen point, from the place's own data. Pure functions on plain data
// (read from the tiles and files by ui/place-card-data.ts); every answer is null when the data does not say (null
// over wrong), and every distance is in metres on an equirectangular approximation (enough within a city).
export type Pt = [number, number];

const R = 6371008.8, RAD = Math.PI / 180;
/** Metres between two lng/lat points (equirectangular). */
export function dist(a: Pt, b: Pt): number {
  const x = (b[0] - a[0]) * RAD * Math.cos(((a[1] + b[1]) / 2) * RAD), y = (b[1] - a[1]) * RAD;
  return Math.hypot(x, y) * R;
}

/** Metres from a point to a polyline. */
export function distToLine(p: Pt, line: Pt[]): number {
  if (line.length === 1) return dist(p, line[0]);
  const kx = Math.cos(p[1] * RAD) * RAD * R, ky = RAD * R;
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const ax = (line[i][0] - p[0]) * kx, ay = (line[i][1] - p[1]) * ky, bx = (line[i + 1][0] - p[0]) * kx, by = (line[i + 1][1] - p[1]) * ky;
    const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}

/** Walking pace of the city's models: 4.5 km/h. */
export const PACE_M_PER_MIN = 75;

export interface Stop { name: string | null; modes: string; at: Pt }
/** The `k` nearest stops within `max` metres, with their straight distance and the minutes at walking pace. */
export function nearestStops(p: Pt, stops: Stop[], max = 500, k = 3): { name: string | null; modes: string; m: number; min: number }[] {
  const seen = new Set<string>();
  return stops.map((s) => ({ ...s, m: dist(p, s.at) })).filter((s) => s.m <= max).sort((a, b) => a.m - b.m)
    .filter((s) => { const key = `${s.name ?? ''}|${s.modes}`; if (s.name && seen.has(key)) return false; seen.add(key); return true; })
    .slice(0, k).map((s) => ({ name: s.name, modes: s.modes, m: Math.round(s.m), min: Math.max(1, Math.ceil(s.m / PACE_M_PER_MIN)) }));
}

export interface Line { ref: string | null; mode: string; coords: Pt[][] }
/** The lines passing within `max` metres, their refs grouped by mode (natural order: 3, 24, 24B, 35). */
export function linesNear(p: Pt, lines: Line[], max = 300): { mode: string; refs: string[] }[] {
  const by = new Map<string, Set<string>>();
  for (const l of lines) {
    if (!l.ref || !l.coords.some((c) => distToLine(p, c) <= max)) continue;
    if (!by.has(l.mode)) by.set(l.mode, new Set());
    by.get(l.mode)!.add(l.ref);
  }
  const cmp = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });
  return [...by.entries()].sort((a, b) => cmp(a[0], b[0])).map(([mode, refs]) => ({ mode, refs: [...refs].sort(cmp) }));
}

/** The modelled noise of the nearest road within `max` metres (dB), or null. */
export function noiseNear(p: Pt, roads: { db: number | null; coords: Pt[][] }[], max = 80): number | null {
  let best: { d: number; db: number } | null = null;
  for (const r of roads) {
    if (typeof r.db !== 'number') continue;
    const d = Math.min(...r.coords.map((c) => distToLine(p, c)));
    if (d <= max && (!best || d < best.d)) best = { d, db: r.db };
  }
  return best ? Math.round(best.db) : null;
}

export interface Sensor { name: string | null; pm25: number | null; time: string | null; at: Pt }
/** The nearest sensor with a PM2.5 reading within `max` metres, or null. */
export function nearestSensor(p: Pt, sensors: Sensor[], max = 2000): (Sensor & { m: number }) | null {
  const s = sensors.filter((x) => typeof x.pm25 === 'number').map((x) => ({ ...x, m: Math.round(dist(p, x.at)) })).filter((x) => x.m <= max).sort((a, b) => a.m - b.m)[0];
  return s ?? null;
}

/** The residents' 100 m cell nearest the point within `max` metres (its minutes stand for the point), or null: where
 *  nobody lives the walking model has no cell, and the card says so. */
export function cellNear(cells: { lon: number[]; lat: number[] }, p: Pt, max = 150): number | null {
  let best = -1, bd = Infinity;
  for (let i = 0; i < cells.lon.length; i++) {
    if (Math.abs(cells.lat[i] - p[1]) > 0.003) continue;
    const d = dist(p, [cells.lon[i], cells.lat[i]]);
    if (d < bd) { bd = d; best = i; }
  }
  return best >= 0 && bd <= max ? best : null;
}

/** The straight distance to the centre and the walk it takes at least (a street walk is longer). */
export function toCentre(p: Pt, centre: Pt): { km: number; minAtLeast: number } {
  const m = dist(p, centre);
  return { km: Math.round(m / 100) / 10, minAtLeast: Math.ceil(m / PACE_M_PER_MIN) };
}

/** The emergency number of the place's country; null for a country not listed (never a guess). */
export function emergencyNumber(country: string | undefined): string | null {
  const n: Record<string, string> = { RO: '112', US: '911', GB: '999 / 112', MD: '112', HU: '112', DE: '112', FR: '112', IT: '112', ES: '112', AT: '112', NL: '112' };
  return country ? n[country.toUpperCase()] ?? null : null;
}
