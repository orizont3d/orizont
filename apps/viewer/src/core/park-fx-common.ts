// Every effect reads the park's stage from core/park-grow.ts (already on the clip's clock on steps 0-5) and its motion
// from the animation clock (the export's frame time), so a frame is a pure function of t; nothing here reads the wall
// clock. Pure: no DOM, no map.
import type { parkGrowAt } from './park-grow';

export const frac = (x: number) => x - Math.floor(x);
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** Smoothstep on 0..1. */
export const smooth = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
/** A seed's own number in 0..1 (k picks which): the same everywhere, for the same seed. */
export const rnd = (seed: number, k: number) => frac(Math.sin(seed * 127.1 + k * 311.7) * 43758.5453);

/** The park's stage now: the hero's asphalt (1 today), its green, the city's car parks, the square (0..1 each). */
export interface Stage { asphalt: number; hero: number; city: number; square: number }
export const NO_STAGE: Stage = { asphalt: 0, hero: 0, city: 0, square: 0 };
export function stageOf(r: ReturnType<typeof parkGrowAt> | null | undefined): Stage {
  return r ? { asphalt: r.asphalt, hero: r.hero, city: r.city, square: r.square } : NO_STAGE;
}

/** An effect's look: the theme's fx[key] (a step's fx merges into it) over the effect's defaults, one level deep. */
export function lookOf<T extends object>(theme: { fx?: unknown } | undefined, key: string, base: T): T {
  const over = (theme?.fx as Record<string, unknown> | undefined)?.[key];
  return over && typeof over === 'object' && !Array.isArray(over) ? { ...base, ...(over as Partial<T>) } : { ...base };
}

/** Metres between two lng/lat points (equirectangular: exact enough within a city). */
export function metresBetween(a: [number, number], b: [number, number]): number {
  const k = Math.cos(((a[1] + b[1]) / 2) * Math.PI / 180);
  return Math.hypot((b[0] - a[0]) * 111320 * k, (b[1] - a[1]) * 110574);
}

/** The signed area (shoelace) and centroid of a ring, in its own units. */
export function ringCentroid(ring: number[][]): { area: number; c: [number, number] } {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const f = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    a += f; cx += (ring[j][0] + ring[i][0]) * f; cy += (ring[j][1] + ring[i][1]) * f;
  }
  if (Math.abs(a) < 1e-18) { const n = ring.length || 1; return { area: 0, c: [ring.reduce((s, p) => s + p[0], 0) / n, ring.reduce((s, p) => s + p[1], 0) / n] }; }
  return { area: a / 2, c: [cx / (3 * a), cy / (3 * a)] };
}

/** Even-odd point in a polygon (outer ring and holes). */
export function inPolygon(x: number, y: number, poly: number[][][]): boolean {
  let inside = false;
  for (const ring of poly) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** `n` points inside the polygons (local metres), the same for the same seed: a stratified jitter over the polygons'
 *  box, the ones outside dropped, then the first n; fewer when the polygons are small. */
export function pointsIn(polys: number[][][][], n: number, seed = 1): [number, number][] {
  if (!polys.length || n <= 0) return [];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of polys) for (const [x, y] of p[0]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const out: [number, number][] = [];
  const tries = n * 6;
  for (let i = 0; i < tries && out.length < n; i++) {
    const x = x0 + rnd(seed + i, 1) * (x1 - x0), y = y0 + rnd(seed + i, 2) * (y1 - y0);
    if (polys.some((p) => inPolygon(x, y, p))) out.push([x, y]);
  }
  return out;
}

/** A surface car park as the effects use it: its OSM id, its hectares (the pipeline's), its centre. */
export interface CarPark { id: string; ha: number; lng: number; lat: number }

/** The car parks from vector-tile features (one per tile piece): one per id, centred on its largest piece. */
export function carParksOf(features: { properties: Record<string, unknown>; geometry: { type: string; coordinates: unknown } }[]): CarPark[] {
  const best = new Map<string, { area: number; park: CarPark }>();
  for (const f of features) {
    const id = String(f.properties.id ?? ''), ha = Number(f.properties.ha) || 0;
    if (!id || f.properties.kind !== undefined && f.properties.kind !== 'parking') continue;
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates as number[][][]] : f.geometry.type === 'MultiPolygon' ? (f.geometry.coordinates as number[][][][]) : [];
    for (const p of polys) {
      const { area, c } = ringCentroid(p[0]);
      const had = best.get(id);
      if (!had || Math.abs(area) > had.area) best.set(id, { area: Math.abs(area), park: { id, ha, lng: c[0], lat: c[1] } });
    }
  }
  return [...best.values()].map((b) => b.park).sort((a, b) => a.id.localeCompare(b.id));
}

/** The note every illustrative effect carries (null over wrong: the reader is told what is drawn and what is data). */
export const ILLUSTRATIVE = { en: 'illustrative', ro: 'ilustrativ' } as const;

/** '#rrggbb' (or '#rgb') to linear-free 0..1 channels, as the layers' colours take them; grey when unreadable. */
export function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const f = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(f, 16);
  return f.length === 6 && Number.isFinite(n) ? [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] : [0.5, 0.5, 0.5];
}
