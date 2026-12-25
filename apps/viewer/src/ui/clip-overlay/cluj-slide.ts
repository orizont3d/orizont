// The city's limit sliding down a Mercator map. A small world map in Mercator on the sphere (the web map's own
// projection, graticule every 15 deg, Natural Earth 1:110m land) inside a paper card; the ANCPI limit of the city
// (data/<place>/uat-outline-ancpi.geojson, pipeline/sources/uat_outline_ancpi.py) leaves its true latitude and moves
// down to the Equator. The outline keeps its size ON THE GROUND (it is held in a sinusoidal projection about its
// centre, which is equal-area, and rebuilt at each new centre latitude) and is projected with the Mercator formula
// every frame, so what shrinks is only what Mercator adds: its drawn area falls by 1 / cos^2 of the starting latitude
// (2.13 at Cluj-Napoca, `urban-expansion.mercator_factor_cluj`), checked in ./cluj-slide.test.ts against the
// manifest's areas. The outline is too small for a world map, so it is drawn enlarged by `fx.magnify` about its own
// centre (the ratio of areas unchanged) and the card says so with that same number. A faint dashed copy stays where it
// started. The figures are manifest keys in the story's texts; a missing key draws nothing. Pure of time.
import type { Format } from '../../core/series-cards';
import { safeInsets } from '../../core/series-cards';
import { dataUrl } from '@orizont3d/data/data';
import { fmtNum, type Manifest } from '@orizont3d/data/manifest';
import type { Lang } from '../../core/types';
import land from '../../core/world-land-110m.json';
import { figureAlpha, numberOf, type FigureColors } from './projection-figures';
import { filled } from './convergence-field';
import type { Ctx } from './step-at-time';

type T = Record<Lang, string>;
type LL = [number, number];

export interface ClujSlideFx {
  /** False keeps the slide off the clip's frame (the clip and its cuts show the two outlines of fx.areaSquares). */
  inClip?: boolean;
  enabled?: boolean;
  /** The pipeline's outline (data/<place>/uat-outline-ancpi.geojson). */
  src: string;
  /** Seconds into the step: the card fades in from `at`, out to `to`; the outline moves from `moveAt` to `moveTo`. */
  at?: number; to?: number; moveAt?: number; moveTo?: number;
  /** How much the outline is enlarged on the world map (a drawing choice, written on the card as `{magnify}`). */
  magnify?: number;
  /** The map's window, degrees (Mercator on the sphere). */
  view?: { west: number; east: number; south: number; north: number };
  /** Manifest keys the figure needs (`layer.key`): the area on the map at the true latitude and the area on the ground. */
  mercatorKey?: string; groundKey?: string;
  /** The card's texts; figures as `{layer.key}`, the enlargement as `{magnify}`. */
  title: T; enlarged: T; startLabel: T; endLabel: T;
  /** The small line under the title, what the card shows. */
  dek?: T;
  /** Optional: the factor beside the starting outline (e.g. "×{urban-expansion.mercator_factor_cluj} in area"); the Equator's name. */
  factorLabel?: T; equatorLabel?: T;
}

const PAPER = '#fbf6ea', INK = '#2b2420', INK2 = '#4a3f35', SIENNA = '#a0522d', LAND = '#e8dfcb';
const DEG = Math.PI / 180, R = 6371008.8;
const VIEW = { west: -10, east: 58, south: -8, north: 60 };
const DEFAULT_KEYS = { mercator: 'urban-expansion.cluj_mercator_km2', ground: 'urban-expansion.cluj_area_km2' };
const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** The outline as rings of local metres in the sinusoidal projection about its bbox centre (equal-area on the sphere). */
export interface Outline { centre: LL; rings: [number, number][][] }
export function outlineOf(fc: { features?: { geometry?: { type: string; coordinates: unknown } }[] } | null): Outline | null {
  const rings: LL[][] = [];
  for (const f of fc?.features ?? []) {
    if (f.geometry?.type === 'Polygon') rings.push(...(f.geometry.coordinates as LL[][]));
    else if (f.geometry?.type === 'MultiPolygon') for (const p of f.geometry.coordinates as LL[][][]) rings.push(...p);
  }
  if (!rings.length) return null;
  const all = rings.flat(), lngs = all.map((p) => p[0]), lats = all.map((p) => p[1]);
  const centre: LL = [(Math.min(...lngs) + Math.max(...lngs)) / 2, (Math.min(...lats) + Math.max(...lats)) / 2];
  return { centre, rings: rings.map((r) => r.map(([lng, lat]) => [R * Math.cos(lat * DEG) * (lng - centre[0]) * DEG, R * (lat - centre[1]) * DEG] as [number, number])) };
}

/** The outline rebuilt with its centre at latitude `lat` (the same longitude), the same shape and area on the ground. */
export function slideTo(o: Outline, lat: number): LL[][] {
  return o.rings.map((r) => r.map(([x, y]) => { const phi = lat + (y / R) / DEG; return [o.centre[0] + (x / (R * Math.cos(phi * DEG))) / DEG, phi] as LL; }));
}

/** Mercator on the unit sphere: x = lambda, y = ln tan(pi / 4 + phi / 2), radians. */
export const mercator = ([lng, lat]: LL): [number, number] => [lng * DEG, Math.log(Math.tan(Math.PI / 4 + (lat * DEG) / 2))];

/** The area a set of rings covers on the Mercator plane (unit sphere), shoelace, holes subtracted by their winding. */
export function mercatorArea(rings: LL[][]): number {
  let a = 0;
  for (const r of rings) { const m = r.map(mercator); let s = 0; for (let i = 0; i < m.length; i++) { const p = m[i], q = m[(i + 1) % m.length]; s += p[0] * q[1] - q[0] * p[1]; } a += s / 2; }
  return Math.abs(a);
}

const cache = new Map<string, Outline | null>();
export async function preloadClujSlide(src: string | undefined): Promise<void> {
  if (!src || cache.has(src)) return;
  try { const r = await fetch(dataUrl(src)); cache.set(src, r.ok ? outlineOf(await r.json()) : null); } catch { cache.set(src, null); }
}
export const clujOutline = (src: string | undefined): Outline | null => (src ? cache.get(src) ?? null : null);

/** The centre latitude at `u` s into the step: the true one until `moveAt`, the Equator from `moveTo`, eased between. */
export const slideLat = (lat0: number, u: number, moveAt: number, moveTo: number) => lat0 * (1 - smooth((u - moveAt) / Math.max(0.1, moveTo - moveAt)));

/** The card on 4:5 and 9:16: at most these shares of the frame's width and height. */
export const SMALL_CARD = { w: 0.4, h: 0.35 } as const;
export function drawClujSlide(g: Ctx, w: number, h: number, format: Format, fx: ClujSlideFx, u: number, duration: number, outline: Outline | null, manifest: Manifest | null, lang: Lang, colors: FigureColors, top?: number, still = false) {
  if (fx.enabled === false || !outline) return null;
  const at = fx.at ?? 0.3, alpha = figureAlpha(u, duration, at, fx.to);
  const mag = fx.magnify ?? 30;
  const a = numberOf(manifest, fx.mercatorKey ?? DEFAULT_KEYS.mercator), b = numberOf(manifest, fx.groundKey ?? DEFAULT_KEYS.ground);
  const magText = fmtNum(mag, lang);
  const title = filled(fx.title[lang], manifest, lang), enl = filled(fx.enlarged[lang].replace('{magnify}', magText), manifest, lang);
  const l0 = filled(fx.startLabel[lang], manifest, lang), l1 = filled(fx.endLabel[lang], manifest, lang);
  const fl = fx.factorLabel ? filled(fx.factorLabel[lang], manifest, lang) : '';
  if (alpha <= 0.002 || a === null || b === null || !(b > 0) || title === null || enl === null || l0 === null || l1 === null || fl === null) return null;
  const v = fx.view ?? VIEW, unit = Math.min(w, h) / 1080, tall = format !== '16x9', s = safeInsets(format);
  const moveAt = fx.moveAt ?? at + 0.8, moveTo = fx.moveTo ?? moveAt + 2.2;
  // under reduced motion (`still`) the outline does not travel: it shows at the start, then at the Equator, as a cut
  const p = still ? (u < (moveAt + moveTo) / 2 ? 0 : 1) : smooth((u - moveAt) / Math.max(0.1, moveTo - moveAt));
  const lat = still ? outline.centre[1] * (1 - p) : slideLat(outline.centre[1], u, moveAt, moveTo);
  const hs = (tall ? 22 : 22) * unit, ds = (tall ? 15 : 15) * unit, ls = (tall ? 16 : 15) * unit, pad = 16 * unit;
  const [mx0, my1] = mercator([v.west, v.north]), [mx1, my0] = mercator([v.east, v.south]), aspect = (my1 - my0) / (mx1 - mx0);
  const y0 = Math.max(h * s.top, top ?? 0), room = h * (1 - s.bottom) - y0;
  const cw0 = (tall ? SMALL_CARD.w : 0.3) * w;
  const rowsOf = (t: string, font: string) => { if (!tall) return [t]; g.font = font; const out: string[] = []; let line = ''; for (const word of t.split(/\s+/)) { const next = line ? `${line} ${word}` : word; if (g.measureText(next).width <= cw0 - 2 * pad || !line) line = next; else { out.push(line); line = word; } } if (line) out.push(line); return out; };
  const dekText = fx.dek ? filled(fx.dek[lang], manifest, lang) : null;
  const wrapAll = (t: string, font: string) => { g.font = font; const out: string[] = []; let line = ''; for (const word of t.split(/\s+/)) { const next = line ? `${line} ${word}` : word; if (g.measureText(next).width <= cw0 - 2 * pad || !line) line = next; else { out.push(line); line = word; } } if (line) out.push(line); return out; };
  const dekRows = dekText ? wrapAll(dekText, `400 ${ds}px ${colors.ui}`) : [];
  const titleRows = rowsOf(title, `600 ${hs}px ${colors.ui}`), enlRows = rowsOf(enl, `italic 400 ${ds}px ${colors.ui}`);
  const headH = pad + titleRows.length * hs * 1.25 + (dekRows.length + enlRows.length) * ds * 1.35 + 10 * unit, footH = 8 * unit + 2 * ls * 1.4 + pad;
  const mapW = Math.min(cw0 - 2 * pad, ((tall ? Math.min(room, SMALL_CARD.h * h) : room) - headH - footH) / aspect), mapH = mapW * aspect;
  if (!(mapW > 40 * unit)) return null;
  const cw = tall ? cw0 : dekRows.length ? Math.max(mapW + 2 * pad, cw0) : mapW + 2 * pad, ch = headH + mapH + footH, cx = w * (1 - s.right) - cw, cy = y0;
  const mx = cx + (cw - mapW) / 2, my = cy + headH, k = mapW / (mx1 - mx0);
  const toPx = ([x, y]: [number, number]): [number, number] => [mx + (x - mx0) * k, my + (my1 - y) * k];
  g.save(); g.globalAlpha = alpha;
  g.fillStyle = PAPER; g.globalAlpha = alpha * 0.96; g.fillRect(cx, cy, cw, ch); g.globalAlpha = alpha;
  g.strokeStyle = INK2; g.lineWidth = Math.max(1, unit); g.strokeRect(cx + 0.5, cy + 0.5, cw - 1, ch - 1);
  g.textAlign = 'left'; g.textBaseline = 'top';
  g.fillStyle = INK; g.font = `600 ${hs}px ${colors.ui}`; titleRows.forEach((t, i) => g.fillText(t, cx + pad, cy + pad + i * hs * 1.25));
  g.fillStyle = INK2; g.font = `400 ${ds}px ${colors.ui}`; dekRows.forEach((t, i) => g.fillText(t, cx + pad, cy + pad + titleRows.length * hs * 1.25 + i * ds * 1.35));
  g.fillStyle = INK2; g.font = `italic 400 ${ds}px ${colors.ui}`; enlRows.forEach((t, i) => g.fillText(t, cx + pad, cy + pad + titleRows.length * hs * 1.25 + (dekRows.length + i) * ds * 1.35));
  // the map: land, graticule every 15 deg (the Equator a little stronger), clipped to its frame
  g.save(); g.beginPath(); g.rect(mx, my, mapW, mapH); g.clip();
  g.fillStyle = LAND; g.beginPath();
  for (const poly of (land as { polygons: number[][][] }).polygons) for (const ring of poly) {
    for (let i = 0; i < ring.length; i += 2) { const q = toPx(mercator([ring[i], Math.max(-85, Math.min(85, ring[i + 1]))])); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }
    g.closePath();
  }
  g.fill('evenodd');
  g.strokeStyle = INK; g.globalAlpha = alpha * 0.35; g.lineWidth = Math.max(1, 0.8 * unit); g.beginPath();
  for (let lo = Math.ceil(v.west / 15) * 15; lo <= v.east; lo += 15) { const q0 = toPx(mercator([lo, v.south])), q1 = toPx(mercator([lo, v.north])); g.moveTo(q0[0], q0[1]); g.lineTo(q1[0], q1[1]); }
  for (let la = Math.ceil(v.south / 15) * 15; la <= v.north; la += 15) { if (la === 0) continue; const q0 = toPx(mercator([v.west, la])), q1 = toPx(mercator([v.east, la])); g.moveTo(q0[0], q0[1]); g.lineTo(q1[0], q1[1]); }
  g.stroke();
  if (v.south < 0 && v.north > 0) {
    const q0 = toPx(mercator([v.west, 0])), q1 = toPx(mercator([v.east, 0]));
    g.globalAlpha = alpha * 0.8; g.lineWidth = Math.max(1, 1.3 * unit); g.beginPath(); g.moveTo(q0[0], q0[1]); g.lineTo(q1[0], q1[1]); g.stroke();
    const eq = fx.equatorLabel?.[lang];
    if (eq) { g.globalAlpha = alpha; g.fillStyle = INK2; g.font = `italic 400 ${Math.max(14 * unit, ls * 0.9)}px ${colors.ui}`; g.textBaseline = 'bottom'; g.fillText(eq, mx + 6 * unit, q0[1] - 3 * unit); g.textBaseline = 'top'; }
  }
  g.globalAlpha = alpha;
  // an outline drawn on the map: projected with Mercator, then enlarged about its own centre's projection
  const shape = (latNow: number) => {
    const c = toPx(mercator([outline.centre[0], latNow]));
    g.beginPath();
    for (const r of slideTo(outline, latNow)) r.forEach((pt, i) => { const q = toPx(mercator(pt)), x = c[0] + (q[0] - c[0]) * mag, y = c[1] + (q[1] - c[1]) * mag; if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    return c;
  };
  // the start, faint and dashed, stays; its factor beside it
  const c0 = shape(outline.centre[1]);
  g.setLineDash([4 * unit, 3 * unit]); g.strokeStyle = INK2; g.lineWidth = Math.max(1, 1.1 * unit); g.stroke(); g.setLineDash([]);
  if (fl) { g.fillStyle = INK; g.font = `600 ${ls}px ${colors.ui}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.globalAlpha = alpha * (1 - 0.4 * p); g.fillText(fl, Math.min(c0[0] + 34 * unit, mx + mapW - g.measureText(fl).width - 4 * unit), c0[1]); g.globalAlpha = alpha; }
  // the moving outline
  shape(lat);
  g.fillStyle = SIENNA; g.globalAlpha = alpha * 0.55; g.fill('evenodd'); g.globalAlpha = alpha;
  g.strokeStyle = SIENNA; g.lineWidth = Math.max(1, 1.4 * unit); g.stroke();
  g.restore();
  g.strokeStyle = INK2; g.lineWidth = Math.max(1, unit); g.strokeRect(mx + 0.5, my + 0.5, mapW - 1, mapH - 1);
  // the key under the map: the start (dashed) and, on arrival, the Equator (filled)
  g.textAlign = 'left'; g.textBaseline = 'top'; g.font = `600 ${ls}px ${colors.ui}`;
  let y = my + mapH + 8 * unit;
  g.setLineDash([4 * unit, 3 * unit]); g.strokeStyle = INK2; g.lineWidth = Math.max(1, 1.1 * unit); g.strokeRect(cx + pad, y + 2 * unit, 18 * unit, ls * 0.8); g.setLineDash([]);
  g.fillStyle = INK; g.fillText(l0, cx + pad + 26 * unit, y, cw - 2 * pad - 26 * unit); y += ls * 1.4;
  g.globalAlpha = alpha * smooth((p - 0.85) / 0.15);
  g.fillStyle = SIENNA; g.globalAlpha *= 0.55; g.fillRect(cx + pad, y + 2 * unit, 18 * unit, ls * 0.8); g.globalAlpha /= 0.55;
  g.fillStyle = INK; g.fillText(l1, cx + pad + 26 * unit, y, cw - 2 * pad - 26 * unit);
  g.restore();
  return { x: cx, y: cy, w: cw, h: ch };
}
