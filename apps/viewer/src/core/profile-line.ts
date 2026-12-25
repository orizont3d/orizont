// The profile along a drawn line: evenly spaced samples between two points and the numbers a section is read by. The
// heights themselves come from the map's terrain (ui/ProfileTool.tsx).
import { metres } from './ride';

type LngLat = [number, number];

/** n + 1 points evenly spaced from a to b (straight in lng / lat: fine over a few kilometres). */
export function sampleLine(a: LngLat, b: LngLat, n = 150): LngLat[] {
  return Array.from({ length: n + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n] as LngLat);
}

/** Length (m), lowest and highest point, total climb and descent along a profile; null heights are skipped. */
export function profileStats(points: LngLat[], heights: (number | null)[]) {
  const length = points.length > 1 ? metres({ lng: points[0][0], lat: points[0][1] }, { lng: points[points.length - 1][0], lat: points[points.length - 1][1] }) : 0;
  const known = heights.filter((h): h is number => h !== null);
  let climb = 0, descent = 0;
  for (let i = 1; i < known.length; i++) { const d = known[i] - known[i - 1]; if (d > 0) climb += d; else descent -= d; }
  return { length, min: known.length ? Math.min(...known) : null, max: known.length ? Math.max(...known) : null, climb, descent, known: known.length };
}

type Ring = number[][];
type Poly = Ring[];

/** Ray casting: is the point inside the polygon (outer ring minus holes)? */
export function inPolygon(p: LngLat, poly: Poly): boolean {
  const inRing = (ring: Ring) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
  return poly.length > 0 && inRing(poly[0]) && !poly.slice(1).some(inRing);
}

export interface Unit { polys: Poly[]; props: Record<string, unknown> }

/** The unit under each sample of a line (or null), for a geological section. */
export function unitsAlong(points: LngLat[], units: Unit[]): (Record<string, unknown> | null)[] {
  return points.map((p) => units.find((u) => u.polys.some((poly) => inPolygon(p, poly)))?.props ?? null);
}

/** The section as rows a table and a CSV can carry: one row every `everyM` metres along the line (and the end),
 *  the distance in km, the height in m (null where the terrain did not answer) and the unit at the surface if known. */
export function profileRows(points: LngLat[], heights: (number | null)[], units: (Record<string, unknown> | null)[] | null, everyM = 100): { km: number; m: number | null; unit: string | null }[] {
  const R = 6371008.8, rad = Math.PI / 180;
  const cum = [0];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const dLat = (b[1] - a[1]) * rad, dLng = (b[0] - a[0]) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLng / 2) ** 2;
    cum.push(cum[i - 1] + 2 * R * Math.asin(Math.sqrt(h)));
  }
  const out: { km: number; m: number | null; unit: string | null }[] = [];
  let next = 0;
  for (let i = 0; i < points.length; i++) {
    if (cum[i] + 1e-6 < next && i !== points.length - 1) continue;
    const u = units?.[i]?.unit;
    out.push({ km: Math.round(cum[i]) / 1000, m: heights[i] === null ? null : Math.round(heights[i] as number), unit: typeof u === 'string' ? u : null });
    next = cum[i] + everyM;
  }
  return out;
}

/** The rows as CSV (a header, a dot for decimals, empty for unknown). */
export const profileCsv = (rows: { km: number; m: number | null; unit: string | null }[]) =>
  ['km,height_m,unit', ...rows.map((r) => `${r.km.toFixed(3)},${r.m ?? ''},${r.unit ? `"${r.unit.replace(/"/g, '""')}"` : ''}`)].join('\n') + '\n';

