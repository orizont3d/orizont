// The painted sheet on the board's top (three/taste-relief-layer.ts), drawn once on a 2D canvas: the paper, the water
// as a quiet patch, the districts outlined in the ink with their names. In the `districts` mode it IS the map: each
// district a flat patch in the class of its rate (the manifest's series, never a typed number), a thick ink outline,
// the rate written on the districts large enough to hold it; a district the series does not show (under the pipeline's
// residents floor) is hatched in the ink on the paper, not a class.
import { rateClass } from '../core/taste-relief';
import { TASTE_DISTRICT_LABEL, TASTE_WATER } from '../core/taste-palette';
import type { Lang } from '../core/types';

type Ring = number[][];
export interface SheetDistrict { name: string; polygons: Ring[] }
export interface SheetInput {
  /** West, south, east, north of the block (degrees). */
  bbox: [number, number, number, number];
  paper: string; ink: string;
  districts: SheetDistrict[]; lakes: Ring[]; rivers: Ring[];
  /** `districts` mode: the rate by district name, the thresholds and the ramp; absent: the quiet base. */
  rates?: { values: Map<string, number>; breaks: number[]; ramp: string[] };
  lang: Lang;
}

/** The outer rings of a GeoJSON geometry's polygons, or its lines. */
export function ringsOf(geom: { type?: string; coordinates?: unknown } | null | undefined): Ring[] {
  const c = geom?.coordinates;
  if (geom?.type === 'Polygon') return [(c as Ring[])[0]].filter(Boolean);
  if (geom?.type === 'MultiPolygon') return (c as Ring[][]).map((p) => p[0]).filter(Boolean);
  if (geom?.type === 'LineString') return [c as Ring];
  if (geom?.type === 'MultiLineString') return c as Ring[];
  return [];
}

/** A ring's area (px2, unsigned) and centroid on the canvas. */
export function ringCentroid(pts: number[][]): { x: number; y: number; area: number } {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const f = pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1]; a += f; cx += (pts[j][0] + pts[i][0]) * f; cy += (pts[j][1] + pts[i][1]) * f; }
  if (Math.abs(a) < 1e-9) return { x: pts[0]?.[0] ?? 0, y: pts[0]?.[1] ?? 0, area: 0 };
  return { x: cx / (3 * a), y: cy / (3 * a), area: Math.abs(a / 2) };
}

/** The rate as written on the map, by language (the Romanian decimal comma). */
export const rateText = (v: number, lang: Lang) => new Intl.NumberFormat(lang === 'ro' ? 'ro-RO' : 'en-US', { minimumFractionDigits: 1, maximumFractionDigits: 2 }).format(v);

export function paintSheet(input: SheetInput, px = 2048): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const [w, s, e, n] = input.bbox, kx = Math.cos((((s + n) / 2) * Math.PI) / 180);
  const W = px, H = Math.max(64, Math.round((px * (n - s)) / Math.max(1e-9, (e - w) * kx)));
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  if (!g) return null;
  const at = (p: number[]) => [((p[0] - w) / (e - w)) * W, (1 - (p[1] - s) / (n - s)) * H];
  const trace = (ring: Ring, close: boolean) => { g.beginPath(); ring.forEach((p, i) => { const [x, y] = at(p); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); if (close) g.closePath(); };
  const u = W / 2048;
  g.fillStyle = input.paper; g.fillRect(0, 0, W, H);
  g.lineJoin = 'round'; g.lineCap = 'round';
  const water = () => {
    g.fillStyle = TASTE_WATER; for (const r of input.lakes) { trace(r, true); g.fill(); }
    g.strokeStyle = TASTE_WATER; g.lineWidth = 7 * u; for (const r of input.rivers) { trace(r, false); g.stroke(); }
  };
  const rates = input.rates;
  if (!rates) {
    water();
    g.strokeStyle = input.ink; g.globalAlpha = 0.45; g.lineWidth = 1.6 * u;
    for (const d of input.districts) for (const r of d.polygons) { trace(r, true); g.stroke(); }
    g.globalAlpha = 1;
  } else {
    // the hatch of a district the series does not show: ink lines at 45 degrees on the paper
    const hatch = document.createElement('canvas'); hatch.width = hatch.height = Math.max(8, Math.round(14 * u));
    const hg = hatch.getContext('2d')!;
    hg.fillStyle = input.paper; hg.fillRect(0, 0, hatch.width, hatch.height);
    hg.strokeStyle = input.ink; hg.globalAlpha = 0.55; hg.lineWidth = Math.max(1, 1.4 * u);
    for (const k of [-hatch.width, 0, hatch.width]) { hg.beginPath(); hg.moveTo(k, hatch.height); hg.lineTo(k + hatch.width, 0); hg.stroke(); }
    const pattern = g.createPattern(hatch, 'repeat');
    for (const d of input.districts) {
      const v = rates.values.get(d.name);
      g.fillStyle = v === undefined ? (pattern ?? input.paper) : rates.ramp[Math.min(rates.ramp.length - 1, rateClass(v, rates.breaks))];
      for (const r of d.polygons) { trace(r, true); g.fill(); }
    }
    water();
    g.strokeStyle = input.ink; g.lineWidth = 5 * u;
    for (const d of input.districts) for (const r of d.polygons) { trace(r, true); g.stroke(); }
  }
  // the names (spaced small caps) and, on the painted districts large enough, the rate under the name
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const d of input.districts) {
    const big = d.polygons.map((r) => ({ r, c: ringCentroid(r.map(at)) })).sort((a, b) => b.c.area - a.c.area)[0];
    if (!big || big.c.x < 0 || big.c.x > W || big.c.y < 0 || big.c.y > H) continue;
    const xs = big.r.map((p) => at(p)[0]), room = Math.max(...xs) - Math.min(...xs);
    const v = rates?.values.get(d.name), cls = v === undefined || !rates ? -1 : rateClass(v, rates.breaks);
    const name = d.name.toUpperCase(), fs = (rates ? 26 : 22) * u;
    g.font = `600 ${fs}px "Cormorant SC", "Cormorant Garamond", Georgia, serif`;
    try { (g as unknown as { letterSpacing: string }).letterSpacing = `${(2.2 * u).toFixed(1)}px`; } catch { /* an older canvas: unspaced */ }
    if (g.measureText(name).width > room * 0.9) continue;
    // on the two dark classes the text is the paper, on the pale ones and the hatch the ink
    const onDark = cls >= 2;
    g.fillStyle = rates ? (onDark ? input.paper : input.ink) : TASTE_DISTRICT_LABEL;
    g.fillText(name, big.c.x, big.c.y - (v !== undefined && rates ? fs * 0.55 : 0));
    if (v !== undefined && rates) {
      try { (g as unknown as { letterSpacing: string }).letterSpacing = '0px'; } catch { /* as above */ }
      g.font = `600 ${34 * u}px Inter, system-ui, sans-serif`;
      g.fillText(rateText(v, input.lang), big.c.x, big.c.y + fs * 0.75);
    }
  }
  return canvas;
}
