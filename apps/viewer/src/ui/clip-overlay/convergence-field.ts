// The Stereo 70 grid's north across Romania. At each point of the pipeline's 0.5 deg grid
// (pipeline/sources/stereo70_convergence.py, PROJ's meridian convergence) a small "grid north" arrow, turned from the
// local true north by the convergence times an exaggeration N that comes from the manifest
// (`stereo70-convergence.exaggerate`), never typed. On the grid's central meridian (25 E) the arrows stand on the
// meridian; west of it they lean west, east of it east. The place's own arrow (fx.highlight) is drawn in sienna and a
// little larger, its angle from `stereo70-convergence.cluj_deg`. A key card (top right, the figure cards' style,
// ./projection-figures.ts) names the field, the exaggeration and the place's angle; every text is the story's (EN /
// RO) with its figures as manifest keys. A missing key draws nothing (null over wrong). ONE card on the Stereo 70 step
// (`inset`): the title, a small line saying what the card shows, the country's small map with the field, and beside it
// the place's own pair enlarged, the north diagram merged in: the grid north's arrow and true north's line, the angle
// between them, what is exaggerated. The card is drawn in the VIEW's orientation: the step's camera is turned to the
// grid (bearing 360 + convergence), so the whole inset (the outline, the meridian, true north) is turned by the map's
// REAL turn, the camera's bearing (viewTurn, 1.02 degrees at Cluj-Napoca: true north leans that much east on screen,
// the country is not skewed). ONLY the arrows are exaggerated: each one's angle to true north is N times the real one,
// measured from true north as it stands on the card. So the place's arrow leans west of the vertical by (N - 1) times
// its convergence (7.14 degrees), and the arrows on the central meridian lie along it. With a camera north-up the
// inset is too. Fades in and out like figureAlpha. Pure of time: the same second, the same frame.
import type { Format } from '../../core/series-cards';
import { safeInsets } from '../../core/series-cards';
import { dataUrl } from '@orizont3d/data/data';
import { fillNumbers, type Manifest } from '@orizont3d/data/manifest';
import type { Lang } from '../../core/types';
import { figureAlpha, numberOf, TALL_FIGURE_W, type FigureColors } from './projection-figures';
import type { Ctx } from './step-at-time';

type T = Record<Lang, string>;
type LL = [number, number];
/** A projector from lng / lat to shares of the frame (0..1), as ClipFrame.project; null when the point is not drawn. */
export type Project = (p: LL) => [number, number] | null;

export interface ConvergenceFieldFx {
  /** On 4:5 and 9:16 the inset as a small card (0.4 of the width), at the right. */
  small?: boolean;
  enabled?: boolean;
  /** The pipeline's file (data/<place>/stereo70-convergence.geojson). */
  src: string;
  /** Seconds into the step: fade in from `at`, out to `to`. */
  at?: number; to?: number;
  /** The place whose arrow is lit (lng, lat), its angle from `highlightKey`. */
  highlight?: LL;
  /** Manifest keys (`layer.key`): the exaggeration N, the lit place's convergence (signed, + = east), the meridian. */
  exaggerateKey?: string; highlightKey?: string; meridianKey?: string;
  /** Draw on a small Mercator map of the country of its own (a paper card) instead of on the map's camera. */
  inset?: boolean;
  /** The key card's lines, figures as `{layer.key}`. */
  title: T; exaggerated: T; highlightLabel: T;
  /** The small line under the title (what the card shows, how to read it); the two norths' names in the key. */
  dek?: T; gridLabel?: T; trueLabel?: T;
  /** Optional: the central meridian's own line and its name (e.g. "{stereo70-convergence.meridian_deg}° E"). */
  meridianLabel?: T;
}
export interface ConvergenceData { points: { at: LL; conv: number }[]; outline: LL[][] }

const PAPER = '#fbf6ea', INK = '#2b2420', INK2 = '#4a3f35', SIENNA = '#a0522d';
const DEG = Math.PI / 180;
const DEFAULT_KEYS = { exaggerate: 'stereo70-convergence.exaggerate', highlight: 'stereo70-convergence.cluj_deg', meridian: 'stereo70-convergence.meridian_deg' };

/** The pipeline's GeoJSON as points (lng / lat, conv_deg) and the country's outline rings. */
export function parseConvergence(fc: { features?: { properties?: Record<string, unknown>; geometry?: { type: string; coordinates: unknown } }[] } | null): ConvergenceData | null {
  if (!fc?.features) return null;
  const points: ConvergenceData['points'] = [], outline: LL[][] = [];
  for (const f of fc.features) {
    const c = f.properties?.conv_deg;
    if (f.geometry?.type === 'Point' && typeof c === 'number' && Number.isFinite(c)) points.push({ at: f.geometry.coordinates as LL, conv: c });
    else if (f.properties?.kind === 'outline' && f.geometry?.type === 'MultiPolygon') for (const p of f.geometry.coordinates as LL[][][]) outline.push(p[0]);
  }
  return points.length ? { points, outline } : null;
}

const cache = new Map<string, ConvergenceData | null>();
/** Loads a field once (Play and the export call this before the first frame, ui/clip-images.ts clipImages). */
export async function preloadConvergenceField(src: string | undefined): Promise<void> {
  if (!src || cache.has(src)) return;
  try { const r = await fetch(dataUrl(src)); cache.set(src, r.ok ? parseConvergence(await r.json()) : null); } catch { cache.set(src, null); }
}
/** The field loaded for `src`, or null (not yet, or never). */
export const convergenceData = (src: string | undefined): ConvergenceData | null => (src ? cache.get(src) ?? null : null);

/** The arrow's turn on screen, radians, clockwise from the local true north: + = grid north east of true north. */
export const arrowAngle = (convDeg: number, exaggerate: number) => convDeg * exaggerate * DEG;
/** A screen vector (y down) turned clockwise by `a` radians: north (0, -1) by +90 deg gives east (1, 0). */
export const turn = (x: number, y: number, a: number): [number, number] => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

/** The inset's turn on screen, radians clockwise, under a camera turned `bearingDeg`: the map's real turn, -bearing
 *  (never exaggerated: the outline is not skewed). A camera turned more than 5 degrees is not "turned to the grid":
 *  north-up then. */
export function viewTurn(bearingDeg: number | undefined): number {
  const b = (((bearingDeg ?? 0) % 360) + 540) % 360 - 180;
  return Number.isFinite(b) && Math.abs(b) <= 5 && b !== 0 ? -b * DEG : 0;
}
/** A grid north arrow's direction on the card (a unit screen vector, y down) for a convergence `convDeg` under a camera
 *  turned `bearingDeg`; `convDeg` 0 is true north's own direction there. */
export const cardDirection = (convDeg: number, exaggerate: number, bearingDeg?: number): [number, number] => turn(0, -1, viewTurn(bearingDeg) + arrowAngle(convDeg, exaggerate));

/** A text with its `{layer.key}` figures filled, or null when one of them is missing (nothing is drawn then). */
export function filled(text: string | undefined, manifest: Manifest | null, lang: Lang): string | null {
  if (text === undefined) return null;
  const s = fillNumbers(text, manifest, lang, null);
  return /\{[\w-]+\.[\w-]+\}/.test(s) ? null : s;
}

/** A Mercator projector fitting the outline (or the points) into a box of the frame (px), as shares of the frame. */
export function insetProjector(data: ConvergenceData, box: { x: number; y: number; w: number; h: number }, w: number, h: number): Project {
  const merc = ([lng, lat]: LL): [number, number] => [lng * DEG, Math.log(Math.tan(Math.PI / 4 + (lat * DEG) / 2))];
  const all = (data.outline.length ? data.outline.flat() : data.points.map((p) => p.at)).map(merc);
  const x0 = Math.min(...all.map((p) => p[0])), x1 = Math.max(...all.map((p) => p[0])), y0 = Math.min(...all.map((p) => p[1])), y1 = Math.max(...all.map((p) => p[1]));
  const k = Math.min(box.w / (x1 - x0), box.h / (y1 - y0)), ox = box.x + (box.w - k * (x1 - x0)) / 2, oy = box.y + (box.h - k * (y1 - y0)) / 2;
  return (p) => { const [mx, my] = merc(p); return [(ox + (mx - x0) * k) / w, (oy + (y1 - my) * k) / h]; };
}

function arrow(g: Ctx, x: number, y: number, dx: number, dy: number, len: number, head: number, color: string, width: number) {
  const tx = x + (dx * len) / 2, ty = y + (dy * len) / 2, bx = x - (dx * len) / 2, by = y - (dy * len) / 2;
  g.strokeStyle = color; g.fillStyle = color; g.lineWidth = width;
  g.beginPath(); g.moveTo(bx, by); g.lineTo(tx, ty); g.stroke();
  g.beginPath(); g.moveTo(tx + dx * head * 0.4, ty + dy * head * 0.4); g.lineTo(tx - dx * head - dy * head * 0.45, ty - dy * head + dx * head * 0.45); g.lineTo(tx - dx * head + dy * head * 0.45, ty - dy * head - dx * head * 0.45); g.closePath(); g.fill();
}

/** The screen direction of true north at a point (a unit vector, y down), from a short step north on the projector. */
function northAt(project: Project, at: LL, w: number, h: number): { p: [number, number]; n: [number, number] } | null {
  const a = project(at), b = project([at[0], at[1] + 0.05]);
  if (!a || !b) return null;
  const px = a[0] * w, py = a[1] * h, nx = b[0] * w - px, ny = b[1] * h - py, l = Math.hypot(nx, ny);
  return l > 1e-6 ? { p: [px, py], n: [nx / l, ny / l] } : null;
}

function wrapRows(g: Ctx, text: string, width: number, rows: number): string[] {
  const out: string[] = []; let line = '';
  for (const word of text.split(/\s+/)) { const next = line ? `${line} ${word}` : word; if (g.measureText(next).width <= width || !line) line = next; else { out.push(line); line = word; } }
  if (line) out.push(line);
  return out.slice(0, rows);
}
/** The merged card's place: top right in the safe zone, at most TALL_FIGURE_W of the width on 4:5 and 9:16. */
export const MERGED = { wide: 0.38, small: 0.5, map: 0.56, mapTall: 0.17, mapWide: 0.3 } as const;

/** The one card: title, what it shows, the field on the country's small map, the place's pair enlarged. */
function drawMerged(g: Ctx, w: number, h: number, format: Format, fx: ConvergenceFieldFx, alpha: number, data: ConvergenceData, manifest: Manifest | null, lang: Lang, colors: FigureColors, top: number | undefined, n: number, lit: number | null, meridian: number | null, title: string, ex: string, hl: string, bearing: number | undefined) {
  const unit = Math.min(w, h) / 1080, tall = format !== '16x9', s = safeInsets(format);
  // `small` on a tall format (TikTok, the 9:16 template's small figure): half the width
  const cw = (tall ? (fx.small ? MERGED.small : TALL_FIGURE_W) : MERGED.wide) * w, pad = 12 * unit, hs = 22 * unit, ls = 15 * unit, inner = cw - 2 * pad;
  const text = (t: T | undefined) => filled(t?.[lang], manifest, lang) ?? '';
  g.font = `400 ${ls}px ${colors.ui}`; const dek = text(fx.dek) ? wrapRows(g, text(fx.dek), inner, 2) : [];
  const mapW = MERGED.map * inner, mapH = Math.min(mapW / 1.35, (tall ? MERGED.mapTall : MERGED.mapWide) * h);
  const kx = cw - pad - (inner - mapW - pad), kw = inner - mapW - pad; // the key column, from the card's left edge
  const pair = 92 * unit, textW = kw - 58 * unit;
  g.font = `600 ${ls}px ${colors.ui}`; const hlRows = wrapRows(g, hl, textW, 4);
  g.font = `400 ${ls}px ${colors.ui}`; const gridName = text(fx.gridLabel), trueName = text(fx.trueLabel);
  // the exaggeration is said once: in the small line under the title when the story gives one, else in the key
  g.font = `italic 400 ${ls}px ${colors.ui}`; const exRows = dek.length ? [] : wrapRows(g, ex, kw, 3);
  const keyH = Math.max(pair, hlRows.length * ls * 1.3) + 8 * unit + ((gridName ? 1 : 0) + (trueName ? 1 : 0) + exRows.length) * ls * 1.35;
  const bodyH = Math.max(mapH, keyH), ch = pad + hs * 1.3 + dek.length * ls * 1.3 + 8 * unit + bodyH + pad;
  const cx = w * (1 - s.right) - cw, cy = Math.max(h * s.top, top ?? 0);
  g.fillStyle = PAPER; g.globalAlpha = alpha * 0.96; g.fillRect(cx, cy, cw, ch); g.globalAlpha = alpha;
  g.strokeStyle = INK2; g.lineWidth = Math.max(1, unit); g.setLineDash([]); g.strokeRect(cx + 0.5, cy + 0.5, cw - 1, ch - 1);
  g.textAlign = 'left'; g.textBaseline = 'top';
  let y = cy + pad;
  g.fillStyle = INK; g.font = `600 ${hs}px ${colors.ui}`; g.fillText(title, cx + pad, y); y += hs * 1.3;
  g.fillStyle = INK2; g.font = `400 ${ls}px ${colors.ui}`; for (const l of dek) { g.fillText(l, cx + pad, y); y += ls * 1.3; }
  y += 8 * unit;
  // the country's small map, turned as the view is (the camera's real turn): fitted so the turned outline stays in
  const box = { x: cx + pad, y, w: mapW, h: bodyH }, th = viewTurn(bearing), c = Math.abs(Math.cos(th)), sn = Math.abs(Math.sin(th));
  const k = 1 / Math.max(c + sn * (box.h / box.w) * 1.35, c + (sn * (box.w / box.h)) / 1.35, 1), m = 10 * unit;
  const fit = { x: box.x + m + ((box.w - 2 * m) * (1 - k)) / 2, y: box.y + m + ((box.h - 2 * m) * (1 - k)) / 2, w: (box.w - 2 * m) * k, h: (box.h - 2 * m) * k };
  const base = insetProjector(data, fit, w, h), ox = box.x + box.w / 2, oy = box.y + box.h / 2;
  const proj: Project = (p) => { const q = base(p); if (!q) return null; const [dx, dy] = turn(q[0] * w - ox, q[1] * h - oy, th); return [(ox + dx) / w, (oy + dy) / h]; };
  g.strokeStyle = INK2; g.lineWidth = Math.max(1, 1.2 * unit); g.beginPath();
  for (const ring of data.outline) ring.forEach((p, i) => { const q = proj(p); if (q) (i ? g.lineTo(q[0] * w, q[1] * h) : g.moveTo(q[0] * w, q[1] * h)); });
  g.stroke();
  // the central meridian, where grid north and true north are one: true north's direction on the card
  if (meridian !== null && data.points.length) {
    const lats = data.points.map((p) => p.at[1]), la0 = Math.min(...lats) - 0.3, la1 = Math.max(...lats) + 0.3;
    const a = proj([meridian, la0]), b = proj([meridian, la1]);
    if (a && b) {
      g.strokeStyle = INK2; g.lineWidth = Math.max(1, unit); g.setLineDash([6 * unit, 5 * unit]); g.globalAlpha = alpha * 0.7;
      g.beginPath(); g.moveTo(a[0] * w, a[1] * h); g.lineTo(b[0] * w, b[1] * h); g.stroke(); g.setLineDash([]); g.globalAlpha = alpha;
      const name = filled(fx.meridianLabel?.[lang], manifest, lang);
      if (name) {
        // inside the card, never cut: on the map's foot, its box clamped within the map's
        g.fillStyle = INK2; g.font = `italic 400 ${ls}px ${colors.ui}`; g.textAlign = 'center'; g.textBaseline = 'bottom';
        const half = g.measureText(name).width / 2 + 4 * unit;
        g.fillText(name, Math.min(box.x + box.w - half, Math.max(box.x + half, a[0] * w)), box.y + box.h - 2 * unit);
        g.textAlign = 'left'; g.textBaseline = 'top';
      }
    }
  }
  // the field: one arrow per point, no longer than the points stand apart
  const first = data.points[0] ? proj(data.points[0].at) : null;
  let gap = Infinity;
  if (first) for (const pt of data.points.slice(1)) { const q = proj(pt.at); if (q) { const dd = Math.hypot((q[0] - first[0]) * w, (q[1] - first[1]) * h); if (dd > 0.5 && dd < gap) gap = dd; } }
  const len = Math.min(18 * unit, Number.isFinite(gap) ? 0.82 * gap : 18 * unit), head = Math.min(4.5 * unit, len * 0.3);
  for (const pt of data.points) {
    const at = northAt(proj, pt.at, w, h);
    if (!at) continue;
    const [dx, dy] = turn(at.n[0], at.n[1], arrowAngle(pt.conv, n));
    arrow(g, at.p[0], at.p[1], dx, dy, len, head, INK, Math.max(1, 1.3 * unit));
  }
  if (fx.highlight && lit !== null) {
    const at = northAt(proj, fx.highlight, w, h);
    if (at) {
      const [dx, dy] = turn(at.n[0], at.n[1], arrowAngle(lit, n));
      g.fillStyle = PAPER; g.beginPath(); g.arc(at.p[0], at.p[1], len * 0.8, 0, 2 * Math.PI); g.fill();
      arrow(g, at.p[0], at.p[1], dx, dy, len * 1.5, head * 1.4, SIENNA, Math.max(1.5, 2.2 * unit));
    }
  }
  // the place's own pair, enlarged: its grid north (the arrow) and true north (the dashed line), from one foot
  const x0 = cx + kx, fx0 = x0 + 28 * unit, fy0 = y + pair - 4 * unit, L = pair - 14 * unit;
  const tn = cardDirection(0, n, bearing), gn = cardDirection(lit ?? 0, n, bearing);
  g.strokeStyle = INK2; g.lineWidth = Math.max(1, 1.4 * unit); g.setLineDash([5 * unit, 4 * unit]);
  g.beginPath(); g.moveTo(fx0, fy0); g.lineTo(fx0 + tn[0] * L, fy0 + tn[1] * L); g.stroke(); g.setLineDash([]);
  arrow(g, fx0 + (gn[0] * L) / 2, fy0 + (gn[1] * L) / 2, gn[0], gn[1], L, 9 * unit, SIENNA, Math.max(2, 3 * unit));
  if (lit !== null) {
    const a0 = Math.atan2(gn[1], gn[0]), a1 = Math.atan2(tn[1], tn[0]);
    g.strokeStyle = INK2; g.lineWidth = Math.max(1, unit); g.beginPath(); g.arc(fx0, fy0, 0.62 * L, Math.min(a0, a1), Math.max(a0, a1)); g.stroke();
  }
  g.fillStyle = SIENNA; g.font = `600 ${ls}px ${colors.ui}`; hlRows.forEach((l, i) => g.fillText(l, x0 + 58 * unit, y + 4 * unit + i * ls * 1.3));
  let ky = y + Math.max(pair, hlRows.length * ls * 1.3) + 8 * unit;
  g.font = `400 ${ls}px ${colors.ui}`;
  if (gridName) { arrow(g, x0 + 9 * unit, ky + ls * 0.6, 0, -1, ls * 0.95, 4 * unit, SIENNA, Math.max(1.5, 2 * unit)); g.fillStyle = INK; g.fillText(gridName, x0 + 24 * unit, ky); ky += ls * 1.35; }
  if (trueName) { g.strokeStyle = INK2; g.lineWidth = Math.max(1, 1.4 * unit); g.setLineDash([4 * unit, 3 * unit]); g.beginPath(); g.moveTo(x0 + 9 * unit, ky + ls * 1.05); g.lineTo(x0 + 9 * unit, ky + ls * 0.1); g.stroke(); g.setLineDash([]); g.fillStyle = INK; g.fillText(trueName, x0 + 24 * unit, ky); ky += ls * 1.35; }
  g.fillStyle = INK2; g.font = `italic 400 ${ls}px ${colors.ui}`; exRows.forEach((l, i) => g.fillText(l, x0, ky + i * ls * 1.35));
  return { x: cx, y: cy, w: cw, h: ch };
}

export function drawConvergenceField(g: Ctx, w: number, h: number, format: Format, fx: ConvergenceFieldFx, u: number, duration: number, project: Project | null | undefined, data: ConvergenceData | null, manifest: Manifest | null, lang: Lang, colors: FigureColors, top?: number, /** The y (px) the inset's foot keeps above (the cue's box), when given. */ foot?: number, /** The step's camera bearing, degrees (the card is drawn in the view's orientation). */ bearing?: number) {
  if (fx.enabled === false || !data) return null;
  const alpha = figureAlpha(u, duration, fx.at ?? 0.3, fx.to);
  const n = numberOf(manifest, fx.exaggerateKey ?? DEFAULT_KEYS.exaggerate);
  const lit = fx.highlight ? numberOf(manifest, fx.highlightKey ?? DEFAULT_KEYS.highlight) : null;
  const meridian = numberOf(manifest, fx.meridianKey ?? DEFAULT_KEYS.meridian);
  const title = filled(fx.title[lang], manifest, lang), ex = filled(fx.exaggerated[lang], manifest, lang), hl = filled(fx.highlightLabel[lang], manifest, lang);
  if (alpha <= 0.002 || n === null || !(n > 0) || title === null || ex === null || hl === null || (fx.highlight && lit === null)) return null;
  const unit = Math.min(w, h) / 1080, tall = format !== '16x9', s = safeInsets(format);
  g.save(); g.globalAlpha = alpha;
  // On a small map of its own (`inset`, or no camera projector): the one merged card
  void foot;
  if (fx.inset || !project) { const box = drawMerged(g, w, h, format, fx, alpha, data, manifest, lang, colors, top, n, lit, meridian, title, ex, hl, bearing); g.restore(); return box; }
  // on the map's own camera
  const proj: Project = project;
  const insetBox: { x: number; y: number; w: number; h: number } | null = null;
  // the central meridian, where grid north and true north are one
  if (meridian !== null && data.points.length) {
    const lats = data.points.map((p) => p.at[1]), la0 = Math.min(...lats) - 0.4, la1 = Math.max(...lats) + 0.4;
    g.strokeStyle = INK2; g.lineWidth = Math.max(1, unit); g.setLineDash([6 * unit, 5 * unit]); g.globalAlpha = alpha * 0.7; g.beginPath();
    let started = false;
    for (let k = 0; k <= 24; k++) { const q = proj([meridian, la0 + ((la1 - la0) * k) / 24]); if (!q) { started = false; continue; } if (started) g.lineTo(q[0] * w, q[1] * h); else { g.moveTo(q[0] * w, q[1] * h); started = true; } }
    g.stroke(); g.setLineDash([]); g.globalAlpha = alpha;
    const name = filled(fx.meridianLabel?.[lang], manifest, lang), q = proj([meridian, la1]);
    if (name && q) {
      const size = (tall ? 18 : 15) * unit;
      g.fillStyle = INK2; g.font = `italic 400 ${size}px ${colors.ui}`; g.textAlign = 'center'; g.textBaseline = 'bottom';
      // inside the inset's card: the label's box clamped within it
      const b = insetBox as { x: number; y: number; w: number; h: number } | null, half = g.measureText(name).width / 2 + 4 * unit;
      const x = b ? Math.min(b.x + b.w - half, Math.max(b.x + half, q[0] * w)) : q[0] * w, y = b ? Math.max(b.y + size + 6 * unit, q[1] * h - 4 * unit) : q[1] * h - 4 * unit;
      g.fillText(name, x, y);
    }
  }
  // the field: one arrow per point, ~1.5 px ink
  const len = (tall ? 22 : 18) * unit, head = 4.5 * unit;
  for (const pt of data.points) {
    const at = northAt(proj, pt.at, w, h);
    if (!at || at.p[0] < 0 || at.p[0] > w || at.p[1] < 0 || at.p[1] > h) continue;
    const [dx, dy] = turn(at.n[0], at.n[1], arrowAngle(pt.conv, n));
    arrow(g, at.p[0], at.p[1], dx, dy, len, head, INK, Math.max(1, 1.5 * unit));
  }
  if (fx.highlight && lit !== null) {
    const at = northAt(proj, fx.highlight, w, h);
    if (at) {
      const [dx, dy] = turn(at.n[0], at.n[1], arrowAngle(lit, n));
      g.fillStyle = PAPER; g.beginPath(); g.arc(at.p[0], at.p[1], len * 0.75, 0, 2 * Math.PI); g.fill();
      arrow(g, at.p[0], at.p[1], dx, dy, len * 1.45, head * 1.3, SIENNA, Math.max(1.5, 2.2 * unit));
    }
  }
  // the key card: top right, in the safe zone
  const ls = (tall ? 20 : 16) * unit, hs = (tall ? 24 : 19) * unit, pad = 14 * unit;
  g.font = `600 ${hs}px ${colors.ui}`; const tw = g.measureText(title).width;
  g.font = `600 ${ls}px ${colors.ui}`; const hw = g.measureText(hl).width + 34 * unit;
  g.font = `italic 400 ${ls * 0.92}px ${colors.ui}`; const ew = g.measureText(ex).width;
  const cw = Math.min((tall ? TALL_FIGURE_W : 0.36) * w, Math.max(tw, hw, ew) + 2 * pad), ch = pad + hs * 1.3 + ls * 1.45 + ls * 1.3 + pad;
  const cx = w * (1 - s.right) - cw, cy = Math.max(h * s.top, top ?? 0);
  g.fillStyle = PAPER; g.globalAlpha = alpha * 0.96; g.fillRect(cx, cy, cw, ch); g.globalAlpha = alpha;
  g.strokeStyle = INK2; g.lineWidth = Math.max(1, unit); g.strokeRect(cx + 0.5, cy + 0.5, cw - 1, ch - 1);
  g.textAlign = 'left'; g.textBaseline = 'top';
  let y = cy + pad;
  g.fillStyle = INK; g.font = `600 ${hs}px ${colors.ui}`; g.fillText(title, cx + pad, y); y += hs * 1.3;
  { const [dx, dy] = turn(0, -1, lit !== null ? arrowAngle(lit, n) : 0); arrow(g, cx + pad + 12 * unit, y + ls * 0.55, dx, dy, ls * 1.1, head * 1.1, SIENNA, Math.max(1.5, 2 * unit)); }
  g.fillStyle = SIENNA; g.font = `600 ${ls}px ${colors.ui}`; g.fillText(hl, cx + pad + 34 * unit, y); y += ls * 1.45;
  g.fillStyle = INK2; g.font = `italic 400 ${ls * 0.92}px ${colors.ui}`; g.fillText(ex, cx + pad, y);
  g.restore();
  return { x: cx, y: cy, w: cw, h: ch };
}
