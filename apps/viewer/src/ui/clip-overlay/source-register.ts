import { safeInsets, type Format } from '../../core/series-cards';
import type { RegisterSource, Story } from '../../core/stories';
import type { Lang } from '../../core/types';
import type { CardColors } from '../draw-cards';
import { lineFont } from '../clip-short';
import { fillNumbers, type Manifest } from '@orizont3d/data/manifest';
import { gapLegendBox } from '../gap-legend';
import { belowChapter, chapterTitleLayout, infoLayout } from './chapter-kicker';
import { parseRgb, warmInkFor } from '@orizont3d/data/text-marks';
import { KIT_GREEN_DARK, KIT_GREEN_LIGHT } from '../../core/kit-colors';
import type { Ctx } from './step-at-time';
// 19:18: the FULL table only for REGISTER_FULL_S as a new source enters (lit), then it SHRINKS into the COMPACT form,
// a row of small marks in the top-right corner (a pair a source: open, on the map; no text), about a third of the
// table; the steps with no new source show only the compact form; the sources of `register.holdFull` (the closing
// card's institutions) keep the full table for their step. Under reduced motion the switch is at once.

type Measure = (text: string, font: string) => number;
type ClipLike = Pick<Story, 'steps' | 'register'>;
/** The register's fade in and out (s), a row's entry and its two marks' (s, from the row's first step). */
export const REGISTER_FADE = 0.4, REGISTER_ROW_IN = 0.35, REGISTER_MARKS = { open: 0.25, map: 0.55, in: 0.3 } as const;
/** The table's widest share of the frame's width in 16:9. */
export const REGISTER_MAX_W = 0.22;
/** The compact table's widest share in 4:5 and 9:16 (clear of the top-left legend, ~53 % of the width in 9:16). */
export const REGISTER_MAX_W_TALL = 0.3;
/** How long the full table stays as a new source enters (s), and its shrink into the compact marks (s). */
export const REGISTER_FULL_S = 2.6, REGISTER_SHRINK_S = 0.5;

export interface RegisterLayout {
  x: number; y: number; w: number; h: number;
  /** the names' type (px), the panel's padding, the header's and a row's height */ size: number; pad: number; head: number; row: number;
  compact: boolean;
  /** the names' left edge; the two columns' centers and widths */ nameX: number; openX: number; mapX: number; colW: number;
  /** the header's labels (full in 16:9, short in the tall formats) */ labels: { open: string; map: string };
  /** the rows' sources, in order: only those that appear in this clip */ slots: RegisterSource[];
  /** the key's two items (green swatch, warm swatch), their type, and whether they stack (one a line, the tall formats when one line does not fit) */
  key: { map: string; notMap: string; size: number; stacked: boolean; y: number } | null;
}

/** The day's green for a mark on this panel: the kit's dark outline green on a light panel, its light green on a dark one (both over 4.5:1 there). */
export function registerGreenFor(panel: string): string { const p = parseRgb(panel); return p && lum(p) < 0.18 ? KIT_GREEN_LIGHT : KIT_GREEN_DARK; }
/** The warm ink: the theme's own (`ui.accent-warm`) when the colors carry it, else by the panel (core/text-marks.ts warmInkFor). */
export const registerWarmFor = (c: Pick<CardColors, 'panel' | 'warm'>): string => c.warm?.ink || warmInkFor(c.panel).ink;
const lum = ([r, g, b]: [number, number, number]) => { const f = (v: number) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };

const visible = (clip: ClipLike) => clip.steps.filter((st) => st.clip !== false);
/** The sources of the clip's register that appear in it (a step names them, never the cover), in the register's order. */
export function registerSlots(clip: ClipLike): RegisterSource[] {
  const used = new Set(visible(clip).slice(1).map((st) => st.register).filter((id): id is string => !!id));
  return (clip.register?.sources ?? []).filter((s) => used.has(s.id));
}

/** The register's top (px): under the lowest chapter title + info label of the steps it shows on, as draw-clip-frame.ts places them. */
export function registerTop(w: number, h: number, format: Format, clip: ClipLike, lang: Lang, ui: string, measure: Measure): number {
  const s = safeInsets(format), cue = lineFont(w, h, format).size;
  let top = s.top * h;
  visible(clip).forEach((st, i) => {
    if (i === 0 || !st.register) return;
    const title = st.chapter?.[lang] ? chapterTitleLayout(w, h, format, st.chapter[lang], ui, measure, cue) : null;
    // The info label as drawn, its role at the end (draw-clip-frame.ts)
    const infoT0 = st.info?.[lang], roleT = (st as { role?: Record<string, string> }).role?.[lang];
    const infoT = infoT0 && roleT ? `${infoT0} · ${roleT}` : infoT0;
    const info = infoT ? infoLayout(w, h, format, infoT, ui, measure, cue, title ? title.y + title.h + 0.006 * h : s.top * h) : null;
    const box = info ?? title;
    if (box) top = Math.max(top, belowChapter(box, h));
  });
  return top;
}

/** The register's rectangle and inner layout on this frame size (null: the clip has no register, or no step names a source). Pure: the measure gives the
 *  text widths. Exported so that what shares the right column (the Romania step's ordered chart) can stand under it, tested together. */
export function registerRect(w: number, h: number, format: Format, clip: ClipLike, lang: Lang, ui: string, measure: Measure, manifest: Manifest | null = null): RegisterLayout | null {
  const reg = clip.register, slots = registerSlots(clip);
  if (!reg || !slots.length) return null;
  const s = safeInsets(format), compact = format !== '16x9';
  const labels = compact ? { open: reg.columns.open.short[lang], map: reg.columns.map.short[lang] } : { open: reg.columns.open.name[lang], map: reg.columns.map.name[lang] };
  const lay = (size: number) => {
    const pad = size * 0.6, gap = size * 0.8, head = size * 0.85 * 1.45, row = size * 1.55;
    const nameW = Math.max(...slots.map((src) => measure(compact ? src.initials[lang] : src.name[lang], `700 ${size}px ${ui}`)));
    const hFont = `500 ${size * 0.85}px ${ui}`;
    let colW = Math.max(size * 1.2, measure(labels.open, hFont), measure(labels.map, hFont));
    const noteW = Math.max(0, ...slots.map((src) => { const t = registerNote(src, lang, manifest); return t ? measure(t, `700 ${size * 0.9}px ${ui}`) : 0; }));
    if (2 * colW + gap < noteW) colW = (noteW - gap) / 2;
    const bw0 = 2 * pad + nameW + 2 * gap + 2 * colW;
    // the key: one line under the rows ("■ on the map · ■ not on the map"); in the tall formats one item a line when the line is wider than the table
    const ks = size * 0.8, kFont = `500 ${ks}px ${ui}`, sw = ks * 1.5, itemW = (t: string) => sw + measure(t, kFont);
    const keyLine = reg!.key ? itemW(reg!.key.map[lang]) + measure(' · ', kFont) + itemW(reg!.key.notMap[lang]) : 0;
    const stacked = !!reg!.key && compact && keyLine > bw0 - 2 * pad;
    const keyItemsW = !reg!.key ? 0 : stacked ? Math.max(itemW(reg!.key.map[lang]), itemW(reg!.key.notMap[lang])) : keyLine;
    const bw = Math.max(bw0, keyItemsW + 2 * pad), keyH = !reg!.key ? 0 : (stacked ? 2 : 1) * ks * 1.4 + size * 0.3;
    const bh = 2 * pad + head + slots.length * row + keyH;
    return { size, pad, gap, head, row, nameW, colW, bw, bh, ks, stacked };
  };
  // the legends' type; in the tall formats no smaller than the kit cards' text minimum (18 px at 1080p of the frame's height), the compact table being narrow
  let L = lay(compact ? Math.max(gapLegendBox(w, h, format).size, 18 * (h / 1080)) : gapLegendBox(w, h, format).size);
  const maxW = (format === '16x9' ? REGISTER_MAX_W : REGISTER_MAX_W_TALL) * w;
  if (L.bw > maxW) L = lay(L.size * (maxW / L.bw) * 0.995);
  const x = w * (1 - s.right) - L.bw, y = registerTop(w, h, format, clip, lang, ui, measure);
  // the columns keep to the right edge (a key wider than the rows widens the table on the names' side)
  const mapX = x + L.bw - L.pad - L.colW / 2, openX = mapX - L.colW - L.gap, nameX = x + L.pad;
  const key = reg.key ? { map: reg.key.map[lang], notMap: reg.key.notMap[lang], size: L.ks, stacked: L.stacked, y: y + L.pad + L.head + slots.length * L.row + L.size * 0.3 } : null;
  return { x, y, w: L.bw, h: L.bh, size: L.size, pad: L.pad, head: L.head, row: L.row, compact, nameX, openX, mapX, colW: L.colW, labels, slots, key };
}

/** A source's note with its numbers from the manifest ("{requests.public_datasets} datasets"); null when a number is not there (null over wrong). */
export function registerNote(src: RegisterSource, lang: Lang, manifest: Manifest | null): string | null {
  if (!src.note) return null;
  const t = fillNumbers(src.note[lang], manifest, lang, null);
  return /\{[\w-]+\.[\w-]+\}/.test(t) ? null : t;
}

export interface RegisterRowNow { id: string; current: boolean; /** the row's entry, 0..1 */ k: number; open: number; map: number }
export interface RegisterNow { alpha: number; current: string; rows: RegisterRowNow[]; /** 1 = the full table, 0 = the compact marks, between = the shrink */ full: number }

/** The register at `time` s into the clip: shown on the steps that name a source (never the cover), fading in and out with their run; the sources seen so far
 *  (each from the first step that names it), the current one lit. `fade` false (reduced motion): whole at once, no entry. Pure. */
export function registerAt(clip: ClipLike, time: number, fade = true): RegisterNow | null {
  const steps = visible(clip);
  if (!clip.register || steps.length < 2) return null;
  const starts: number[] = []; let t = 0;
  for (const st of steps) { starts.push(t); t += st.duration; }
  let i = 0;
  for (let k = 0; k < steps.length; k++) if (time >= starts[k]) i = k;
  const cur = steps[i].register;
  if (i === 0 || !cur) return null;
  let from = i, to = i;
  while (from > 1 && steps[from - 1].register) from--;
  while (to < steps.length - 1 && steps[to + 1].register) to++;
  const runEnd = starts[to] + steps[to].duration;
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  const alpha = fade ? clamp(Math.min((time - starts[from]) / REGISTER_FADE, (runEnd - time) / REGISTER_FADE)) : 1;
  const first = new Map<string, number>();
  for (let k = 1; k <= i; k++) { const id = steps[k].register; if (id && !first.has(id)) first.set(id, starts[k]); }
  const rows = registerSlots(clip).filter((src) => first.has(src.id)).map((src): RegisterRowNow => {
    const u = time - first.get(src.id)!;
    return { id: src.id, current: src.id === cur, k: fade ? clamp(u / REGISTER_ROW_IN) : 1, open: fade ? clamp((u - REGISTER_MARKS.open) / REGISTER_MARKS.in) : 1, map: fade ? clamp((u - REGISTER_MARKS.map) / REGISTER_MARKS.in) : 1 };
  });
  return { alpha, current: cur, rows, full: registerFullOn(clip, i, time - starts[i], fade) };
}

/** The full table's share on the visible step `i`, `u` s into it: 1 while a new source enters (REGISTER_FULL_S), then the shrink to 0; 1 on the whole step of a
 *  `holdFull` source; 0 on a step whose source was already seen. Pure. */
export function registerFullOn(clip: ClipLike, i: number, u: number, fade = true): number {
  const steps = visible(clip), cur = steps[i]?.register;
  if (!cur || i === 0) return 0;
  if (clip.register?.holdFull?.includes(cur)) return 1;
  if (steps.slice(1, i).some((st) => st.register === cur)) return 0;
  if (!fade) return u < REGISTER_FULL_S + REGISTER_SHRINK_S / 2 ? 1 : 0;
  const t = Math.max(0, Math.min(1, (u - REGISTER_FULL_S) / REGISTER_SHRINK_S));
  return 1 - t * t * (3 - 2 * t);
}
/** Whether the visible step `i` ever shows the full table (its layout neighbors keep clear of the full rect there, of the compact one elsewhere). */
export const registerFullStep = (clip: ClipLike, i: number) => registerFullOn(clip, i, 0) > 0;

/** The compact form: a row of small marks (a pair a source with marks: open, on the map) on a small panel at the full table's top-right corner. Fixed for the
 *  clip (room kept for the sources still to come). Pure. */
export interface RegisterCompact { x: number; y: number; w: number; h: number; m: number; pad: number; /** each source's pair: its id and the two marks' centers */ pairs: { id: string; open: number; map: number; cy: number }[] }
export function registerCompactRect(full: RegisterLayout): RegisterCompact {
  const m = full.size * 0.65, pad = m * 0.45, inPair = m * 1.25, between = m * 0.6;
  const marked = full.slots.filter((src) => src.open !== null || src.map !== null);
  const w = 2 * pad + marked.length * (m + inPair) + Math.max(0, marked.length - 1) * between, h = 2 * pad + m;
  const x = full.x + full.w - w, y = full.y, cy = y + h / 2;
  const pairs = marked.map((src, j) => { const ox = x + pad + m / 2 + j * (m + inPair + between); return { id: src.id, open: ox, map: ox + inPair, cy }; });
  return { x, y, w, h, m, pad, pairs };
}

/** A mark: true = a filled disc with a check cut in the panel's color; false = an outlined disc with a cross; null = nothing. */
function drawMark(g: Ctx, cx: number, cy: number, r: number, yes: boolean, ink: string, panel: string) {
  const lw = Math.max(1.5, r * 0.24);
  g.lineCap = 'round'; g.lineJoin = 'round';
  if (yes) {
    g.fillStyle = ink; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = panel; g.lineWidth = lw; g.beginPath(); g.moveTo(cx - r * 0.45, cy + r * 0.02); g.lineTo(cx - r * 0.1, cy + r * 0.38); g.lineTo(cx + r * 0.5, cy - r * 0.36); g.stroke();
  } else {
    g.strokeStyle = ink; g.lineWidth = lw * 0.75; g.beginPath(); g.arc(cx, cy, r - lw * 0.375, 0, Math.PI * 2); g.stroke();
    const d = r * 0.38; g.lineWidth = lw; g.beginPath(); g.moveTo(cx - d, cy - d); g.lineTo(cx + d, cy + d); g.moveTo(cx + d, cy - d); g.lineTo(cx - d, cy + d); g.stroke();
  }
}

/** Draws the register for this frame (nothing on a step without a source): the full table, the compact marks, or the shrink between; returns the full layout when drawn. */
export function drawRegister(g: Ctx, w: number, h: number, format: Format, clip: ClipLike, time: number, lang: Lang, c: CardColors, quiet: number, fade: boolean, manifest: Manifest | null = null): RegisterLayout | null {
  const now = registerAt(clip, time, fade);
  if (!now || now.alpha * quiet <= 0) return null;
  const measure = (t: string, f: string) => { g.font = f; return g.measureText(t).width; };
  const L = registerRect(w, h, format, clip, lang, c.ui, measure, manifest);
  if (!L) return null;
  const A0 = now.alpha * quiet, dim = c.muted ?? c.secondary ?? c.text, green = registerGreenFor(c.panel), warm = registerWarmFor(c);
  const C = registerCompactRect(L);
  // the compact marks, once the full table has shrunk (both cross over during the shrink)
  if (now.full < 1) {
    const Ac = A0 * (1 - now.full);
    // The panel wraps only the sources shown so far, right-aligned
    const shownPairs = C.pairs.filter((p) => now.rows.some((r) => r.id === p.id));
    if (!shownPairs.length) return L;
    const right = shownPairs[shownPairs.length - 1].map + C.m / 2 + C.pad, dx = C.x + C.w - right, pw = right - C.x;
    g.save(); g.translate(dx, 0); g.globalAlpha = 0.9 * Ac; g.fillStyle = c.panel; g.beginPath(); g.roundRect(C.x, C.y, pw, C.h, C.m * 0.35); g.fill();
    for (const p of C.pairs) {
      const row = now.rows.find((x) => x.id === p.id), src = L.slots.find((x) => x.id === p.id)!;
      if (!row) continue;
      const ink = row.current ? c.text : dim, past = row.current ? 1 : 0.75;
      if (src.open !== null) { g.globalAlpha = Ac * past; drawMark(g, p.open, p.cy, C.m / 2, src.open, ink, c.panel); }
      if (src.map !== null) { g.globalAlpha = Ac * past; drawMark(g, p.map, p.cy, C.m / 2, src.map, src.map ? green : warm, c.panel); }
    }
    g.restore();
  }
  if (now.full <= 0) return L;
  const A = A0 * now.full;
  g.save();
  // the shrink: the table scales toward its top-right corner, to the compact form's width
  if (now.full < 1) { const k = 1 - (1 - now.full) * (1 - C.w / L.w), ax = L.x + L.w, ay = L.y; g.translate(ax, ay); g.scale(k, k); g.translate(-ax, -ay); }
  g.globalAlpha = 0.9 * A; g.fillStyle = c.panel; g.beginPath(); g.roundRect(L.x, L.y, L.w, L.h, L.size * 0.3); g.fill();
  g.globalAlpha = A; g.fillStyle = dim; g.font = `500 ${L.size * 0.85}px ${c.ui}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const hy = L.y + L.pad + L.head / 2;
  g.fillText(L.labels.open, L.openX, hy); g.fillText(L.labels.map, L.mapX, hy);
  const r = L.size * 0.5;
  L.slots.forEach((src, j) => {
    const row = now.rows.find((x) => x.id === src.id);
    if (!row || row.k <= 0) return;
    const cy = L.y + L.pad + L.head + (j + 0.5) * L.row, ink = row.current ? c.text : dim;
    g.globalAlpha = A * row.k; g.fillStyle = ink; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.font = `${row.current ? 700 : 500} ${L.size}px ${c.ui}`;
    g.fillText(L.compact ? src.initials[lang] : src.name[lang], L.nameX, cy);
    // a past row's colored marks a little dimmer, as its name
    const past = row.current ? 1 : 0.75;
    if (src.open === null && src.map === null) {
      const note = registerNote(src, lang, manifest);
      if (note) { g.globalAlpha = A * row.open * past; g.fillStyle = warm; g.textAlign = 'center'; g.font = `${row.current ? 700 : 500} ${L.size * 0.9}px ${c.ui}`; g.fillText(note, (L.openX + L.mapX) / 2, cy); }
      return;
    }
    if (src.open !== null && row.open > 0) { g.globalAlpha = A * row.open; drawMark(g, L.openX, cy, r, src.open, ink, c.panel); }
    if (src.map !== null && row.map > 0) { g.globalAlpha = A * row.map * past; drawMark(g, L.mapX, cy, r, src.map, src.map ? green : warm, c.panel); }
  });
  if (L.key) {
    const k = L.key, sq = k.size * 0.85, font = `500 ${k.size}px ${c.ui}`;
    g.globalAlpha = A; g.font = font; g.textAlign = 'left'; g.textBaseline = 'middle';
    const item = (x: number, y: number, ink: string, t: string) => { g.fillStyle = ink; g.fillRect(x, y - sq / 2, sq, sq); g.fillStyle = dim; g.fillText(t, x + k.size * 1.5, y); return x + k.size * 1.5 + g.measureText(t).width; };
    const y0 = k.y + k.size * 0.7;
    if (k.stacked) { item(L.nameX, y0, green, k.map); item(L.nameX, y0 + k.size * 1.4, warm, k.notMap); }
    else { const x1 = item(L.nameX, y0, green, k.map); g.fillStyle = dim; g.fillText(' · ', x1, y0); item(x1 + g.measureText(' · ').width, y0, warm, k.notMap); }
  }
  g.restore();
  return L;
}

/** In 4:5 and 9:16 the Romania steps (a step with its own per-format camera, fx.camFor) use the top strip for their
 * legend: the register steps aside there. */
export const registerHiddenOn = (step: { fx?: unknown } | undefined, format: string) => format !== '16x9' && !!(step?.fx as { camFor?: unknown } | undefined)?.camFor;
