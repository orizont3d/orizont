// ONE big filled green heart for OpenStreetMap (the mapped green areas, no request needed) and, beside it, a NEUTRAL
// counter for the data requests (no symbol for the institutions: plain type in the text's gray). The heart is a
// symbol, not a measure. It beats once (1 -> 1.06 -> 1 over 0.6 s) after it fades in; still under reduced motion.
// Every figure from a {layer.key} placeholder; a figure left unread hides the card (null over wrong).
import { fillNumbers, type Manifest } from '@orizont3d/data/manifest';
import { safeInsets, type Format } from '../core/series-cards';
import type { Lang } from '../core/types';
import type { CardColors } from './draw-cards';
import type { Ctx } from './clip-overlay/step-at-time';
import { KIT_GREEN, KIT_GREEN_DARK } from '../core/kit-colors';
import { legendTopNow } from './gap-legend';
import { warmInkFor } from '@orizont3d/data/text-marks';

export type SquareStatus = 'yes' | 'refused' | 'pending' | 'nodata';
/** A group's requests as squares, one a request, resolved first: each status with the manifest number of its squares
 * ("{requests.public_refused}") */
export interface SquareRun { status: SquareStatus; n: string }
export interface HeartGroup { label: Record<Lang, string>; /** the full text (the description for a screen reader; drawn only without squares) */ line: Record<Lang, string>; /** A small hollow dark-gray heart by the group (a symbol for the requests, not a judgment) */ heart?: 'hollow'; squares?: SquareRun[]; /** a short line under the squares ("0 datasets") */ note?: Record<Lang, string>; /** The note in the warm accent (what is not on the map) */ noteWarm?: boolean }
export interface HeartCard { at?: number; to?: number; heart: Record<Lang, string>; counter?: Record<Lang, string>; title?: Record<Lang, string>; groups?: HeartGroup[]; /** the squares' key, one label a status */ key?: Partial<Record<SquareStatus, Record<Lang, string>>> }
export interface HeartGroupNow { label: string; line: string; heart?: 'hollow'; squares?: SquareStatus[]; note?: string; noteWarm?: boolean }
export interface HeartCardNow { heart: string; counter: string; title: string; groups: HeartGroupNow[]; key: { status: SquareStatus; label: string }[]; alpha: number; beat: number; /** how many squares show (they fill in turn over 0.8 s; all at once under reduced motion) */ filled: number }
export const SQUARE_ORDER: SquareStatus[] = ['yes', 'refused', 'nodata', 'pending'];
export const FILL_S = 0.8;

const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
export const BEAT_S = 0.6, BEAT_K = 0.06;

/** The card `u` s into a step of `duration` s: it fades in over 0.4 s from `at` and out over 0.4 s before `to`; the beat starts once it is in. */
export function heartCardAt(card: HeartCard | undefined, u: number, duration: number, manifest: Manifest | null, lang: Lang, reducedMotion = false): HeartCardNow | null {
  if (!card) return null;
  const at = card.at ?? 0.3, to = card.to ?? duration - 0.3;
  const alpha = smooth((u - at) / 0.4) * smooth((to - u) / 0.4);
  if (alpha <= 0) return null;
  const f = (t?: Record<Lang, string>) => (t ? fillNumbers(t[lang], manifest, lang, null) : '');
  const heart = f(card.heart), counter = f(card.counter), title = f(card.title);
  let bad = false;
  const groups: HeartGroupNow[] = (card.groups ?? []).map((g) => {
    let squares: SquareStatus[] | undefined;
    if (g.squares) {
      squares = [];
      for (const st of [...g.squares].sort((a, b) => SQUARE_ORDER.indexOf(a.status) - SQUARE_ORDER.indexOf(b.status))) {
        const n = Number(fillNumbers(st.n, manifest, 'en', null).replace(/[^\d]/g, ''));
        if (!/^\{/.test(st.n) || !Number.isFinite(n) || /\{/.test(fillNumbers(st.n, manifest, 'en', null))) { bad = true; continue; }
        for (let i = 0; i < n; i++) squares.push(st.status);
      }
    }
    return { label: f(g.label), line: f(g.line), ...(g.heart ? { heart: g.heart } : {}), ...(squares ? { squares } : {}), ...(g.note ? { note: f(g.note) } : {}), ...(g.noteWarm ? { noteWarm: true } : {}) };
  });
  const key = SQUARE_ORDER.filter((st) => card.key?.[st]).map((st) => ({ status: st, label: f(card.key![st]) }));
  if (bad || /\{[\w-]+\.[\w-]+\}/.test(heart + counter + title + groups.map((g) => g.label + g.line + (g.note ?? '')).join('') + key.map((k) => k.label).join(''))) return null;
  const b = (u - at - 0.4) / BEAT_S;
  const beat = reducedMotion || b < 0 || b > 1 ? 1 : 1 + BEAT_K * Math.sin(Math.PI * b);
  const total = groups.reduce((a, g) => a + (g.squares?.length ?? 0), 0);
  void reducedMotion; const filled = total;
  return { heart, counter, title, groups, key, alpha, beat, filled };
}

/** The heart's outline as a path in a unit box (0..1, top-left origin), two lobes and a point. */
export function heartPath(g: Ctx, x: number, y: number, s: number) {
  g.beginPath();
  g.moveTo(x + 0.5 * s, y + 0.95 * s);
  g.bezierCurveTo(x + 0.1 * s, y + 0.68 * s, x - 0.02 * s, y + 0.38 * s, x + 0.12 * s, y + 0.18 * s);
  g.bezierCurveTo(x + 0.25 * s, y + 0.0 * s, x + 0.45 * s, y + 0.05 * s, x + 0.5 * s, y + 0.25 * s);
  g.bezierCurveTo(x + 0.55 * s, y + 0.05 * s, x + 0.75 * s, y + 0.0 * s, x + 0.88 * s, y + 0.18 * s);
  g.bezierCurveTo(x + 1.02 * s, y + 0.38 * s, x + 0.9 * s, y + 0.68 * s, x + 0.5 * s, y + 0.95 * s);
  g.closePath();
}

/** The layout: in 16:9 the heart left and the counter right, in the tall formats the heart over the counter; centered in the upper part (the cue box stays below). */
/** A box the closing card keeps clear of, set per frame by draw-clip-frame.ts while the register shows (null = none):
 *  in 16:9 the heart and the counter centered in the room left of it, in the tall formats the counter's column from the
 *  safe left to the register's left edge where it would meet it (its texts never wider than the column: see the tests). */
let heartAvoid: { x: number; y: number; w: number; h: number } | null = null;
export function setHeartAvoid(r: { x: number; y: number; w: number; h: number } | null) { heartAvoid = r ? { x: r.x, y: r.y, w: r.w, h: r.h } : null; }
/** The label's lines, set by the drawing (the counter starts below them) */
let labelLines = 1;
export const setHeartLabelLines = (n: number) => { labelLines = Math.max(1, n); };
export function heartCardLayout(w: number, h: number, format: Format) {
  const sI = safeInsets(format), s = Math.min(w, h), k = h / 1080, av = heartAvoid;
  // Smaller in the tall formats, so the counter's ten rows end above the cue box
  const heart = Math.round(s * (format === '16x9' ? 0.26 : 0.2)), text = Math.max(Math.round(s * (format === '16x9' ? 0.026 : 0.022)), 18 * k);
  // Under the chapter title when one shows (gap-legend.ts legendTopNow)
  let top = Math.max(sI.top * h + 0.06 * h, legendTopNow() + 0.01 * h);
  if (format === '16x9') { const gap = 0.05 * w, colW = 0.3 * w, total = heart + gap + colW, x0 = av ? Math.max(sI.left * w, (sI.left * w + av.x - 0.02 * w - total) / 2) : (w - total) / 2; return { heart: { x: x0, y: top, s: heart }, counter: { x: x0 + heart + gap, y: top + heart * 0.25, w: colW }, label: { x: x0 + heart / 2, y: top + heart + text * 1.4, w: heart * 1.6 }, text }; }
  // the counter's column: centered; with the register, from the safe left to the register's left edge (2 % of the width apart) where its rows are
  const cy = top + heart + text * (3.2 + 1.3 * (labelLines - 1)), under = !!av && cy - text * 1.45 * 0.7 >= av.y + av.h + 0.012 * h;
  const col = av && !under ? { x0: sI.left * w + text * 0.6, maxW: av.x - 0.02 * w - (sI.left * w + text * 0.6) } : null;
  // With the register at the right, the heart and its label are centered in the room left of it
  const hx = av && av.y < top + heart ? Math.min((w - heart) / 2, (sI.left * w + av.x - 0.02 * w - heart) / 2) : (w - heart) / 2;
  return { heart: { x: hx, y: top, s: heart }, label: { x: hx + heart / 2, y: top + heart + text * 1.4, w: w * 0.8 }, counter: { x: w * 0.1, y: cy, w: w * 0.8, ...(col ? { col } : {}) }, text };
}

function wrap(g: Ctx, t: string, maxW: number): string[] {
  const out: string[] = []; let cur = '';
  for (const word of t.split(' ')) { const next = cur ? `${cur} ${word}` : word; if (cur && g.measureText(next).width > maxW) { out.push(cur); cur = word; } else cur = next; }
  if (cur) out.push(cur);
  return out;
}

export function drawHeartCard(g: Ctx, w: number, h: number, format: Format, k: HeartCardNow, c: CardColors, alpha: number) {
  setHeartLabelLines(k.heart.split('\n').length);
  const L = heartCardLayout(w, h, format), a = k.alpha * alpha;
  if (a <= 0) return;
  g.save();
  g.globalAlpha = a;
  // the heart: filled green, a thin darker edge, a discreet glow of the same green (no other hue)
  const s = L.heart.s * k.beat, x = L.heart.x + (L.heart.s - s) / 2, y = L.heart.y + (L.heart.s - s) / 2;
  g.shadowColor = KIT_GREEN; g.shadowBlur = s * 0.12;
  heartPath(g, x, y, s); g.fillStyle = KIT_GREEN; g.fill();
  g.shadowBlur = 0; g.lineWidth = Math.max(1.5, s * 0.012); g.strokeStyle = KIT_GREEN_DARK; g.stroke();
  // under the heart: what it stands for, in the text color on a light panel behind the line (AA over the map)
  g.font = `600 ${L.text}px ${c.ui}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  // The label may hold its own line breaks (two lines under the heart)
  const lines = k.heart.split('\n').flatMap((l) => wrap(g, l, L.label.w));
  lines.forEach((t, i) => { const ty = L.label.y + i * L.text * 1.3, tw = g.measureText(t).width; g.fillStyle = c.panel; g.fillRect(L.label.x - tw / 2 - L.text * 0.4, ty - L.text * 0.65, tw + L.text * 0.8, L.text * 1.3); g.fillStyle = c.text; g.fillText(t, L.label.x, ty); });
  // the counter: the title, then each group (its label, a small hollow heart by the institutions' one, its squares, its note), then the squares' key
  const C = heartCounterLayout(w, h, format, k, (t, fnt) => { g.font = fnt; return g.measureText(t).width; }, c.ui);
  g.fillStyle = c.panel; g.fillRect(C.box.x, C.box.y, C.box.w, C.box.h);
  g.textAlign = 'left'; g.textBaseline = 'middle';
  let n = 0;
  for (const it of C.items) {
    if (it.kind === 'text') { g.font = it.font; g.fillStyle = it.warm ? (c.warm ?? warmInkFor(c.panel)).ink : it.muted ? (c.muted ?? c.secondary) : c.text; g.fillText(it.text, it.x, it.y); continue; }
    if (it.kind === 'heart') { heartPath(g, it.x, it.y - it.s * 0.55, it.s); g.lineWidth = Math.max(1.4, it.s * 0.09); g.strokeStyle = '#3a3f45'; g.stroke(); continue; }
    const on = it.key || n++ < k.filled;
    if (on) drawSquare(g, it.x, it.y, it.s, it.status);
    else { g.lineWidth = 1; g.strokeStyle = 'rgba(58,63,69,0.25)'; g.strokeRect(it.x + 0.5, it.y + 0.5, it.s - 1, it.s - 1); }
  }
  g.restore();
}

export const SQUARE_INK: Record<SquareStatus, { fill: string | null; stroke: string }> = {
  yes: { fill: KIT_GREEN, stroke: KIT_GREEN_DARK },
  refused: { fill: '#3a3f45', stroke: '#3a3f45' },
  nodata: { fill: '#c3c8ce', stroke: '#8a9097' },
  pending: { fill: null, stroke: '#3a3f45' },
};
function drawSquare(g: Ctx, x: number, y: number, s: number, st: SquareStatus) {
  const ink = SQUARE_INK[st], lw = Math.max(1.5, s * 0.09);
  if (ink.fill) { g.fillStyle = ink.fill; g.fillRect(x, y, s, s); }
  g.lineWidth = lw; g.strokeStyle = ink.stroke; g.strokeRect(x + lw / 2, y + lw / 2, s - lw, s - lw);
}

type Measure = (t: string, font: string) => number;
export type CounterItem = { kind: 'text'; text: string; font: string; muted: boolean; warm?: boolean; x: number; y: number; w: number; h: number } | { kind: 'heart'; x: number; y: number; s: number } | { kind: 'square'; status: SquareStatus; key: boolean; x: number; y: number; s: number };
/** The counter as items with their places, pure: the title, each group's label, its squares on ONE grid shared by the
 * groups (same left edge and pitch, so the lengths compare; a row wraps on a narrow frame), its note, the key on one
 * line (wrapped if it must). */
export function heartCounterLayout(w: number, h: number, format: Format, k: Pick<HeartCardNow, 'title' | 'groups' | 'key' | 'counter'>, measure: Measure, ui: string) {
  const L = heartCardLayout(w, h, format), col = (L.counter as { col?: { x0: number; maxW: number } }).col;
  // Beside the register the column is narrow: the type shrinks so the widest row fits it (never under 16 px at 1080p)
  const T0 = L.text, widest = (t: number) => Math.max(...[k.title, ...k.groups.map((g) => g.label), ...k.groups.map((g) => g.note ?? '')].filter(Boolean).map((x) => measure(x, `600 ${t}px ${ui}`))) + t * 1.5;
  const T = col && widest(T0) > col.maxW ? Math.max(16 * (h / 1080), (T0 * col.maxW) / widest(T0)) : T0, lh = T * 1.45, icon = T * 1.1;
  const sq = Math.max(22 * (h / 1080) * (T / T0), Math.round(T * 0.95)), gap = Math.max(4, Math.round(sq * 0.22)), pitch = sq + gap;
  const x0 = format === '16x9' ? L.counter.x : col ? col.x0 : w / 2 - L.counter.w * 0.42, maxW = format === '16x9' ? L.counter.w : col ? col.maxW : L.counter.w * 0.92;
  const perRow = Math.max(1, Math.floor((maxW + gap) / pitch));
  const items: CounterItem[] = [];
  let y = L.counter.y;
  const text = (t: string, bold: boolean, muted = false, dx = 0, size = T, warm = false) => { const font = `${bold || warm ? 600 : 500} ${size}px ${ui}`, tw = measure(t, font); items.push({ kind: 'text', text: t, font, muted, ...(warm ? { warm: true } : {}), x: x0 + dx, y, w: tw, h: size }); y += size * 1.45; };
  if (k.title) text(k.title, true);
  for (const gr of k.groups) {
    if (gr.heart === 'hollow') { items.push({ kind: 'heart', x: x0, y, s: icon }); text(gr.label, true, false, icon * 1.3); } else text(gr.label, true);
    if (gr.squares?.length) {
      const top = y - T * 0.45;
      const n = gr.squares.length, rowsN = Math.ceil(n / Math.min(perRow, n > perRow ? Math.ceil(n / Math.ceil(n / perRow)) : n));
      const per = Math.ceil(n / rowsN);
      gr.squares.forEach((st, i) => items.push({ kind: 'square', status: st, key: false, x: x0 + (i % per) * pitch, y: top + Math.floor(i / per) * pitch, s: sq }));
      y = top + rowsN * pitch - gap + T * 0.95;
      if (gr.note) text(gr.note, false, true, 0, Math.round(T * 0.9), !!gr.noteWarm);
    } else for (const part of gr.line.split(' · ')) text(part, false, true);
    y += T * 0.25;
  }
  if (!k.groups.length) for (const part of k.counter.split(' · ')) text(part, false, true);
  if (k.key.length) {
    const ks = Math.round(sq * 0.7), font = `500 ${Math.round(T * 0.85)}px ${ui}`;
    let x = x0; y += T * 0.1;
    for (const it of k.key) {
      const tw = measure(it.label, font), need = ks + ks * 0.4 + tw;
      if (x > x0 && x + need > x0 + maxW) { x = x0; y += T * 1.35; }
      items.push({ kind: 'square', status: it.status, key: true, x, y: y - ks / 2, s: ks });
      items.push({ kind: 'text', text: it.label, font, muted: true, x: x + ks * 1.4, y, w: tw, h: T * 0.85 });
      x += need + T * 0.9;
    }
    y += T * 1.2;
  }
  const right = Math.max(...items.map((it) => it.x + ('w' in it ? it.w : it.s)));
  const top = L.counter.y - lh * 0.7;
  return { items, box: { x: x0 - T * 0.6, y: top, w: right - x0 + T * 1.2, h: y - top }, sq, gap, pitch, perRow };
}
