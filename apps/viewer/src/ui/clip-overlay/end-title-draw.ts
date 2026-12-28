// The drawn end titles on the clip's frame. The whole frame is the paper: the map sheet of Cluj-Napoca (its streets,
// waters and boundary from data/cluj-napoca/z30/sheet.geojson), each day's drawing in an inset on it (its pen lines
// from data/cluj-napoca/z30/strokes-NN.geojson, traced in the pen's order on twos), the box under the sheet on a ruler
// line, the act at the top; the climax lifts all the drawings around the sheet; the ending draws the globe, the ring
// of the days and the card on the same paper with the same pen. One pen: constant width, a dot of ink where it lands
// and lifts, a tremor fixed in time (no line boil). Every frame is a function of the clip's time (core/end-title.ts);
// the files are read once before the first frame. A missing file is a visible error on the frame.
import { dataUrl } from '@orizont3d/data/data';
import land from '../../core/world-land-110m.json';
import {
  ET_COLORS, ET_DARK, ET_SLIDE, SHEET_BOX, boxLines, easeInOut, groupTimes, isCard, isEndTitles, onTwos, sceneAt, sideOf, slidePhase, splitLayout,
  type EndTitle, type GroupDay, type EtFormat, type Rect, type SplitLayout,
} from '../../core/end-title';
import type { Ctx } from './step-at-time';
import { bloomPalette, bloomShape, treeVariety } from '../../core/tree-bloom';
import { COMMUNITIES, lines as communityLines } from '../../core/constellation';

interface StepLike { duration: number; endTitle?: EndTitle }
interface PenLine { pts: Float32Array; cum: Float32Array; len: number; start: number; kind: string; w: number }
/** A colour wash: a ring in the published map's own colour, its edge made a little ragged once (fixed, never in
 *  time), spread from its centre after the lines. */
interface Wash { rings: Float32Array[]; color: string; alpha: number; cx: number; cy: number }
interface Label { en: string; ro: string; x: number; y: number; size: number; align?: 'left' | 'center' | 'right' }
interface Bloom { trees: { id: number; x: number; y: number; hero: boolean }[]; dot: number }
interface Drawing { /** the day (the seed of its soft edge) */ day?: number; /** coloured / inked edge to edge: a tighter soft edge */ full?: boolean; /** A night plate under the drawing (a near-black wash at >= 0.9): the washes go first, the lines in light ink */ dark?: boolean; /** the drawn content's box in frame units (the sketches of a page are laid out by it) */ bb: [number, number, number, number]; bloom?: Bloom | null; lines: PenLine[]; total: number; washes: Wash[]; labels: Label[]; /** the frame's height over its width */ fh: number }
type DayState = Drawing | 'missing' | 'none';

const days = new Map<number, DayState>();
let sheet: { pts: Float32Array; k: string; d: number }[] | null = null;
let sheetFailed = false;
let pending: Promise<void> | null = null;
let preparedFor = '';
let constellation: { id: string; days: number[] }[] = [];
/** The clip's own day: its box holds the sheet itself. */
let ownDay = 0;
/** Every day the clip draws, in order, with its file and its published communities (a group scene's days too). */
function allDays(steps: StepLike[]): { day: number; strokes: string | null; communities?: string[] }[] {
  const out: { day: number; strokes: string | null; communities?: string[] }[] = [];
  for (const s of steps) {
    const e = s.endTitle; if (!e) continue;
    for (const r of e.roster ?? []) if (r.day !== ownDay) out.push({ day: r.day, strokes: r.strokes, communities: r.communities });
    if (e.group) for (const d of e.group.days) out.push({ day: d.day, strokes: d.strokes, communities: d.communities });
    else if (e.day) out.push({ day: e.day, strokes: e.drawing?.strokes ?? null, communities: e.drawing?.communities });
  }
  const seen = new Set<number>();
  // in the days' order
  return out.filter((d) => (seen.has(d.day) ? false : (seen.add(d.day), true))).sort((a, b) => a.day - b.day);
}
/** The constellation from the days' PUBLISHED credits only, not from the stories' modules. */
function publishedConstellation(steps: StepLike[]) {
  const byDay = new Map<number, string[]>();
  for (const d of allDays(steps)) if (d.communities?.length) byDay.set(d.day, d.communities);
  return communityLines(byDay);
}

const HAND = (px: number) => `500 ${px}px Caveat, "Comic Neue", cursive`;
const SANS = (px: number, wt = 600) => `${wt} ${px}px "ET Inter", Inter, "Noto Sans", sans-serif`;
/** Inter from the app's own files (public/fonts/inter, OFL), registered under its own name for the end titles. */
function loadInter(): Promise<unknown> {
  if (typeof FontFace === 'undefined' || typeof document === 'undefined') return Promise.resolve();
  const base = import.meta.env.BASE_URL;
  const faces = [400, 600].flatMap((wt) => [
    new FontFace('ET Inter', `url(${base}fonts/inter/inter-latin-${wt}-normal.woff2) format('woff2')`, { weight: String(wt), unicodeRange: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122' }),
    new FontFace('ET Inter', `url(${base}fonts/inter/inter-latin-ext-${wt}-normal.woff2) format('woff2')`, { weight: String(wt), unicodeRange: 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1E00-1E9F, U+2C60-2C7F, U+A720-A7FF' }),
  ]);
  return Promise.all(faces.map((f) => f.load().then((x) => { (document.fonts as unknown as { add(f: FontFace): void }).add(x); }).catch(() => null)));
}
const mercY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * (180 / Math.PI);

/** The pen's tremor: fixed along the line (by its arc length and its index), never in time. */
function wobble(pts: [number, number][], id: number, amp = 0.0007): Float32Array {
  const out = new Float32Array(pts.length * 2);
  let s = 0;
  const a = (id * 12.9898) % 6.283, b = (id * 78.233) % 6.283;
  for (let i = 0; i < pts.length; i++) {
    if (i > 0) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const p = pts[Math.max(0, i - 1)], q = pts[Math.min(pts.length - 1, i + 1)];
    const dx = q[0] - p[0], dy = q[1] - p[1], n = Math.hypot(dx, dy) || 1;
    const o = amp * (0.6 * Math.sin(s * 60 + a) + 0.4 * Math.sin(s * 170 + b));
    out[2 * i] = pts[i][0] - (dy / n) * o; out[2 * i + 1] = pts[i][1] + (dx / n) * o;
  }
  return out;
}
const ORDER: Record<string, number> = { construction: 0, ruler: 1, outline: 2, detail: 3, hatch: 4, dot: 5 };
/** A ring's ragged edge: each point pushed along its normal by a fixed noise (~1-2 px), so the wash reads as
 *  painted, not as a flat fill. */
function ragged(ring: [number, number][], id: number, amp = 0.0011): Float32Array {
  const n = ring.length, out = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const p = ring[(i - 1 + n) % n], q = ring[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], m = Math.hypot(dx, dy) || 1;
    const o = amp * Math.sin(i * 2.399 + id * 1.7) * (0.6 + 0.4 * Math.sin(i * 0.731 + id));
    out[2 * i] = ring[i][0] - (dy / m) * o; out[2 * i + 1] = ring[i][1] + (dx / m) * o;
  }
  return out;
}
type Feat = { properties: { k?: string; o?: number; w?: number; c?: string; a?: number }; geometry: { type: string; coordinates: unknown } };
function drawingOf(fc: { features: Feat[]; frame?: [number, number]; labels?: Label[]; bloom?: Bloom }, day = 0): Drawing {
  const washes: Wash[] = fc.features.filter((f) => f.properties.k === 'wash' && f.geometry?.type === 'Polygon').map((f, i) => {
    const rings = (f.geometry.coordinates as [number, number][][]).filter((r) => r.length >= 3);
    const outer = rings[0] ?? [];
    const cx = outer.reduce((a, p) => a + p[0], 0) / Math.max(1, outer.length), cy = outer.reduce((a, p) => a + p[1], 0) / Math.max(1, outer.length);
    return { rings: rings.map((r) => ragged(r, i)), color: /^#[0-9a-f]{6}$/i.test(f.properties.c ?? '') ? f.properties.c! : '#8a8178', alpha: Math.max(0.15, Math.min(0.8, f.properties.a ?? 0.5)), cx, cy };
  });
  const fh = fc.frame && fc.frame[0] > 0 ? fc.frame[1] / fc.frame[0] : 0.75;
  const feats = (fc.features as unknown as { properties: { k?: string; o?: number; w?: number }; geometry: { type: string; coordinates: [number, number][] } }[]).filter((f) => f.geometry?.type === 'LineString' && f.geometry.coordinates.length > 1)
    .sort((x, y) => (ORDER[x.properties.k ?? 'outline'] ?? 9) - (ORDER[y.properties.k ?? 'outline'] ?? 9) || (x.properties.o ?? 0) - (y.properties.o ?? 0));
  let total = 0;
  const lines = feats.map((f, i) => {
    const pts = wobble(f.geometry.coordinates, i);
    const cum = new Float32Array(pts.length / 2);
    for (let j = 1; j < cum.length; j++) cum[j] = cum[j - 1] + Math.hypot(pts[2 * j] - pts[2 * j - 2], pts[2 * j + 1] - pts[2 * j - 1]);
    const len = cum[cum.length - 1];
    const l: PenLine = { pts, cum, len, start: total, kind: f.properties.k ?? 'outline', w: f.properties.w ?? 1 };
    total += len;
    return l;
  });
  const bb: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const l of lines) for (let q = 0; q < l.pts.length; q += 2) { bb[0] = Math.min(bb[0], l.pts[q]); bb[1] = Math.min(bb[1], l.pts[q + 1]); bb[2] = Math.max(bb[2], l.pts[q]); bb[3] = Math.max(bb[3], l.pts[q + 1]); }
  for (const w of washes) for (const r of w.rings) for (let q = 0; q < r.length; q += 2) { bb[0] = Math.min(bb[0], r[q]); bb[1] = Math.min(bb[1], r[q + 1]); bb[2] = Math.max(bb[2], r[q]); bb[3] = Math.max(bb[3], r[q + 1]); }
  if (!Number.isFinite(bb[0])) { bb[0] = 0; bb[1] = 0; bb[2] = 1; bb[3] = fh; }
  bb[0] = Math.max(0, bb[0]); bb[1] = Math.max(0, bb[1]); bb[2] = Math.min(1, bb[2]); bb[3] = Math.min(fh, bb[3]);
  // A drawing that fills its box edge to edge (its washes cover half of it, or its ink reaches the box's outer band
  // as densely as its middle) keeps free paper at its edges: a tighter soft edge
  const bA = Math.max(1e-9, (bb[2] - bb[0]) * (bb[3] - bb[1]));
  let cov = 0; for (const w of washes) { const o = w.rings[0]; let a2 = 0; for (let i = 0; i < o.length; i += 2) { const j = (i + 2) % o.length; a2 += o[i] * o[j + 1] - o[j] * o[i + 1]; } cov += Math.abs(a2 / 2); }
  let edge = 0, all = 0; const bx = (bb[2] - bb[0]) * 0.06, by = (bb[3] - bb[1]) * 0.06;
  for (const l of lines) for (let q = 0; q < l.pts.length; q += 8) { all++; const x = l.pts[q], y = l.pts[q + 1]; if (x < bb[0] + bx || x > bb[2] - bx || y < bb[1] + by || y > bb[3] - by) edge++; }
  const full = cov / bA > 0.5 || (all > 50 && edge / all > 0.15);
  const lum = (c: string) => { const v = [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16) / 255); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const dark = fc.features.some((f) => f.properties.k === 'wash' && /^#[0-9a-f]{6}$/i.test(f.properties.c ?? '') && (f.properties.a ?? 0) >= 0.9 && lum(f.properties.c!) < 0.12);
  if (dark) for (const w of washes) if (lum(w.color) < 0.12) w.alpha = 1;   // the plate opaque
  return { day, full, dark, bb, lines, total, washes, labels: Array.isArray(fc.labels) ? fc.labels : [], fh, bloom: fc.bloom && Array.isArray(fc.bloom.trees) ? fc.bloom : null };
}

/** True when the clip is the end titles. */
export const wantsEndTitles = (clip: { steps: StepLike[] }) => isEndTitles(clip.steps);

export function prepareEndTitles(clip: { id?: string; day?: number; steps: StepLike[] }, timeoutMs = 20000): Promise<void> {
  if (!wantsEndTitles(clip) || typeof fetch === 'undefined') return Promise.resolve();
  ownDay = clip.day ?? 0;
  const key = allDays(clip.steps).map((d) => d.strokes ?? '').join('|');
  if (preparedFor === key && !pending) return Promise.resolve();
  if (pending && preparedFor === key) return pending;
  preparedFor = key;
  const json = (p: string) => fetch(dataUrl(p)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const work = (async () => {
    constellation = publishedConstellation(clip.steps);
    const jobs: Promise<unknown>[] = [];
    jobs.push(json('data/cluj-napoca/z30/sheet.geojson').then((fc) => {
      if (!fc) { sheetFailed = true; return; }
      const cx = (SHEET_BOX[0] + SHEET_BOX[2]) / 2, cy = mercY((SHEET_BOX[1] + SHEET_BOX[3]) / 2);
      sheet = (fc.features as { properties: { k: string }; geometry: { coordinates: [number, number][] } }[]).map((f) => {
        const c = f.geometry.coordinates, pts = new Float32Array(c.length * 2);
        c.forEach((p, i) => { pts[2 * i] = p[0]; pts[2 * i + 1] = mercY(p[1]); });
        return { pts, k: f.properties.k, d: Math.hypot(pts[0] - cx, pts[1] - cy) };
      }).sort((a, b) => a.d - b.d);
    }));
    for (const { day: d, strokes: p } of allDays(clip.steps)) {
      if (!p) { days.set(d, 'none'); continue; }
      jobs.push(json(p).then((fc) => days.set(d, fc?.features ? drawingOf(fc, d) : 'missing')));
    }
    if (typeof document !== 'undefined' && document.fonts) jobs.push(loadInter().then(() => Promise.all([document.fonts.load(HAND(48)), document.fonts.load(SANS(24)), document.fonts.load(SANS(24, 400))])).catch(() => null));
    await Promise.all(jobs);
  })();
  let timer: ReturnType<typeof setTimeout> | undefined;
  pending = Promise.race([work, new Promise<void>((done) => { timer = setTimeout(done, timeoutMs); })]).finally(() => { clearTimeout(timer); pending = null; });
  return pending;
}

// ---- the paper: a cream sheet with fixed fibres (a seeded tile, never moving)
let paperTile: CanvasImageSource | null = null;
/** True where a canvas can be made (not in the frame-rules tests, which record the drawing without one). */
const canMake = () => typeof OffscreenCanvas !== 'undefined' || typeof document !== 'undefined';
function canvas(w: number, h: number): OffscreenCanvas | HTMLCanvasElement {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c;
}
function paper(g: Ctx, w: number, h: number) {
  g.fillStyle = ET_COLORS.paper; g.fillRect(0, 0, w, h);
  if (!paperTile && typeof OffscreenCanvas !== 'undefined' || (!paperTile && typeof document !== 'undefined')) {
    const c = canvas(256, 256), t = c.getContext('2d') as Ctx;
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    t.strokeStyle = 'rgba(74,63,53,0.05)'; t.lineWidth = 0.6;
    for (let i = 0; i < 140; i++) { const x = rnd() * 256, y = rnd() * 256, a = rnd() * Math.PI, l = 3 + rnd() * 9; t.beginPath(); t.moveTo(x, y); t.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); t.stroke(); }
    t.fillStyle = 'rgba(74,63,53,0.035)';
    for (let i = 0; i < 900; i++) t.fillRect(rnd() * 256, rnd() * 256, 1, 1);
    paperTile = c as CanvasImageSource;
  }
  if (paperTile) { const p = g.createPattern(paperTile, 'repeat'); if (p) { g.fillStyle = p; g.fillRect(0, 0, w, h); } }
}

// ---- the sheet
type View = [number, number, number, number];
/** lon / Mercator-y of the view -> the sheet's rect, covering it (the sheet's frame clips). */
function sheetXf(view: View, r: Rect) {
  const y0 = mercY(view[1]), y1 = mercY(view[3]);
  const s = Math.max(r.w / (view[2] - view[0]), r.h / (y1 - y0));
  const cx = (view[0] + view[2]) / 2, cy = (y0 + y1) / 2;
  return { s, x: (lon: number) => r.x + r.w / 2 + (lon - cx) * s, y: (my: number) => r.y + r.h / 2 - (my - cy) * s };
}
// ---- a day's drawing
function penStroke(g: Ctx, l: PenLine, upTo: number, ox: number, oy: number, s: number, lw: number) {
  const p = l.pts, c = l.cum;
  g.beginPath(); g.moveTo(ox + p[0] * s, oy + p[1] * s);
  let j = 1;
  for (; j < c.length && c[j] <= upTo; j++) g.lineTo(ox + p[2 * j] * s, oy + p[2 * j + 1] * s);
  let ex = p[2 * (j - 1)], ey = p[2 * (j - 1) + 1];
  if (j < c.length && upTo > c[j - 1]) {
    const k = (upTo - c[j - 1]) / Math.max(1e-9, c[j] - c[j - 1]);
    ex = p[2 * j - 2] + (p[2 * j] - p[2 * j - 2]) * k; ey = p[2 * j - 1] + (p[2 * j + 1] - p[2 * j - 1]) * k;
    g.lineTo(ox + ex * s, oy + ey * s);
  }
  g.stroke();
  // the dot of ink where the pen landed, and where it lifted (a finished line)
  if (l.kind !== 'hatch') {
    g.beginPath(); g.arc(ox + p[0] * s, oy + p[1] * s, lw * 0.75, 0, Math.PI * 2);
    if (upTo >= l.len) g.arc(ox + ex * s, oy + ey * s, lw * 0.75, 0, Math.PI * 2);
    g.fill();
  }
}
const KIND_INK: Record<string, [string, number, number]> = {
  construction: [ET_COLORS.ink2, 0.25, 0.7], ruler: [ET_COLORS.ink2, 0.9, 1], outline: [ET_COLORS.ink, 1, 1], detail: [ET_COLORS.ink2, 0.85, 1], hatch: [ET_COLORS.ink2, 0.6, 0.8], dot: [ET_COLORS.ink, 1, 1],
};
/** The drawing's frame placed in `box` as the published frame: scale and offset, the same view, no crop to the
 *  content. */
export function frameOf(fh: number, box: Rect): { s: number; ox: number; oy: number } {
  const s = Math.min(box.w, box.h / fh);
  return { s, ox: box.x + (box.w - s) / 2, oy: box.y + (box.h - s * fh) / 2 };
}
// the washes' granulation: a fixed speckle tile (pigment settling in the paper's tooth), never moving
let grainTile: CanvasImageSource | null = null;
function grainPattern(g: Ctx): CanvasPattern | null {
  if (!grainTile && (typeof OffscreenCanvas !== 'undefined' || typeof document !== 'undefined')) {
    const c = canvas(128, 128), t = c.getContext('2d') as Ctx;
    let seed = 11;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 700; k++) { t.fillStyle = `rgba(43,36,32,${(0.05 + rnd() * 0.12).toFixed(3)})`; const r = 0.4 + rnd() * 1.1; t.beginPath(); t.arc(rnd() * 128, rnd() * 128, r, 0, Math.PI * 2); t.fill(); }
    grainTile = c as CanvasImageSource;
  }
  return grainTile ? g.createPattern(grainTile, 'repeat') : null;
}
/** The washes at `share` of their spread (0..1): each grows from its centre and deepens, multiplied on the ink and
 *  the paper, a slightly darker wet rim, the fixed granulation inside. */
const washLum = (c: string) => { const v = [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16) / 255); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
function drawWashes(g: Ctx, d: Drawing, f: { s: number; ox: number; oy: number }, box: Rect, share: number, u: number, alpha = 1, over = false) {
  if (share <= 0 || !d.washes.length) return;
  const e = share * share * (3 - 2 * share);
  const grain = grainPattern(g);
  g.save(); g.beginPath(); g.rect(box.x, box.y, box.w, box.h); g.clip();
  // A drawing coloured edge to edge keeps its colour inside a simple contour, a rounded rectangle 7 % in from its
  // content's box, so free paper stays at its edges (the lines stay whole)
  if (d.full && CROP_FULL) {
    const X0 = f.ox + d.bb[0] * f.s, Y0 = f.oy + d.bb[1] * f.s, BW = (d.bb[2] - d.bb[0]) * f.s, BH = (d.bb[3] - d.bb[1]) * f.s, m = Math.min(BW, BH) * 0.07;
    g.beginPath(); if (g.roundRect) g.roundRect(X0 + m, Y0 + m, BW - 2 * m, BH - 2 * m, m * 0.8); else g.rect(X0 + m, Y0 + m, BW - 2 * m, BH - 2 * m); g.clip();
  }
  g.globalCompositeOperation = over ? 'source-over' : 'multiply';
  for (const w of d.washes) {
    const k = 0.55 + 0.45 * e, cx = f.ox + w.cx * f.s, cy = f.oy + w.cy * f.s;
    g.beginPath();
    for (const r of w.rings) {
      for (let i = 0; i < r.length; i += 2) { const x = cx + (f.ox + r[i] * f.s - cx) * k, y = cy + (f.oy + r[i + 1] * f.s - cy) * k; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
      g.closePath();
    }
    const o = w.rings[0], sx = f.s * k;
    let area = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < o.length; i += 2) { const j = (i + 2) % o.length; area += o[i] * o[j + 1] - o[j] * o[i + 1]; x0 = Math.min(x0, o[i]); x1 = Math.max(x1, o[i]); y0 = Math.min(y0, o[i + 1]); y1 = Math.max(y1, o[i + 1]); }
    area = Math.abs(area / 2) * sx * sx;
    // Colour on objects, zones and data stays; only a wash that is the drawing's ground (more than a third of its box)
    // turns to hatching
    const bbA = Math.max(1e-9, (d.bb[2] - d.bb[0]) * (d.bb[3] - d.bb[1])) * f.s * f.s;
    if (area > bbA * 0.35) {
      g.globalAlpha = alpha * Math.min(0.14, w.alpha * 0.3) * e; g.fillStyle = w.color; g.fill('evenodd');
      g.save(); g.clip('evenodd');
      const bx0 = cx + (f.ox + x0 * f.s - cx) * k, by0 = cy + (f.oy + y0 * f.s - cy) * k, bx1 = cx + (f.ox + x1 * f.s - cx) * k, by1 = cy + (f.oy + y1 * f.s - cy) * k;
      const lum = washLum(w.color), sp = Math.max(2.5, (lum < 0.35 ? 4 : 5.5) * u), span = (bx1 - bx0) + (by1 - by0);
      g.globalAlpha = alpha * Math.min(0.95, 0.45 + w.alpha) * e; g.strokeStyle = w.color; g.lineWidth = Math.max(0.6, 0.85 * u);
      g.beginPath();
      for (let s = -span; s <= span; s += sp) { g.moveTo(bx0 + s, by0); g.lineTo(bx0 + s + (by1 - by0), by1); }
      if (lum < 0.35) for (let s = -span; s <= span; s += sp * 1.3) { g.moveTo(bx1 - s, by0); g.lineTo(bx1 - s - (by1 - by0), by1); }
      g.stroke(); g.restore();
    } else {
      g.globalAlpha = alpha * w.alpha * e; g.fillStyle = w.color; g.fill('evenodd');
      g.globalAlpha = alpha * w.alpha * e * 0.55; g.strokeStyle = w.color; g.lineWidth = 1.4 * u; g.stroke();
      if (grain) { g.globalAlpha = alpha * e * 0.6; g.fillStyle = grain; g.fill('evenodd'); }
    }
  }
  g.restore();
}
/** In Romanian the thousands with a space (5 881, 286 598), never a point between digits. */
export const roThousands = (t: string) => { let x = t; for (let i = 0; i < 4; i++) x = x.replace(/(\d)\.(\d{3})(?!\d)/g, '$1 $2'); return x; };
export type Box = { x: number; y: number; w: number; h: number };
const hits = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
export function placeLabels(items: { x: number; y: number; w: number; h: number }[], avoid: Box[], bounds: Box): Box[] {
  const placed: Box[] = [];
  for (const it of items) {
    let b = { ...it };
    for (let k = 0; k < 24 && [...avoid, ...placed].some((o) => hits(b, o)); k++) {
      b = { ...b, y: b.y + it.h * 0.6 };
      if (b.y + b.h > bounds.y + bounds.h) b = { ...b, y: Math.max(bounds.y, it.y - it.h * 0.6 * (k + 1)) };
    }
    b.x = Math.min(Math.max(bounds.x, b.x), bounds.x + bounds.w - b.w);
    placed.push(b);
  }
  return placed;
}
export function paperPlate(g: Ctx, b: Box, u: number) {
  g.save(); g.globalAlpha *= 0.94; g.fillStyle = ET_DARK.ground; const r = 4 * u;
  g.beginPath(); g.roundRect ? g.roundRect(b.x, b.y, b.w, b.h, r) : g.rect(b.x, b.y, b.w, b.h); g.fill(); g.restore();
}
function drawLabels(g: Ctx, d: Drawing, f: { s: number; ox: number; oy: number }, lang: 'en' | 'ro', u: number, alpha: number, most = 99, avoid: Box[] = [], bounds?: Box) {
  if (alpha <= 0.002 || !d.labels.length) return;
  g.save(); g.globalAlpha = alpha; g.textBaseline = 'middle';
  // Few labels on a short scene (read in its seconds), the first ones being the drawing's main words
  const ls = d.labels.slice(0, most).map((l) => {
    const px = Math.round(Math.max(16 * u, l.size * f.s * 1.25)), text = lang === 'ro' ? roThousands(l.ro ?? l.en) : l.en;
    g.font = HAND(px); const tw = g.measureText(text).width, pad = 5 * u, x = f.ox + l.x * f.s, y = f.oy + l.y * f.s;
    const x0 = (l.align ?? 'left') === 'left' ? x : l.align === 'right' ? x - tw : x - tw / 2;
    return { text, px, box: { x: x0 - pad, y: y - px * 0.62 - pad * 0.4, w: tw + 2 * pad, h: px * 1.24 + pad * 0.8 } };
  });
  const B = bounds ?? { x: f.ox, y: f.oy, w: f.s, h: f.s * d.fh };
  const at = placeLabels(ls.map((l) => l.box), avoid, B);
  ls.forEach((l, k) => {
    const b = at[k]; paperPlate(g, b, u);
    g.fillStyle = ET_COLORS.ink; g.font = HAND(l.px); g.textAlign = 'left'; g.fillText(l.text, b.x + 5 * u, b.y + b.h / 2);
  });
  g.restore();
}
/** The drawing in its box (frame units: x 0..1 across the frame's width), the pen at `share` of its length, the
 *  washes at `wash` of their spread, the labels (in `lang`) once the pen is nearly done. */
const masks = new Map<string, CanvasImageSource>();
const SOFT_EDGE = false;
// A drawing that fills its box with its data stays so (no crop to a contour)
const CROP_FULL = false;
export function blobRadius(day: number, a: number): number {
  const h = (k: number) => ((Math.sin(day * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;
  const sq = Math.pow(Math.pow(Math.abs(Math.cos(a)), 5) + Math.pow(Math.abs(Math.sin(a)), 5), -1 / 5);   // a soft rectangle
  return sq * (0.9 - 0.035 * Math.sin(3 * a + h(1) * 6.283) - 0.03 * Math.sin(5 * a + h(2) * 6.283) - 0.02 * Math.sin(8 * a + h(3) * 6.283));
}
function maskOf(day: number, W: number, H: number, tight = 1): CanvasImageSource | null {
  const key = `${day}|${W}|${H}|${tight}`;
  let m = masks.get(key);
  if (m) return m;
  if (masks.size > 160) masks.clear();
  const c = canvas(W, H), mg = c.getContext('2d') as Ctx | null;
  if (!mg) return null;
  // The edge stays irregular but CLEAR, like a cut paper's edge, no blur
  const feather = Math.max(2, Math.min(W, H) * 0.02);
  mg.fillStyle = '#000'; mg.beginPath();
  for (let i = 0; i <= 96; i++) { const a = (i / 96) * Math.PI * 2, r = blobRadius(day, a) * tight, x = W / 2 + Math.cos(a) * r * (W / 2 - feather), y = H / 2 + Math.sin(a) * r * (H / 2 - feather); if (i) mg.lineTo(x, y); else mg.moveTo(x, y); }
  mg.closePath(); mg.fill();
  m = c as CanvasImageSource; masks.set(key, m);
  return m;
}
const layers = new Map<string, { c: OffscreenCanvas | HTMLCanvasElement; g: Ctx }>();
function layerOf(W: number, H: number, slot: string) {
  const key = `${slot}|${W}|${H}`;
  let L = layers.get(key);
  if (!L) { if (layers.size > 24) layers.clear(); const c = canvas(W, H); L = { c, g: c.getContext('2d') as Ctx }; layers.set(key, L); }
  return L;
}
function paintDrawing(g: Ctx, d: Drawing, box: Rect, fit: { s: number; ox: number; oy: number }, upTo: number, u: number, alpha: number, weight: number, wash: number) {
  // a night plate: its washes first (over the paper), then the pen in light ink on it
  if (d.dark) drawWashes(g, d, fit, box, wash, u, alpha, true);
  g.save(); g.globalAlpha = alpha; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.rect(box.x, box.y, box.w, box.h); g.clip();
  for (const l of d.lines) {
    if (l.start > upTo) break;
    const [c0, a, wk] = KIND_INK[l.kind] ?? KIND_INK.outline, c = d.dark ? '#efe9dc' : c0;
    const lw = Math.max(0.5, 1.5 * u * l.w * wk * weight);
    g.strokeStyle = c; g.fillStyle = c; g.lineWidth = lw; g.globalAlpha = alpha * a;
    penStroke(g, l, Math.min(l.len, upTo - l.start), fit.ox, fit.oy, fit.s, lw);
  }
  g.restore();
  if (!d.dark) drawWashes(g, d, fit, box, wash, u, alpha);
}
function drawDrawing(g: Ctx, d: Drawing, box: Rect, share: number, u: number, alpha = 1, weight = 1, wash = 1, lang: 'en' | 'ro' | null = null, most = 99, fitOver?: { s: number; ox: number; oy: number }, avoid: Box[] = [], slot = 'main') {
  const fit = fitOver ?? frameOf(d.fh, box), upTo = share * d.total;
  // the drawing into its own layer at the device's pixels, kept through the day's soft edge, then laid on the paper
  const m = (g as CanvasRenderingContext2D).getTransform?.(), sc = m ? Math.max(0.25, Math.hypot(m.a, m.b)) : 1;
  const W = Math.round(box.w * sc), H = Math.round(box.h * sc);
  const mask = SOFT_EDGE && W >= 8 && H >= 8 && W * H <= 4096 * 2400 ? maskOf(d.day ?? 0, W, H, d.full ? 0.8 : 1) : null;
  if (mask) {
    const L = layerOf(W, H, slot), lg = L.g;
    lg.setTransform(1, 0, 0, 1, 0, 0); lg.globalCompositeOperation = 'source-over'; lg.globalAlpha = 1; lg.clearRect(0, 0, W, H);
    lg.setTransform(sc, 0, 0, sc, -box.x * sc, -box.y * sc);
    paintDrawing(lg, d, box, fit, upTo, u, 1, weight, wash);
    lg.setTransform(1, 0, 0, 1, 0, 0); lg.globalCompositeOperation = 'destination-in'; lg.drawImage(mask, 0, 0, W, H); lg.globalCompositeOperation = 'source-over';
    g.save(); g.globalAlpha = alpha; g.drawImage(L.c as CanvasImageSource, box.x, box.y, box.w, box.h); g.restore();
  } else paintDrawing(g, d, box, fit, upTo, u, alpha, weight, wash);
  if (lang) drawLabels(g, d, fit, lang, u, alpha * Math.max(0, Math.min(1, (share - 0.85) / 0.15)), most, avoid, box);
}
// the days' thumbnails in ONE atlas canvas, made once per size (a new canvas per picture stalled the 610M ~0.3-0.8 s
// each); each day baked into its cell once, while its own scene holds
let atlas: { c: OffscreenCanvas | HTMLCanvasElement; g: Ctx; cw: number; ch: number; done: Set<number> } | null = null;
function thumbOf(day: number, d: Drawing, u: number): { img: CanvasImageSource; sx: number; sy: number; sw: number; sh: number } {
  const cw = Math.round(THUMB_W * u), ch = Math.round(THUMB_W * (9 / 16) * u);
  if (!atlas || atlas.cw !== cw) { const c = canvas(cw * 6, ch * 5); atlas = { c, g: c.getContext('2d') as Ctx, cw, ch, done: new Set() }; }
  const i = day - 1, sx = (i % 6) * cw, sy = Math.floor(i / 6) * ch;
  // Each thumbnail fitted to its drawing's content, with its soft edge
  if (!atlas.done.has(day)) {
    atlas.done.add(day);
    const bw = Math.max(1e-3, d.bb[2] - d.bb[0]), bh = Math.max(1e-3, d.bb[3] - d.bb[1]), s = Math.min(cw / bw, ch / bh) * 0.94;
    drawDrawing(atlas.g, d, { x: sx, y: sy, w: cw, h: ch }, 1, u, 1, 0.7, 1, null, 0, { s, ox: sx + cw / 2 - ((d.bb[0] + d.bb[2]) / 2) * s, oy: sy + ch / 2 - ((d.bb[1] + d.bb[3]) / 2) * s }, [], 'atlas');
  }
  return { img: atlas.c as CanvasImageSource, sx, sy, sw: cw, sh: ch };
}
function errorNote(g: Ctx, r: Rect, text: string) {
  g.save(); g.fillStyle = '#b00020'; g.font = SANS(Math.max(14, Math.round(r.h * 0.04)), 600); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, r.x + r.w / 2, r.y + r.h / 2); g.restore();
}
function fitFont(g: Ctx, text: string, font: (px: number) => string, px: number, maxW: number): number {
  let p = px;
  for (let i = 0; i < 12; i++) { g.font = font(Math.round(p)); if (g.measureText(text).width <= maxW) break; p *= 0.92; }
  return Math.round(p);
}
/** Words wrapped to `maxW` in the hand. */
function wrapHand(g: Ctx, text: string, px: number, maxW: number): string[] {
  g.font = HAND(px);
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/)) { const t = line ? `${line} ${word}` : word; if (line && g.measureText(t).width > maxW) { out.push(line); line = word; } else line = t; }
    if (line) out.push(line);
  }
  return out;
}

// ---- the climax and the ring
/** The thumbnails baked once per day at this width (px at 1080), drawn scaled (the lift, the ring). */
const THUMB_W = 200;
/** The ring of the drawings around a centre: day order clockwise from the top. */
function ringSlots(n: number, cx: number, cy: number, rx: number, ry: number) {
  return Array.from({ length: n }, (_, i) => { const a = -Math.PI / 2 + (i / n) * Math.PI * 2; return { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry }; });
}
function drawThumb(g: Ctx, day: number, x: number, y: number, tw: number, th: number, u: number, alpha: number, numPx = Math.max(16 * u, th * 0.3)) {
  const d = days.get(day);
  g.save(); g.globalAlpha = alpha;
  // No frame, the drawing's own soft edge into the paper; the number on its plate
  if (d && typeof d === 'object') { const t = thumbOf(day, d, u); g.drawImage(t.img, t.sx, t.sy, t.sw, t.sh, x - tw / 2, y - th / 2, tw, th); }
  if (numPx > 0) { g.font = HAND(Math.round(numPx)); const nw = g.measureText(String(day)).width; paperPlate(g, { x: x - tw / 2 + 1 * u, y: y - th / 2 - 1 * u, w: nw + 4 * u, h: numPx * 1.05 + 2 * u }, u); g.fillStyle = ET_COLORS.ink; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText(String(day), x - tw / 2 + 3 * u, y - th / 2); }
  g.restore();
}
// ---- the ending: the globe in pen (orthographic, centred on Cluj), its graticule and the land of Natural Earth
type Poly = number[][];
// Read on first use, not at module load: this module and the JSON's chunk import each other in the build, and a
// top-level read found it not yet set.
const landPolys = () => (land as { polygons: Poly[] }).polygons;
function ortho(lon: number, lat: number, l0: number, p0: number): [number, number] | null {
  const r = Math.PI / 180, la = lat * r, lo = (lon - l0) * r, pp = p0 * r;
  const cosc = Math.sin(pp) * Math.sin(la) + Math.cos(pp) * Math.cos(la) * Math.cos(lo);
  if (cosc < 0) return null;
  return [Math.cos(la) * Math.sin(lo), Math.cos(pp) * Math.sin(la) - Math.sin(pp) * Math.cos(la) * Math.cos(lo)];
}
function drawGlobe(g: Ctx, cx: number, cy: number, R: number, u: number, k: number) {
  const L0 = 23.6, P0 = 38;
  g.save(); g.strokeStyle = ET_COLORS.ink; g.lineCap = 'round'; g.lineJoin = 'round';
  // the outline first
  const ko = Math.min(1, k / 0.25);
  g.lineWidth = 1.6 * u; g.beginPath(); g.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + ko * Math.PI * 2); g.stroke();
  // the graticule every 15 deg, faint
  const kg = Math.max(0, Math.min(1, (k - 0.15) / 0.35));
  if (kg > 0) {
    g.strokeStyle = ET_COLORS.ink2; g.globalAlpha = 0.45; g.lineWidth = 0.7 * u;
    const lines: [number, number][][] = [];
    for (let lon = -180; lon < 180; lon += 15) lines.push(Array.from({ length: 37 }, (_, i) => [lon, -90 + i * 5] as [number, number]));
    for (let lat = -75; lat <= 75; lat += 15) lines.push(Array.from({ length: 73 }, (_, i) => [-180 + i * 5, lat] as [number, number]));
    const n = Math.round(lines.length * kg);
    g.beginPath();
    for (let i = 0; i < n; i++) { let pen = false; for (const [lo, la] of lines[i]) { const p = ortho(lo, la, L0, P0); if (!p) { pen = false; continue; } const x = cx + p[0] * R, y = cy - p[1] * R; if (pen) g.lineTo(x, y); else g.moveTo(x, y); pen = true; } }
    g.stroke();
  }
  // the land as one line, traced
  const kl = Math.max(0, Math.min(1, (k - 0.3) / 0.6));
  if (kl > 0) {
    g.globalAlpha = 1; g.strokeStyle = ET_COLORS.ink; g.lineWidth = 1.1 * u;
    const LAND = landPolys();
    const n = Math.round(LAND.length * kl);
    g.beginPath();
    for (let i = 0; i < n; i++) for (const ring of LAND[i]) { let pen = false; for (let j = 0; j < ring.length; j += 2) { const p = ortho(ring[j], ring[j + 1], L0, P0); if (!p) { pen = false; continue; } const x = cx + p[0] * R, y = cy - p[1] * R; if (pen) g.lineTo(x, y); else g.moveTo(x, y); pen = true; } }
    g.stroke();
  }
  // Cluj-Napoca: a small ring at the globe's centre of view
  if (k >= 0.9) { const p = ortho(23.59, 46.77, L0, P0)!; g.globalAlpha = 1; g.lineWidth = 1.4 * u; g.beginPath(); g.arc(cx + p[0] * R, cy - p[1] * R, 4 * u, 0, Math.PI * 2); g.stroke(); }
  g.restore();
}
function drawRing(g: Ctx, steps: StepLike[], cx: number, cy: number, rr: number, tw: number, u: number, k: number) {
  const list = allDays(steps).map((d) => d.day);
  const n = list.length + 1;   // + the 30th: this sheet
  const slots = ringSlots(n, cx, cy, rr, rr);
  const th = tw * (9 / 16), shown = Math.floor(onTwos(k) * n + 1e-6);
  list.forEach((d, i) => { if (i < shown) drawThumb(g, d, slots[i].x, slots[i].y, tw, th, u, 1); });
  // the constellation: each community's days joined by a hand line bowed toward the globe, after the ring is complete
  if (shown >= n && constellation.length) {
    g.save(); g.strokeStyle = ET_COLORS.ink2; g.lineWidth = 0.8 * u; g.globalAlpha = 0.5; g.lineCap = 'round';
    for (const c of constellation) {
      const idx = c.days.map((d) => list.indexOf(d)).filter((i) => i >= 0);
      for (let j = 0; j + 1 < idx.length; j++) {
        const a = slots[idx[j]], b = slots[idx[j + 1]], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        g.beginPath(); g.moveTo(a.x, a.y); g.quadraticCurveTo(cx + (mx - cx) * 0.55, cy + (my - cy) * 0.55, b.x, b.y); g.stroke();
      }
    }
    g.restore();
    list.forEach((d, i) => drawThumb(g, d, slots[i].x, slots[i].y, tw, th, u, 1));
  }
  if (shown >= n) {
    // the 30th: the sheet itself, small
    const s = slots[n - 1], r = { x: s.x - tw / 2, y: s.y - th / 2, w: tw, h: th };
    // No frame here either, the streets straight on the paper
    g.save();
    if (sheet) { const xf = sheetXf(SHEET_BOX, r); g.beginPath(); g.rect(r.x, r.y, r.w, r.h); g.clip(); g.strokeStyle = ET_COLORS.ink2; g.lineWidth = 0.5 * u; g.globalAlpha = 0.7; g.beginPath(); for (const f of sheet) { if (f.k !== 'street' && f.k !== 'water') continue; const p = f.pts; g.moveTo(xf.x(p[0]), xf.y(p[1])); for (let j = 2; j < p.length; j += 2) g.lineTo(xf.x(p[j]), xf.y(p[j + 1])); } g.stroke(); }
    g.restore();
    gridNumber(g, '30', r, th * 1.25, u, 1);
  }
}


// A zone of cream, textured paper that melts into the black towards its edges (a soft elliptical mask, like a
// spotlight, no edge anywhere), the drawing in dark ink and its washes on it
let spotImg: { c: CanvasImageSource; w: number; h: number } | null = null;
const SPOT = { grow: 1.62, growY: 1.75, solid: 0.6 };
function spotOf(w: number, h: number): { c: CanvasImageSource; w: number; h: number } | null {
  if (!canMake()) return null;
  const cw = Math.round(w * SPOT.grow), ch = Math.round(h * SPOT.growY);
  if (spotImg && spotImg.w === cw && spotImg.h === ch) return spotImg;
  const c = canvas(cw, ch), t = c.getContext('2d') as Ctx;
  paper(t, cw, ch);
  t.globalCompositeOperation = 'destination-in';
  t.save(); t.translate(cw / 2, ch / 2); t.scale(cw / 2, ch / 2);
  const gr = t.createRadialGradient(0, 0, 0, 0, 0, 1);
  // a smooth fall-off from the solid middle to nothing at the ellipse's rim (several stops: no visible ring)
  for (let k = 0; k <= 10; k++) { const r = SPOT.solid + (1 - SPOT.solid) * (k / 10), a = 1 - (k / 10); gr.addColorStop(r, `rgba(0,0,0,${(a * a * (3 - 2 * a)).toFixed(3)})`); }
  gr.addColorStop(0, 'rgba(0,0,0,1)');
  t.fillStyle = gr; t.fillRect(-1, -1, 2, 2); t.restore();
  spotImg = { c: c as CanvasImageSource, w: cw, h: ch };
  return spotImg;
}
/** The ground's fibres: the paper tile at a low alpha, fixed (never moving, no flicker). */
function paperFibres(g: Ctx, w: number, h: number) {
  if (!paperTile && canMake()) { const c = canvas(4, 4), t = c.getContext('2d') as Ctx; paper(t, 4, 4); }
  if (!paperTile) return;
  const p = g.createPattern(paperTile, 'repeat'); if (!p) return;
  g.save(); g.globalAlpha = 0.5; g.fillStyle = p; g.fillRect(0, 0, w, h); g.restore();
}
/** No paper patch under a drawing on the white ground (kept as a no-op so the earlier layout is one switch away). */
const SPOT_ON = false;
function drawSpot(g: Ctx, r: Rect, alpha = 1) {
  if (!SPOT_ON) return;
  const s = spotOf(r.w, r.h);
  if (!s) { g.save(); g.globalAlpha = alpha; g.fillStyle = ET_COLORS.paper; g.fillRect(r.x, r.y, r.w, r.h); g.restore(); return; }
  g.save(); g.globalAlpha = alpha; g.drawImage(s.c, r.x + r.w / 2 - s.w / 2, r.y + r.h / 2 - s.h / 2); g.restore();
}
const shift = (r: Rect, dx: number): Rect => ({ x: r.x + dx, y: r.y, w: r.w, h: r.h });

// ---- the city's sheet (the opening, the edge) in a card
function drawSheetIn(g: Ctx, r: Rect, u: number, share = 1, beyond = 0) {
  if (!sheet) { if (sheetFailed) errorNote(g, r, '✕ data/cluj-napoca/z30/sheet.geojson'); return; }
  const xf = sheetXf(SHEET_BOX, r);
  const n = Math.round(sheet.length * share);
  const style: Record<string, [number, number]> = { street: [1.0, 0.75], minor: [0.55, 0.28], water: [1.3, 0.6], boundary: [1.0, 0.6] };
  const pass = (color: string, k0: number) => {
    g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = color;
    for (const k of ['minor', 'street', 'water', 'boundary']) {
      const [lw, a] = style[k];
      g.globalAlpha = a * k0; g.lineWidth = lw * u; g.setLineDash(k === 'boundary' ? [10 * u, 4 * u, 2 * u, 4 * u] : []);
      g.beginPath();
      for (let i = 0; i < n; i++) { const f = sheet![i]; if (f.k !== k) continue; const p = f.pts; g.moveTo(xf.x(p[0]), xf.y(p[1])); for (let j = 2; j < p.length; j += 2) g.lineTo(xf.x(p[j]), xf.y(p[j + 1])); }
      g.stroke();
    }
    g.setLineDash([]);
  };
  g.save(); g.beginPath(); g.rect(r.x, r.y, r.w, r.h); g.clip(); pass(ET_COLORS.ink2, 1); g.restore();
  // the ending: the same streets run on past the paper, in light ink on the black
  if (beyond > 0) { g.save(); g.beginPath(); g.rect(0, 0, 1e5, 1e5); g.rect(r.x, r.y, r.w, r.h); g.clip('evenodd'); pass(ET_DARK.text2, 0.55 * beyond); g.restore(); }
}

/** How many of a drawing's labels a scene shows. */
const LABELS_BY_TIER: Record<string, number> = { short: 1, medium: 2, big: 5, still: 3, page: 3 };   // A big scene keeps its key and both ends of its chart
/** Deterministic. Pure. */
export function pageLayout(region: Rect, boxes: [number, number, number, number][], daysN: number[], _vertical: boolean, numH = 0) {
  const n = boxes.length, gap = Math.min(region.w, region.h) * 0.03;
  const grids: [number, number][] = n <= 1 ? [[1, 1]] : n === 2 ? [[1, 2], [2, 1]] : [[1, n], [n, 1], [2, Math.ceil(n / 2)]];
  const dims = boxes.map((bb) => [Math.max(1e-3, bb[2] - bb[0]) * 1.04, Math.max(1e-3, bb[3] - bb[1]) * 1.04]);
  const fitIn = (rows: number, cols: number) => {
    const cw = (region.w - gap * (cols - 1)) / cols, ch = (region.h - gap * (rows - 1)) / rows - numH;
    return { cw, ch, s: dims.map(([bw, bh]) => Math.min(cw / bw, ch / bh)) };
  };
  let best = grids[0], bestS = -1;
  for (const [rows, cols] of grids) { const f = fitIn(rows, cols), sc = Math.min(...f.s); if (sc > bestS) { bestS = sc; best = [rows, cols]; } }
  const [rows, cols] = best, F = fitIn(rows, cols);
  return boxes.map((bb, i) => {
    const row = Math.floor(i / cols), inRow = row === rows - 1 ? n - row * cols : cols, col = i % cols;
    // the last row's cells centred when it is short (2 + 1)
    const x0 = region.x + (region.w - (inRow * F.cw + gap * (inRow - 1))) / 2 + col * (F.cw + gap);
    const y0 = region.y + row * (F.ch + numH + gap) + numH;
    const s = F.s[i], [bw, bh] = dims[i];
    const cx = x0 + F.cw / 2, cy = y0 + F.ch / 2;
    const rect = { x: cx - (bw * s) / 2, y: cy - (bh * s) / 2, w: bw * s, h: bh * s };
    const cell = { x: x0, y: y0 - numH, w: F.cw, h: F.ch + numH };
    return { rect, cell, cx, cy, turn: 0, day: daysN[i], fit: { s, ox: cx - ((bb[0] + bb[2]) / 2) * s, oy: cy - ((bb[1] + bb[3]) / 2) * s } };
  });
}
/** The frame of a page of days: the words in a NARROW column against their edge (16:9, the side alternating as the
 *  sheets do), the rest of the page for the drawings; on 4:5 / 9:16 the drawings above, the words under them. Pure. */
export function pageSplit(w: number, h: number, format: EtFormat, side: 'L' | 'R'): { S: SplitLayout; region: Rect } {
  const S = splitLayout(w, h, format, side);
  if (S.tall) {
    const tall = format === '9x16', step = h * (tall ? 0.042 : 0.05);
    const region = { x: w * 0.04, y: h * 0.04, w: w * 0.92, h: h * (tall ? 0.56 : 0.6) };
    const top = region.y + region.h + h * (tall ? 0.04 : 0.035);
    return { S: { ...S, text: { ...S.text, rule: [w * 0.12, w * 0.88, top], label: top + step * 0.8, title: top + step * 2.2, key: top + step * 3.5, by: top + step * 4.6 } }, region };
  }
  const m = w * 0.03, cw = w * 0.22, gut = w * 0.025, onRight = side === 'L';
  const x = onRight ? w - m - cw : m, top = h * 0.36;
  const region = { x: onRight ? m : m + cw + gut, y: h * 0.07, w: w - 2 * m - cw - gut, h: h * 0.83 };
  return { S: { ...S, text: { ...S.text, x, align: 'left', maxW: cw, rule: [x, x + cw, top], label: top - h * 0.018, title: top + h * 0.075, key: top + h * 0.15, by: top + h * 0.215 } }, region };
}
// ---- a card: the paper, the drawing (or the city, the globe), the day's number by hand
function drawCard(g: Ctx, et: EndTitle, r: Rect, u: number, pen: number, wash: number, lang: 'en' | 'ro', steps: StepLike[], t: number, still: boolean, moving = false, region?: Rect) {
  drawSpot(g, r);
  if (et.group && et.group.mode === 'over') {
    // The page's days laid one after the other, not aligned, drawn in turn; the day being drawn in full ink, the
    // others at 50 %
    const times = groupTimes(et), per = et.group.per ?? 1, gds = et.group.days;
    const k = still ? gds.length - 1 : Math.max(0, times.findLastIndex((x) => t >= x.pen));
    const tall = region ? region.h > region.w * 0.6 : false;   // 4:5 and 9:16: top to bottom
    const reg = region ?? r;
    const dl = gds.map((gd) => days.get(gd.day)).map((d) => (d && typeof d === 'object' ? d : null));
    const numPx = Math.round(34 * u);
    const lay = pageLayout(reg, dl.map((d) => d?.bb ?? [0, 0, 1, 0.5625]), gds.map((gd) => gd.day), tall, numPx * 1.15);
    for (let j = 0; j <= k; j++) {
      const gd = gds[j], d = dl[j];
      if (!d) continue;
      const L = lay[j], local = t - times[j].pen;
      const pj = gd.per ?? per, pT = Math.min(ET_SLIDE.draw.short, pj * 0.6), wT = Math.min(ET_SLIDE.wash, pj * 0.4);
      const pen = still || j < k ? 1 : Math.min(1, onTwos(Math.max(0, local)) / pT);
      const wash = still || j < k ? 1 : Math.max(0, Math.min(1, (onTwos(local) - pT) / wT));
      const a = j === k ? 1 : 0.5;
      g.save(); g.translate(L.cx, L.cy); g.rotate(L.turn); g.translate(-L.cx, -L.cy);
      const clipR = { x: L.rect.x - 4 * u, y: L.rect.y - 4 * u, w: L.rect.w + 8 * u, h: L.rect.h + 8 * u };
      // The page's cells are large enough for a drawing's first labels, each on its paper plate
      drawDrawing(g, d, clipR, pen, u, a, 1, wash, lang, LABELS_BY_TIER.page, L.fit, [], `page${j}`);
      g.fillStyle = ET_COLORS.ink; g.globalAlpha = a * Math.min(1, pen * 3); g.font = HAND(numPx); g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText(String(gd.day), L.cell.x + 2 * u, L.cell.y);
      g.restore();
      if (pen >= 1) thumbOf(gd.day, d, u);
    }
  } else if (et.group) {
    // a montage (the short cut): the finished drawings cut on the beat, one at a time
    const times = groupTimes(et);
    const k = still ? et.group.days.length - 1 : Math.max(0, times.findLastIndex((x) => t >= x.pen));
    const gd = et.group.days[k], d = days.get(gd.day);
    if (d && typeof d === 'object') { drawDrawing(g, d, r, 1, u, 1, 1, 1, null, 0); thumbOf(gd.day, d, u); }
  } else if (et.day) {
    const d = days.get(et.day);
    if (d && typeof d === 'object') {
      // the day's number is placed first and kept apart from the scene's labels
      g.save(); g.font = HAND(Math.round(54 * u)); const nw = g.measureText(String(et.day)).width; g.restore();
      const numBox = { x: r.x + r.w * 0.04 - 6 * u, y: r.y + r.h * 0.04 - 4 * u, w: nw + 12 * u, h: 54 * u * 1.1 + 8 * u };
      drawDrawing(g, d, r, Math.min(1, pen), u, 1, 1, wash, lang, LABELS_BY_TIER[et.tier], undefined, [numBox]);
      // the bloom runs from the end of the pen to 0.3 s before the scene's end (reduced motion: the leaves at their peak)
      if (d.bloom) { const t0 = ET_SLIDE.slide + ET_SLIDE.draw[et.tier] * 0.6, t1 = Math.max(t0 + 0.5, (steps.find((s) => s.endTitle === et)?.duration ?? t0 + 3) - 0.3); drawBloom(g, d, r, still ? 0.5 : Math.max(0, Math.min(1, (t - t0) / (t1 - t0))), u); }
    }
    // a missing file is said on the settled sheet (not on one sliding: a note that moves is not read)
    else if (d === 'missing' && !moving) errorNote(g, r, `✕ ${et.drawing?.strokes ?? '?'}`);
    else if (d === undefined && et.drawing?.strokes && !moving) errorNote(g, r, `… ${et.drawing.strokes}`);
    if (et.handNumber !== false && pen > 0) {
      g.save(); g.globalAlpha = Math.min(1, pen * 3); g.font = HAND(Math.round(54 * u)); const nw2 = g.measureText(String(et.day)).width;
      paperPlate(g, { x: r.x + r.w * 0.04 - 6 * u, y: r.y + r.h * 0.04 - 4 * u, w: nw2 + 12 * u, h: 54 * u * 1.1 + 8 * u }, u);
      g.fillStyle = ET_COLORS.ink; g.textAlign = 'left'; g.textBaseline = 'top';
      g.fillText(String(et.day), r.x + r.w * 0.04, r.y + r.h * 0.04); g.restore();
    }
    if (d && typeof d === 'object' && pen >= 1) thumbOf(et.day, d, u);   // the ring's thumbnail baked while the scene holds
  } else if (et.act === 'opening') drawSheetIn(g, r, u, easeInOut(pen));
  else if (et.stage === 'edge') drawSheetIn(g, r, u, 1, easeInOut(pen));
  else if (et.stage === 'globe' || et.stage === 'question') {
    const R = r.h * 0.3, cx = r.x + r.w / 2, cy = r.y + r.h / 2, tw = r.w * 0.085;
    const kG = still || et.stage === 'question' ? 1 : Math.min(1, onTwos(Math.max(0, t - ET_SLIDE.slide)) / 1.6);
    const kR = still || et.stage === 'question' ? 1 : Math.max(0, Math.min(1, (onTwos(t) - ET_SLIDE.slide - 0.8) / 1.6));
    drawGlobe(g, cx, cy, R, u, kG);
    drawRing(g, steps, cx, cy, R + tw * 1.05, tw, u, kR);
  }
}

// The leaf-out of three/tree-bloom-layer.ts drawn as vectors with the shader's own formulas: per tree its rosette
// (treeVariety on the OSM node id: size, turn, 3-5 leaves), its life (core/tree-bloom.ts bloomShape: bud, open, ring,
// fold back into the point), each leaf the shader's vesica (two arcs, half length 0.5 radius, half width 0.5 of that,
// centred at half_ along its axis) with its midrib; the angles exactly as the shader's loop. Colours: bloomPalette of
// the day's tree dot.
const BLOOM_TREE = '#2fe08a';
/** The outline of the shader's vesica (half length b, half width w, along +y, centred at the origin), as points. */
function vesicaOutline(b: number, w: number, n = 10): [number, number][] {
  const r = (b * b + w * w) / (2 * w), d = r - w, f0 = Math.atan2(b, d), out: [number, number][] = [];
  for (let k = 0; k <= n; k++) { const f = -f0 + (2 * f0 * k) / n; out.push([-d + r * Math.cos(f), r * Math.sin(f)]); }
  for (let k = 0; k <= n; k++) { const f = f0 - (2 * f0 * k) / n; out.push([d - r * Math.cos(f), r * Math.sin(f)]); }
  return out;
}
function drawBloom(g: Ctx, d: Drawing, box: Rect, k: number, u: number) {
  const b = d.bloom; if (!b || k <= 0) return;
  // stories/01-copacii-cluj.json steps[2].fx.treeOrder: a life of 5.4 s in an 18 s sweep (span 0.3), the first tree's
  // life 8.1 s (firstSlow 1.5, map/tree-order.ts); the shader's life = (k - birth (1 - span)) / (span slow)
  const f = frameOf(d.fh, box), n = b.trees.length, span = 5.4 / 18, firstSlow = 8.1 / 5.4;
  const pal = bloomPalette(BLOOM_TREE) ?? { bud: BLOOM_TREE, leaf: BLOOM_TREE, ring: BLOOM_TREE, core: BLOOM_TREE };
  g.save(); g.beginPath(); g.rect(box.x, box.y, box.w, box.h); g.clip(); g.lineCap = 'round'; g.lineJoin = 'round';
  b.trees.forEach((tr, i) => {
    const birth = n > 1 ? i / (n - 1) : 0, life = Math.min(1, Math.max(0, (k - birth * (1 - span)) / (span * (tr.hero ? firstSlow : 1))));
    if (life <= 0) return;
    const v = treeVariety(tr.id), sh = bloomShape(life, v.size);
    const cx = f.ox + tr.x * f.s, cy = f.oy + tr.y * f.s, dot = b.dot * f.s;
    // shader space -> frame: vP in dots, y up
    const P = (x: number, y: number): [number, number] => [cx + x * dot, cy - y * dot];
    if (sh.ring > 0.01) { g.globalAlpha = 0.35 * sh.ring * 1.6; g.strokeStyle = ET_COLORS.ink2; g.lineWidth = 0.8 * u; g.beginPath(); g.arc(cx, cy, dot * sh.ringRadius, 0, Math.PI * 2); g.stroke(); }
    if (sh.leaves > 0.01) {
      const radius = sh.radius, half = 0.5 * radius, width = 0.5 * half, nL = v.leaves, turn = v.turn + sh.turn;
      const shape = vesicaOutline(half, width);
      for (let j = 0; j < nL; j++) {
        const a = turn + (j * 2 * Math.PI) / nL * (0.25 + 0.75 * sh.leaves) + 0.18 * Math.sin(v.turn * 7 + j * 2.3);
        const ca = Math.cos(a), sa = Math.sin(a);
        // q = R(a) vP, the leaf at q.y - half: vP = R(-a) (q + (0, half))
        const toP = (qx: number, qy: number) => P(ca * qx + sa * (qy + half), -sa * qx + ca * (qy + half));
        g.beginPath(); shape.forEach(([x, y], m) => { const [px, py] = toP(x, y); if (m) g.lineTo(px, py); else g.moveTo(px, py); }); g.closePath();
        g.globalAlpha = 0.55 * sh.leaves; g.fillStyle = pal.leaf; g.fill();
        g.globalAlpha = Math.min(1, 0.4 + sh.leaves); g.strokeStyle = ET_COLORS.ink; g.lineWidth = 1.1 * u; g.stroke();
        // the midrib, along the axis, inside the leaf (the shader's: to 0.55 of the half length from the leaf's middle out)
        const [r0x, r0y] = toP(0, -half * 0.55), [r1x, r1y] = toP(0, half * 0.55);
        g.lineWidth = 0.7 * u; g.beginPath(); g.moveTo(r0x, r0y); g.lineTo(r1x, r1y); g.stroke();
      }
    }
    // the bud, then the dot the leaves fold back into (the shader's round shape where leaves = 0)
    const rr = sh.leaves < 0.99 ? sh.radius * (1 - sh.leaves) : 0;
    if (rr > 0) { g.globalAlpha = Math.max(0.25, sh.glow); g.fillStyle = sh.leaves > 0 ? pal.leaf : pal.bud; g.beginPath(); g.arc(cx, cy, Math.max(1, dot * rr * 0.5), 0, Math.PI * 2); g.fill(); }
  });
  g.restore();
}

// ---- the words, light on the black, on a ruler line
function drawWords(g: Ctx, S: SplitLayout, et: EndTitle, lang: 'en' | 'ro', alpha: number, rise: number, ruleShare: number, rowsAlpha?: number[]) {
  if (alpha <= 0.002 && ruleShare <= 0) return;
  const u = S.u, T = S.text, dy = rise * u, fs = S.tall ? (S.fs ?? 0.9) : 1;
  g.save();
  g.strokeStyle = ET_DARK.rule; g.lineWidth = 1 * u; g.globalAlpha = 0.8;
  const [x0, x1, ry] = T.rule, len = (x1 - x0) * ruleShare;
  g.beginPath(); if (T.align === 'right') { g.moveTo(x1, ry); g.lineTo(x1 - len, ry); } else if (T.align === 'center') { g.moveTo((x0 + x1) / 2 - len / 2, ry); g.lineTo((x0 + x1) / 2 + len / 2, ry); } else { g.moveTo(x0, ry); g.lineTo(x0 + len, ry); } g.stroke();
  g.textAlign = T.align; g.textBaseline = 'alphabetic';
  const caps = (t: string, px: number, y: number, a: number) => { g.globalAlpha = a; (g as CanvasRenderingContext2D).letterSpacing = `${(2 * u).toFixed(1)}px`; g.fillStyle = ET_DARK.text2; g.font = SANS(Math.round(Math.max(16 * u, px))); g.fillText(t.toUpperCase(), T.x, y); (g as CanvasRenderingContext2D).letterSpacing = '0px'; };
  const hand = (t: string, px: number, y: number, a: number, color: string = ET_DARK.text) => { const lines = wrapHand(g, t, Math.round(px), T.maxW); g.globalAlpha = a; g.fillStyle = color; lines.forEach((ln, k) => { g.font = HAND(Math.round(px)); g.fillText(ln, T.x, y + k * px * 1.05); }); return y + (lines.length - 1) * px * 1.05; };
  const phrase = et.phrase?.[lang];
  if (et.group) {
    // a group: the label of the days once, then per day its choice by hand and, small, the day
    if (et.group.mode === 'montage') { caps(et.box?.label[lang] ?? '', 24 * u * fs, T.title + dy, alpha); g.restore(); return; }
    // One box, the day being drawn (its choice, the day), the boxes crossfading 0.3 s
    et.group.days.forEach((d: GroupDay, k: number) => {
      const a = Math.min(alpha, rowsAlpha?.[k] ?? 0);
      if (a <= 0.002) return;
      let y = T.title + dy;
      if (d.title?.[lang]) y = hand(d.title[lang], 54 * u * fs, y, a);
      caps(d.label[lang], 18 * u * fs, y + 34 * u * fs, a);
    });
  } else if (et.box) {
    // The day's choice first (by hand), the figure on the big scenes, then small the day and its theme
    const b = boxLines(et, lang)!;
    let y = T.title + dy;
    if (b.title) y = hand(b.title, 54 * u * fs, y, alpha);
    if (b.key) y = hand(b.key, 36 * u * fs, y + 46 * u * fs, alpha, ET_DARK.text2);
    caps(b.label, 18 * u * fs, y + 34 * u * fs, alpha);
  } else if (phrase) {
    const px = Math.round((S.tall ? 46 : 50) * u), lines = wrapHand(g, phrase, px, T.maxW);
    g.globalAlpha = alpha; g.fillStyle = ET_DARK.text;
    lines.forEach((ln, j) => { g.font = HAND(px); g.fillText(ln, T.x, T.title + dy + j * px * 1.08); });
  }
  g.restore();
}

// ---- the climax (and the cover): every day's drawing together on the white sheet, in a grid
function gridNumber(g: Ctx, n: string, r: Rect, th: number, u: number, k: number) {
  g.save(); g.globalAlpha = k; const px = Math.round(Math.max(16 * u, th * 0.24)); g.font = HAND(px); const nw = g.measureText(n).width;
  paperPlate(g, { x: r.x + r.w * 0.06 - 3 * u, y: r.y + r.h * 0.04 - 2 * u, w: nw + 6 * u, h: px * 1.05 + 4 * u }, u);
  g.fillStyle = ET_COLORS.ink; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText(n, r.x + r.w * 0.06, r.y + r.h * 0.04); g.restore();
}
function drawGrid(g: Ctx, w: number, h: number, format: EtFormat, steps: StepLike[], t: number, still: boolean, u: number, room = 0, lang: 'en' | 'ro' = 'en') {
  const list = allDays(steps);
  const cols = format === '9x16' ? 4 : format === '4x5' ? 5 : 6, rows = Math.ceil((list.length + 1) / cols);
  const top = h * (format === '9x16' ? 0.1 : 0.06), bottom = h * ((format === '9x16' ? 0.8 : format === '4x5' ? 0.82 : 0.86) - room);   // 4:5: room for the title at 85-87 %
  const cellW = (w * 0.94) / cols, cellH = Math.min((bottom - top) / rows, cellW * 9 / 16 * 1.25);
  const tw = Math.min(cellW * 0.86, cellH / 1.25 * 16 / 9), th = tw * 9 / 16;
  const x0 = (w - cellW * cols) / 2, y0 = top + ((bottom - top) - cellH * rows) / 2;
  list.forEach((et, i) => {
    const k = still ? 1 : Math.max(0, Math.min(1, (onTwos(t) - i * 0.02) / 0.35));
    if (k <= 0) return;
    const cx = x0 + (i % cols + 0.5) * cellW, cy = y0 + (Math.floor(i / cols) + 0.5) * cellH, r = { x: cx - tw / 2, y: cy - th / 2 + (1 - k) * 10 * u, w: tw, h: th };
    drawSpot(g, r, k);
    const d = days.get(et.day!);
    if (d && typeof d === 'object') { const tb = thumbOf(et.day!, d, u); g.save(); g.globalAlpha = k; g.drawImage(tb.img, tb.sx, tb.sy, tb.sw, tb.sh, r.x, r.y, r.w, r.h); g.restore(); }
    gridNumber(g, String(et.day), r, th, u, k);
  });
  const i = list.length, k = still ? 1 : Math.max(0, Math.min(1, (onTwos(t) - i * 0.02) / 0.35));
  const title = steps.find((s) => s.endTitle?.act === 'cover')?.endTitle?.phrase;
  if (k > 0 && i < cols * rows) {
    const cx = x0 + (i % cols + 0.5) * cellW, cy = y0 + (Math.floor(i / cols) + 0.5) * cellH, r = { x: cx - tw / 2, y: cy - th / 2 + (1 - k) * 10 * u, w: tw, h: th };
    g.save(); g.globalAlpha = k; drawSheetIn(g, { x: r.x + r.w * 0.08, y: r.y + r.h * 0.04, w: r.w * 0.84, h: r.h * 0.7 }, u * 0.5);
    // the title at the type floor (R4: 16 px at 1080), wrapped in the cell, under the streets
    if (title) { const px = Math.round(Math.max(16 * u, th * 0.16)), ls = wrapHand(g, title[lang], px, r.w * 0.98); g.fillStyle = ET_DARK.text; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; ls.forEach((ln, j) => { g.font = HAND(px); g.fillText(ln, r.x + r.w / 2, r.y + r.h * 0.74 + (j + 1) * px * 1.02); }); }
    g.restore();
    gridNumber(g, '30', r, th, u, k);
  }
}

const SOURCES = { en: 'Data: OpenStreetMap contributors (ODbL) · Natural Earth · each day’s sources as posted', ro: 'Date: contribuitorii OpenStreetMap (ODbL) · Natural Earth · sursele fiecărei zile, ca la postare' };
function drawSources(g: Ctx, w: number, S: SplitLayout, lang: 'en' | 'ro') {
  g.save(); g.globalAlpha = 0.85; g.fillStyle = ET_DARK.text2; g.font = SANS(Math.round(16 * S.u), 400); g.textAlign = 'center'; g.textBaseline = 'bottom';
  g.fillText(SOURCES[lang], w / 2, S.foot - 4 * S.u); g.restore();
}

/** The whole frame of the end titles at the clip's `time` (seconds). `still` = reduced motion: every scene drawn
 *  finished and coloured, nothing moves. */
/** On 4:5 and 9:16 the group (the drawing and its words) CENTRED between the top and the sources' row, the drawing as
 *  wide as the frame allows, the gap between them small. `textH`: the words' height from their rule. Pure. */
export const tallFs = (format: EtFormat) => (format === '9x16' ? 1.15 : 0.95);
/** The tall formats' bottom for the words: on 9:16 above the platform's safe zone (the lowest 21 %), on 4:5 above
 *  the sources' row. */
export const tallBottom = (S: SplitLayout, h: number, format: EtFormat) => (format === '9x16' ? h * 0.79 : Math.min(S.foot - 28 * S.u, h * 0.885));
export function centreTall(S: SplitLayout, w: number, h: number, textH: number, format: EtFormat = '4x5'): SplitLayout {
  // The words low, over the safe zone; the drawing as wide as the frame, centred in the room above
  const gap = h * 0.025, top = h * 0.045, rt = tallBottom(S, h, format) - textH, room = rt - gap - top;
  let cw = w * 0.96, ch = cw * 9 / 16;
  if (ch > room) { ch = Math.max(h * 0.2, room); cw = ch * 16 / 9; }
  const y0 = top + Math.max(0, (room - ch) / 2), d = rt - S.text.rule[2];
  return { ...S, fs: tallFs(format), card: { x: (w - cw) / 2, y: y0, w: cw, h: ch }, text: { ...S.text, rule: [S.text.rule[0], S.text.rule[1], rt], label: S.text.label + d, title: S.text.title + d, key: S.text.key + d, by: S.text.by + d } };
}
/** The height of a box's words as drawWords lays them (its note wrapped, the figure, the day). */
function wordsH(g: Ctx, S: SplitLayout, title: string | null, key: string | null): number {
  const u = S.u, fs = S.tall ? (S.fs ?? 0.9) : 1;
  let y = S.text.title - S.text.rule[2];
  if (title) y += (wrapHand(g, title, Math.round(54 * u * fs), S.text.maxW).length - 1) * 54 * u * fs * 1.05;
  if (key) y += 46 * u * fs + (wrapHand(g, key, Math.round(36 * u * fs), S.text.maxW).length - 1) * 36 * u * fs * 1.05;
  return y + 34 * u * fs + 10 * u;
}
const SERIES = '#30DayMapChallenge 2026';
// The row under the title is out; Natural Earth is credited in the pages' "Data:" line (SOURCES)
const PEN_CREDIT = { en: '', ro: '' };
/** The pen end card's layout: the ring of the 30 days on an ellipse round the globe; no text on the globe but
 *  "Cluj-Napoca"; the communities in their own row under the ring; the words under them; the whole group centred
 *  vertically. Pure (`measure` gives a text's width at a size): the collision test lays it out in every format. */
export type PenText = { kind: 'title' | 'credit' | 'comm' | 'words' | 'cluj'; rows: string[]; x: number; y: number; w: number; h: number; px: number; align: 'left' | 'center' | 'right'; day?: number };
export function penCardLayout(w: number, h: number, format: EtFormat, u: number, comms: string[], words: string, credit: string, measure: (t: string, px: number, face: 'sans' | 'hand') => number) {
  const tall = format !== '16x9';
  const P = format === '16x9' ? { rx: 0.38 * w, ry: 0.27 * h, bw: 0.05 * w } : format === '4x5' ? { rx: 0.37 * w, ry: 0.27 * h, bw: 0.08 * w } : { rx: 0.37 * w, ry: 0.25 * h, bw: 0.09 * w };
  const n = 30;
  const perim = Math.PI * (3 * (P.rx + P.ry) - Math.sqrt((3 * P.rx + P.ry) * (P.rx + 3 * P.ry)));
  // the boxes no wider than the step along the ring allows (with a gap)
  P.bw = Math.min(P.bw, (perim / n) * 0.8);
  const bh = P.bw * 0.625;
  const wrap = (text: string, maxW: number, px: number, face: 'sans' | 'hand') => text.split(' ').reduce<string[]>((rows, wd) => { const last = rows[rows.length - 1]; if (last !== undefined && measure(`${last} ${wd}`, px, face) <= maxW) rows[rows.length - 1] = `${last} ${wd}`; else rows.push(wd); return rows; }, []);
  // relative to the ring's centre (0, 0) first, then the whole group moved to the middle of the frame
  const boxes: { day: number; x: number; y: number; w: number; h: number; depth: number }[] = [];
  const texts: PenText[] = [];
  // equal steps ALONG the ellipse (equal angles crowd its sides): the angles at every perim / n of arc length
  const arcs: number[] = [];
  { const N = 720; let acc = 0, prev = [0, P.ry]; const len: [number, number][] = [];
    for (let j = 0; j <= N; j++) { const a = Math.PI / 2 - (j / N) * Math.PI * 2, q = [Math.cos(a) * P.rx, Math.sin(a) * P.ry]; acc += Math.hypot(q[0] - prev[0], q[1] - prev[1]); prev = q; len.push([a, acc]); }
    const total = acc; let j = 0;
    for (let i = 0; i < n; i++) { const want = (i / n) * total; while (j < len.length - 1 && len[j][1] < want) j++; arcs.push(len[j][0]); } }
  for (let i = 0; i < n; i++) { const a = arcs[(i + 1) % n]; boxes.push({ day: i + 1, x: Math.cos(a) * P.rx, y: Math.sin(a) * P.ry, w: P.bw, h: bh, depth: Math.sin(a) }); }
  const R = Math.min(P.ry - bh * 0.75, P.rx - P.bw * 0.75) * 0.86;
  const ringTop = Math.min(...boxes.map((b) => b.y - b.h / 2), ...texts.map((t) => t.y)), ringBot = Math.max(...boxes.map((b) => b.y + b.h / 2), ...texts.map((t) => t.y + t.h));
  // above: the series' title and the credit; below: the communities' row, then the words
  const tpx = Math.round((tall ? 30 : 28) * u), cpx = Math.round(16 * u), gap = 18 * u;
  // No credit row under the title by default (Natural Earth stays in the pages' "Data:" line)
  const credRows = credit ? wrap(credit, w * 0.86, cpx, 'sans') : [];
  const credH = credRows.length * cpx * 1.25;
  const titleY = ringTop - gap - (credRows.length ? credH + 14 * u : 0) - tpx;
  texts.push({ kind: 'title', rows: [SERIES], x: -w * 0.4, y: titleY, w: w * 0.8, h: tpx * 1.1, px: tpx, align: 'center' });
  if (credRows.length) texts.push({ kind: 'credit', rows: credRows, x: -w * 0.43, y: titleY + tpx * 1.1 + 10 * u, w: w * 0.86, h: credH, px: cpx, align: 'center' });
  const mpx = Math.round(19 * u), commRows = wrap(comms.join('  ·  '), w * 0.88, mpx, 'hand');
  const commH = commRows.length * mpx * 1.3, commY = ringBot + gap;
  if (comms.length) texts.push({ kind: 'comm', rows: commRows, x: -w * 0.44, y: commY, w: w * 0.88, h: commH, px: mpx, align: 'center' });
  const wpx = Math.round((tall ? 46 : 48) * u), wRows = wrap(words, w * 0.86, wpx, 'hand'), wH = wRows.length * wpx * 1.08;
  const wordsY = (comms.length ? commY + commH : ringBot) + gap * 1.2;
  texts.push({ kind: 'words', rows: wRows, x: -w * 0.43, y: wordsY, w: w * 0.86, h: wH, px: wpx, align: 'center' });
  // the group centred between the top and the format's foot (9:16: over the platform's lowest 19 %, R3)
  const foot = format === '9x16' ? h * 0.8 : h * 0.97;
  const top = titleY, bottom = wordsY + wH, dy = h * 0.03 + Math.max(0, (foot - h * 0.03 - (bottom - top)) / 2) - top;
  const cx = w / 2, cy = dy;
  for (const b of boxes) { b.x += cx; b.y += cy; }
  for (const tx of texts) { tx.x += cx; tx.y += cy; }
  return { cx, cy, R, boxes, texts };
}
const penMeasure = (g: Ctx) => (t: string, px: number, face: 'sans' | 'hand') => { g.font = face === 'sans' ? SANS(px, 500) : HAND(px); return g.measureText(t).width; };
/** The final's layout is the same on every step of the ending (the thanks and the question): laid out once on the
 *  TALLEST of the ending's words, so the globe, the ring and the title never move; the words change in place, centred
 *  in that one zone, cross-faded. Pure: the test lays it out for each step. */
export function penFinalLayout(w: number, h: number, format: EtFormat, u: number, comms: string[], words: string, allWords: string[], credit: string, measure: (t: string, px: number, face: 'sans' | 'hand') => number) {
  const lay = (t: string) => penCardLayout(w, h, format, u, comms, t, credit, measure);
  const cands = [...new Set([words, ...allWords].filter((x) => x !== undefined))];
  const hOf = (L: ReturnType<typeof penCardLayout>) => L.texts.find((t) => t.kind === 'words')?.h ?? 0;
  const tall = cands.map(lay).reduce((a, b) => (hOf(b) > hOf(a) ? b : a));
  const own = lay(words).texts.find((t) => t.kind === 'words'), zone = tall.texts.find((t) => t.kind === 'words');
  if (own && zone) { const i = tall.texts.indexOf(zone); tall.texts[i] = { ...own, x: zone.x, w: zone.w, y: zone.y + (zone.h - own.h) / 2 }; }
  return tall;
}
function drawPenEndCard(g: Ctx, w: number, h: number, format: EtFormat, steps: StepLike[], _t: number, lang: 'en' | 'ro', words: string, k: number, u: number, prevWords: string | null = null, wordsMix = 1) {
  if (k <= 0.002) return;
  // MapLibre and Three.js first (the map and the 3D of every day), then the communities of the days' published credits
  const comms = ['MapLibre', 'Three.js', ...constellation.map((c) => COMMUNITIES.find((m) => m.id === c.id)?.[lang]).filter((x): x is string => !!x)];
  g.save();
  const endWords = steps.filter((st) => st.endTitle && (st.endTitle.stage === 'globe' || st.endTitle.stage === 'question')).map((st) => st.endTitle!.phrase?.[lang] ?? '');
  const L = penFinalLayout(w, h, format, u, comms, words, endWords, PEN_CREDIT[lang], penMeasure(g));
  // the previous step's words, fading out in the same zone (R6-9: the text changes in place)
  const prevL = prevWords !== null && wordsMix < 1 ? penFinalLayout(w, h, format, u, comms, prevWords, endWords, PEN_CREDIT[lang], penMeasure(g)).texts.find((t) => t.kind === 'words') : undefined;
  g.globalAlpha = k;
  const { cx, cy, R } = L;
  // ink stars, fixed, clear of the globe, the boxes and every text
  const clear = (x: number, y: number) => Math.hypot(x - cx, y - cy) > R * 1.08 && !L.boxes.some((b) => Math.abs(x - b.x) < b.w * 0.6 && Math.abs(y - b.y) < b.h * 0.6) && !L.texts.some((t) => x > t.x - 6 * u && x < t.x + t.w + 6 * u && y > t.y - 6 * u && y < t.y + t.h + 6 * u);
  g.fillStyle = ET_COLORS.ink2; g.strokeStyle = ET_COLORS.ink2;
  for (let i = 0; i < 160; i++) {
    const hx = ((Math.sin((i + 1) * 12.9898) * 43758.5453) % 1 + 1) % 1, hy = ((Math.sin((i + 1) * 78.233) * 43758.5453) % 1 + 1) % 1;
    const x = w * (0.03 + 0.94 * hx), y = h * (0.04 + 0.92 * hy);
    if (!clear(x, y)) continue;
    g.globalAlpha = k * 0.5;
    if (i % 9 === 0) { const s = 4 * u; g.lineWidth = 0.9 * u; g.beginPath(); for (let a = 0; a < 3; a++) { const an = (a * Math.PI) / 3; g.moveTo(x - Math.cos(an) * s, y - Math.sin(an) * s); g.lineTo(x + Math.cos(an) * s, y + Math.sin(an) * s); } g.stroke(); }
    else { g.beginPath(); g.arc(x, y, (0.7 + (i % 3) * 0.35) * u, 0, Math.PI * 2); g.fill(); }
  }
  g.globalAlpha = k;
  drawGlobe(g, cx, cy, R, u, 1);
  { const p = ortho(23.59, 46.77, 23.6, 38)!, x = cx + p[0] * R, y = cy - p[1] * R, px = Math.round(Math.max(18 * u, R * 0.075)); g.font = HAND(px); const tw = g.measureText('Cluj-Napoca').width; paperPlate(g, { x: x + 8 * u, y: y - px * 0.65, w: tw + 10 * u, h: px * 1.3 }, u); g.fillStyle = ET_COLORS.ink; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('Cluj-Napoca', x + 13 * u, y); }
  for (const b of [...L.boxes].sort((p, q) => p.depth - q.depth)) {
    const x = b.x - b.w / 2, y = b.y - b.h / 2;
    g.save(); g.fillStyle = ET_DARK.ground; g.fillRect(x, y, b.w, b.h);
    const d = days.get(b.day);
    if (d && typeof d === 'object') { const tb = thumbOf(b.day, d, u); const s = Math.min(b.w / tb.sw, b.h / tb.sh); g.drawImage(tb.img, tb.sx, tb.sy, tb.sw, tb.sh, b.x - (tb.sw * s) / 2, b.y - (tb.sh * s) / 2, tb.sw * s, tb.sh * s); }
    else if (b.day === ownDay) drawSheetIn(g, { x: x + b.w * 0.06, y: y + b.h * 0.06, w: b.w * 0.88, h: b.h * 0.88 }, u * 0.5);
    g.strokeStyle = b.day === ownDay ? ET_COLORS.ink : ET_COLORS.ink2; g.lineWidth = (b.day === ownDay ? 1.8 : 1) * u; g.strokeRect(x, y, b.w, b.h);
    g.restore();
    gridNumber(g, String(b.day), { x, y, w: b.w, h: b.h }, b.h, u, k);
  }
  for (const tx of L.texts) {
    g.textBaseline = 'top';
    const ax = tx.align === 'left' ? tx.x : tx.align === 'right' ? tx.x + tx.w : tx.x + tx.w / 2;
    g.textAlign = tx.align;
    if (tx.kind === 'title') { g.fillStyle = ET_DARK.text; (g as CanvasRenderingContext2D).letterSpacing = `${(3 * u).toFixed(1)}px`; g.font = SANS(tx.px); g.fillText(tx.rows[0], ax, tx.y); (g as CanvasRenderingContext2D).letterSpacing = '0px'; continue; }
    const face = tx.kind === 'credit' ? SANS(tx.px, 400) : HAND(tx.px);
    g.fillStyle = tx.kind === 'comm' ? '#a4481a' : tx.kind === 'credit' ? ET_DARK.text2 : ET_DARK.text;
    const lhx = tx.kind === 'words' ? 1.08 : tx.kind === 'comm' ? 1.3 : tx.kind === 'credit' ? 1.25 : 1.18;
    if (tx.kind === 'words') {
      const a0 = g.globalAlpha;
      if (prevL) { g.globalAlpha = a0 * (1 - wordsMix); prevL.rows.forEach((r, j) => { g.font = face; g.fillText(r, ax, prevL.y + j * prevL.px * lhx); }); }
      g.globalAlpha = a0 * wordsMix; tx.rows.forEach((r, j) => { g.font = face; g.fillText(r, ax, tx.y + j * tx.px * lhx); }); g.globalAlpha = a0;
      continue;
    }
    tx.rows.forEach((r, j) => { g.font = face; g.fillText(r, ax, tx.y + j * tx.px * lhx); });
  }
  g.restore();
}

export const END_CARD_FADE = 0.9;
export function drawEndTitles(g: Ctx, w: number, h: number, format: EtFormat, steps: StepLike[], time: number, lang: 'en' | 'ro', still = false, day = 0) {
  ownDay = day;
  const { i, u: t } = sceneAt(steps, time);
  const et = steps[i]?.endTitle;
  // A constant white paper ground (its fibres fixed), the drawing straight on it
  g.fillStyle = ET_DARK.ground; g.fillRect(0, 0, w, h); paperFibres(g, w, h);
  if (!et) return;
  const dur = steps[i].duration, side = sideOf(steps, i), u0 = splitLayout(w, h, format, side);
  let S = u0;
  const u = S.u;
  if (S.tall && et.box && !et.group && et.day) { const b = boxLines(et, lang), Sf = { ...S, fs: tallFs(format) }; S = centreTall(S, w, h, wordsH(g, Sf, b?.title ?? null, b?.key ?? null), format); }
  const prev = steps[i - 1]?.endTitle, prevCard = isCard(prev);
  // the sheet before slides out to the left while this one comes in from the right (every format, ease-in-out)
  const exitOld = (k: number) => {
    if (!prevCard || k >= 1) return;
    const pS = splitLayout(w, h, format, sideOf(steps, i - 1));
    const pR = prev!.group?.mode === 'over' ? pageSplit(w, h, format, sideOf(steps, i - 1)).region : undefined;
    drawCard(g, prev!, shift(pS.card, -k * w), u, 1, 1, lang, steps, 99, true, true, pR ? shift(pR, -k * w) : undefined);
  };
  if (et.act === 'cover' || et.act === 'climax') {
    const climaxPhrase = et.act === 'climax' && et.phrase ? et.phrase[lang] : null;
    drawGrid(g, w, h, format, steps, et.act === 'cover' ? 99 : t, still || et.act === 'cover', u, climaxPhrase ? (format === '9x16' ? 0.12 : 0.17) : 0, lang);
    if (climaxPhrase) {
      const a = still ? 1 : Math.max(0, Math.min(1, (t - 0.9) / 0.4));
      const px = Math.round((format === '16x9' ? 54 : 46) * u), lines = climaxPhrase.split('\n').flatMap((p) => wrapHand(g, p, px, w * 0.86));
      const y0 = h * (format === '9x16' ? 0.72 : 0.74);
      g.save(); g.globalAlpha = a; g.fillStyle = ET_DARK.text; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      lines.forEach((ln, k) => { g.font = HAND(px); g.fillText(ln, w / 2, y0 + (k + 1) * px * 1.1); });
      g.restore();
    }
    if (et.act === 'cover' && et.phrase) { g.save(); g.fillStyle = ET_DARK.text; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = HAND(fitFont(g, et.phrase[lang], HAND, 64 * u, w * 0.9)); g.fillText(et.phrase[lang], w / 2, h * (format === '9x16' ? 0.86 : format === '4x5' ? 0.885 : 0.94)); g.restore(); }
    if (et.act === 'climax') exitOld(still ? 1 : easeInOut(t / ET_SLIDE.slide));
    return;
  }
  if (et.stage === 'act') {
    exitOld(still ? 1 : easeInOut(t / ET_SLIDE.slide));
    const a = still ? 1 : Math.min(1, Math.max(0, (t - 0.15) / 0.3), Math.max(0, (dur - t) / 0.25));
    if (et.act === 'ending') {
      const text = et.phrase?.[lang] ?? '', px = Math.round((format === '16x9' ? 76 : 64) * u), lines = wrapHand(g, text, px, w * 0.84);
      g.save(); g.globalAlpha = a; g.fillStyle = ET_DARK.text; g.textAlign = 'center'; g.textBaseline = 'middle';
      lines.forEach((ln, k) => { g.font = HAND(px); g.fillText(ln, w / 2, h / 2 + (k - (lines.length - 1) / 2) * px * 1.1); });
      g.restore();
      return;
    }
    g.save(); g.globalAlpha = a; g.fillStyle = ET_DARK.text; g.textAlign = 'center'; g.textBaseline = 'middle';
    (g as CanvasRenderingContext2D).letterSpacing = `${(3 * u).toFixed(1)}px`;
    g.font = SANS(fitFont(g, (et.phrase?.[lang] ?? '').toUpperCase(), SANS, 30 * u, w * 0.86)); g.fillText((et.phrase?.[lang] ?? '').toUpperCase(), w / 2, h / 2);
    (g as CanvasRenderingContext2D).letterSpacing = '0px'; g.restore();
    return;
  }
  if (et.stage === 'globe' || et.stage === 'question') {
    const fromPaper = et.stage === 'globe' || prev?.stage !== 'globe';
    const k = still || !fromPaper ? 1 : Math.max(0, Math.min(1, t / END_CARD_FADE));
    if (et.stage === 'globe') exitOld(still ? 1 : easeInOut(Math.min(1, t / ET_SLIDE.slide)));
    // R6-9: from the thanks to the question the card stays; only the words cross-fade in place (0.5 s)
    const swap = et.stage === 'question' && prev?.stage === 'globe';
    const mix = swap && !still ? Math.min(1, t / 0.5) : 1;
    drawPenEndCard(g, w, h, format, steps, t, lang, et.phrase?.[lang] ?? '', k, u, swap ? (prev?.phrase?.[lang] ?? null) : null, mix);
    return;
  }
  if (et.act === 'opening') {
    // The city traced in the middle of the frame, the question centred under it, in full ink
    let card = { ...S.card, x: (w - S.card.w) / 2 };
    let qTall: number | null = null;
    if (S.tall) {
      // R3-12: the city and its words centred between the top and the sources, the drawing wider
      const qpx = Math.round(58 * u), qn = wrapHand(g, et.phrase?.[lang] ?? '', qpx, w * 0.86).length;
      const cw = w * 0.96, ch = cw * 9 / 16, top = h * 0.045;
      qTall = tallBottom(S, h, format) - qn * qpx * 1.08;
      const room = qTall - h * 0.03 - top;
      card = { x: (w - cw) / 2, y: top + Math.max(0, (room - ch) / 2), w: cw, h: ch };
    }
    const ph = slidePhase(et, dur, t, prevCard, still);
    exitOld(ph.exit);
    drawCard(g, et, shift(card, (1 - ph.enter) * w), u, ph.pen, ph.wash, lang, steps, t, still, ph.moving);
    const q = et.phrase?.[lang] ?? '';
    const a = still ? 1 : Math.max(0, Math.min(1, (t - 0.15) / 0.3));
    const px = Math.round((S.tall ? 58 : 64) * u), lines = wrapHand(g, q, px, w * 0.86);
    const y0 = qTall !== null ? qTall - Math.round(58 * u) * 0.25 : card.y + card.h + 0.085 * h;
    g.save(); g.globalAlpha = a; g.fillStyle = ET_DARK.text; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    lines.forEach((ln, k) => { g.font = HAND(px); g.fillText(ln, w / 2, y0 + k * px * 1.08); });
    g.restore();
    drawSources(g, w, S, lang);
    return;
  }
  // a sheet: the day, the opening's city, the ending's edge and globe
  // a sheet that comes in on a plain cut (the short cut's globe) stands drawn at once, its words read from the start
  const ph = slidePhase(et, dur, t, prevCard, still || et.transitionIn.type === 'cut');
  exitOld(ph.exit);
  // a page of days: on 16:9 the sheet's half; on 4:5 / 9:16 from the top to above the words
  let page = et.group?.mode === 'over' ? pageSplit(w, h, format, side) : null;
  if (page && page.S.tall) {
    // R3-12: the drawings and the words centred between the top and the sources (the longest note of the page)
    const P = { ...page, S: { ...page.S, fs: tallFs(format) } }, tH = Math.max(...(et.group?.days ?? []).map((d) => wordsH(g, P.S, d.title?.[lang] ?? null, null)));
    // R3-13 / R3-15: the words low over the safe zone, the drawings in all the room above
    const gap = h * 0.025, top = h * 0.04, rt = tallBottom(P.S, h, format) - tH;
    const rh = rt - gap - top, y0 = top, d = rt - P.S.text.rule[2];
    page = { region: { ...P.region, y: y0, h: rh }, S: { ...P.S, text: { ...P.S.text, rule: [P.S.text.rule[0], P.S.text.rule[1], rt], label: P.S.text.label + d, title: P.S.text.title + d, key: P.S.text.key + d, by: P.S.text.by + d } } };
  }
  const pageR = page?.region;
  drawCard(g, et, shift(S.card, (1 - ph.enter) * w), u, ph.pen, ph.wash, lang, steps, t, still, ph.moving, pageR ? shift(pageR, (1 - ph.enter) * w) : undefined);
  // a group's boxes: each in over 0.3 s at its day's words, out over 0.3 s as the next day's come in (one on screen)
  const gT = et.group ? groupTimes(et) : [];
  const rows = et.group ? gT.map((x, k) => {
    if (still) return k === gT.length - 1 ? 1 : 0;
    const inA = Math.max(0, Math.min(1, (t - x.text) / 0.3));
    const next = gT[k + 1]?.text;
    const outA = next === undefined ? 1 : Math.max(0, Math.min(1, 1 - (t - next) / 0.3));
    return Math.min(inA, outA);
  }) : undefined;
  const textA = et.group ? (still ? 1 : Math.min(Math.max(0, Math.min(1, (t - (groupTimes(et)[0]?.text ?? 0)) / ET_SLIDE.textIn)), Math.max(0, Math.min(1, (dur - t) / ET_SLIDE.textOut)))) : ph.text;
  drawWords(g, page?.S ?? S, et, lang, textA, et.group ? 0 : ph.rise, still ? 1 : Math.min(1, (et.group ? 1 : ph.pen) * 1.2), rows);
  drawSources(g, w, S, lang);
}
