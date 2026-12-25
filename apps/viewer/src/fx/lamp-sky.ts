// Positions are OSM's (A); the chart is a drawing ('illustrative'). Pure: the forest as GeoJSON.
import type { Feature, FeatureCollection, LineString, Point } from 'geojson';

export interface LampSkyLook { enabled: boolean; /** Longest link (m). */ link: number; star: string; line: string; /** Line opacity. */ opacity: number }
export const LAMP_SKY: LampSkyLook = { enabled: false, link: 60, star: '#f4f1d8', line: '#9fc3ff', opacity: 0.55 };

const M_PER_DEG = 111320;
/** The minimum spanning forest (Kruskal on the pairs within `link` m, a grid for the neighbours): edges as index pairs. */
export function spanningForest(pts: [number, number][], link: number): [number, number][] {
  if (!pts.length) return [];
  const k = Math.cos((pts[0][1] * Math.PI) / 180);
  const xy = pts.map(([lng, lat]) => [lng * M_PER_DEG * k, lat * M_PER_DEG] as [number, number]);
  const cell = (x: number) => Math.floor(x / link);
  const grid = new Map<string, number[]>();
  xy.forEach(([x, y], i) => { const key = `${cell(x)},${cell(y)}`; (grid.get(key) ?? grid.set(key, []).get(key)!).push(i); });
  const pairs: [number, number, number][] = [];
  xy.forEach(([x, y], i) => {
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const j of grid.get(`${cell(x) + dx},${cell(y) + dy}`) ?? []) {
      if (j <= i) continue;
      const d = Math.hypot(xy[j][0] - x, xy[j][1] - y);
      if (d <= link) pairs.push([d, i, j]);
    }
  });
  pairs.sort((a, b) => a[0] - b[0]);
  const parent = pts.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const out: [number, number][] = [];
  for (const [, i, j] of pairs) { const a = find(i), b = find(j); if (a !== b) { parent[a] = b; out.push([i, j]); } }
  return out;
}

export function lampSky(pts: [number, number][], link: number): FeatureCollection<Point | LineString> {
  const stars: Feature<Point>[] = pts.map((p) => ({ type: 'Feature', properties: { kind: 'star' }, geometry: { type: 'Point', coordinates: p } }));
  const lines: Feature<LineString>[] = spanningForest(pts, link).map(([i, j]) => ({ type: 'Feature', properties: { kind: 'line' }, geometry: { type: 'LineString', coordinates: [pts[i], pts[j]] } }));
  return { type: 'FeatureCollection', features: [...lines, ...stars] };
}
