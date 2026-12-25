// The projection explorer. Any two of the 13 projections of core/projection-catalog.ts, the morph (or the dissolve,
// core/projection-morph.ts transitionOf) between them drawn by the morph's own code in a box, with each map's name,
// what it keeps (conformal / equal-area / compromise / equidistant / perspective) and the note that says it
// precisely. One drawing for both: the app's panel (ui/ProjectionExplorer.tsx) and the clip's step, where a list of
// pairs plays on the step's clock. Pure of time.
import { CATALOG, catalogOf, type Keeps } from '../../core/projection-catalog';
import type { Projection } from '@orizont3d/core/projection-morph';
import type { Format } from '../../core/series-cards';
import { safeInsets } from '../../core/series-cards';
import { drawProjectionMorph, PROJECTION_MORPH, type MorphNow, type ProjectionMorphFx } from './projection-morph-draw';
import type { Ctx } from './step-at-time';

type Lang = 'en' | 'ro';
export interface ProjectionExplorerFx {
  enabled?: boolean;
  /** Drawn on the clip's frame; off = only the app's panel on this step. */
  inClip?: boolean;
  /** The pairs played in order on the step's clock, each `each` seconds: a still on the first, the change, a hold. */
  pairs?: [Projection, Projection][];
  each?: number;
  at?: number; to?: number;
  /** The morph's look (paper, ocean, land, ink...), as fx.projectionMorph takes it. */
  look?: ProjectionMorphFx;
  /** 'city' = the city in five CRSs (`local`: its data file, `localPair`: the pair, `labels`: the table's rows). */
  /** The small line under the names, what the drawing shows. */
  dek?: Record<'en' | 'ro', string>;
  mode?: 'world' | 'city'; local?: string; localPair?: [string, string]; labels?: { scale: Record<'en' | 'ro', string>; area: Record<'en' | 'ro', string>; conv: Record<'en' | 'ro', string>; dev: Record<'en' | 'ro', string> };
}
export const KEEPS_LABEL: Record<Keeps, Record<Lang, string>> = {
  conformal: { en: 'Conformal', ro: 'Conformă' },
  'equal-area': { en: 'Equal-area', ro: 'Echivalentă' },
  compromise: { en: 'Compromise', ro: 'Compromis' },
  equidistant: { en: 'Equidistant', ro: 'Echidistantă' },
  perspective: { en: 'Perspective', ro: 'Perspectivă' },
};
export const EXPLORER_IDS: Projection[] = CATALOG.map((e) => e.id);
const DEFAULT_PAIRS: [Projection, Projection][] = [['mercator', 'equalEarth'], ['equalEarth', 'mollweide'], ['mollweide', 'robinson']];
const PAPER = '#fbf6ea', INK = '#2b2420', INK2 = '#4a3f35';
const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** The pair and the blend at `u` s into the step: each pair `each` s, 25 % still on the first, 50 % changing, 25 % held. */
export function explorerAt(fx: ProjectionExplorerFx, u: number, duration: number): { a: Projection; b: Projection; t: number; alpha: number } | null {
  const pairs = fx.pairs?.length ? fx.pairs : DEFAULT_PAIRS, each = fx.each ?? 3, at = fx.at ?? 0.3, to = fx.to ?? duration - 0.3;
  const alpha = smooth((u - at) / 0.35) * smooth((to - u) / 0.35);
  if (alpha <= 0.002) return null;
  const v = Math.max(0, u - at), i = Math.min(pairs.length - 1, Math.floor(v / each)), w = (v - i * each) / each;
  return { a: pairs[i][0], b: pairs[i][1], t: smooth((w - 0.25) / 0.5), alpha };
}

/** The morph between `a` and `b` at `t` in the box, then the two names, their classes and the arriving map's note. */
export function drawExplorer(g: Ctx, box: { x: number; y: number; w: number; h: number }, a: Projection, b: Projection, t: number, lang: Lang, colors: Parameters<typeof drawProjectionMorph>[5], look: ProjectionMorphFx = {}, alpha = 1, textBelow = true) {
  const unit = Math.min(box.w, box.h) / 600;
  const textH = textBelow ? Math.max(90, 0.3 * box.h) : 0, mapH = box.h - textH, mapW = textBelow ? box.w : box.w * 0.62;
  g.save(); g.globalAlpha = alpha;
  g.fillStyle = PAPER; g.fillRect(box.x, box.y, box.w, box.h);
  g.save(); g.beginPath(); g.rect(box.x, box.y, mapW, mapH); g.clip(); g.translate(box.x, box.y);
  const now: MorphNow = { state: { a, b, t, stage: t > 0.5 ? 1 : 0, burst: -1 } as MorphNow['state'], stages: [a, b], alpha,
    look: { ...PROJECTION_MORPH, ...look, enabled: true, stages: `${a},${b}`, burst: '', names: false } as MorphNow['look'] };
  drawProjectionMorph(g, mapW, mapH, '16x9', now, colors, lang);
  g.restore();
  // the text: "A -> B", each with its class, then what the arriving map keeps
  const ea = catalogOf(a), eb = catalogOf(b);
  const tx = textBelow ? box.x + 14 * unit : box.x + mapW + 16 * unit, tw = textBelow ? box.w - 28 * unit : box.w - mapW - 28 * unit;
  let y = textBelow ? box.y + mapH + 10 * unit : box.y + 16 * unit;
  const hs = 22 * unit, ns = 15 * unit;
  g.textBaseline = 'top'; g.textAlign = 'left';
  g.font = `600 ${hs}px ${look.namesFont || colors.ui}`; g.fillStyle = INK;
  g.fillText(`${ea?.name[lang] ?? a}  →  ${eb?.name[lang] ?? b}`, tx, y, tw); y += hs * 1.35;
  g.font = `500 ${ns}px ${colors.ui}`; g.fillStyle = INK2;
  g.fillText(`${ea ? KEEPS_LABEL[ea.keeps][lang] : ''}  →  ${eb ? KEEPS_LABEL[eb.keeps][lang] : ''}`, tx, y, tw); y += ns * 1.5;
  if (eb) {
    g.font = `400 ${ns}px ${colors.ui}`; g.fillStyle = INK;
    const words = eb.keepsNote[lang].split(/\s+/); let line = '';
    for (const wd of words) {
      const next = line ? `${line} ${wd}` : wd;
      if (g.measureText(next).width > tw && line) { g.fillText(line, tx, y); y += ns * 1.3; line = wd; } else line = next;
    }
    if (line) g.fillText(line, tx, y);
  }
  g.strokeStyle = INK2; g.lineWidth = Math.max(1, unit); g.strokeRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1);
  g.restore();
}

/** The clip's step: the explorer over the frame's middle, in the safe zone, under the chapter's room. */
export function drawExplorerStep(g: Ctx, w: number, h: number, format: Format, fx: ProjectionExplorerFx, u: number, duration: number, lang: Lang, colors: Parameters<typeof drawProjectionMorph>[5], top?: number, bottom?: number) {
  if (!fx.inClip || fx.enabled === false) return null;
  const now = explorerAt(fx, u, duration);
  if (!now) return null;
  const s = safeInsets(format), x0 = w * s.left, x1 = w * (1 - s.right), y0 = Math.max(h * s.top, top ?? 0), y1 = Math.min(h * (1 - s.bottom), bottom ?? h);
  const box = { x: x0, y: y0, w: x1 - x0, h: Math.max(10, y1 - y0) };
  if (fx.mode === 'city') { const d = localData(fx.local), [la, lb] = (fx.localPair ?? ['3857', '3844']) as [LocalCrs, LocalCrs]; if (d) drawLocal(g, box, d, la, lb, now.t, lang, colors, now.alpha, fx.labels, fx.dek?.[lang]); return box; }
  drawExplorer(g, box, now.a, now.b, now.t, lang, colors, fx.look, now.alpha, format !== '16x9');
  return box;
}

// The city mode. The city's ANCPI limit and main roads in five CRSs, every coordinate from PROJ (pipeline step
// local-projections), as metres from the center in each. Two of them blended point by point on one scale (metres of
// each CRS drawn alike), so a conformal pair differs by a turn and a scale, LAEA barely, and latitude / longitude
// drawn flat stretches east-west. Its figures (scale, area, convergence, what is left to Stereo 70 after the best
// turn and scale) come from the file's stats, in a small table under the map.
export type LocalCrs = '3857' | '3844' | '32634' | '3035' | 'eqc';
export interface LocalData { center: [number, number]; systems: Record<LocalCrs, { limit: [number, number][]; roads: [number, number][][] }>; stats: Record<string, number> }
export const LOCAL_IDS: LocalCrs[] = ['3857', '3844', '32634', '3035', 'eqc'];
export const LOCAL_NAME: Record<LocalCrs, Record<Lang, string>> = {
  '3857': { en: 'Web Mercator (EPSG:3857)', ro: 'Web Mercator (EPSG:3857)' },
  '3844': { en: 'Stereo 70 (EPSG:3844)', ro: 'Stereo 70 (EPSG:3844)' },
  '32634': { en: 'UTM zone 34N (EPSG:32634)', ro: 'UTM zona 34N (EPSG:32634)' },
  '3035': { en: 'ETRS89 LAEA (EPSG:3035)', ro: 'ETRS89 LAEA (EPSG:3035)' },
  eqc: { en: 'Latitude / longitude drawn flat', ro: 'Latitudine / longitudine desenate plan' },
};
const localCache = new Map<string, LocalData | null>();
export async function preloadLocal(src?: string) {
  if (!src || localCache.has(src)) return;
  try { localCache.set(src, await (await fetch((await import('@orizont3d/data/data')).dataUrl(src))).json()); } catch { localCache.set(src, null); }
}
export const localData = (src?: string) => (src ? localCache.get(src) ?? null : null);

/** A stat for the table; a missing key reads "-". */
export const fmt = (v: number | undefined, lang: Lang, d = 2) => (typeof v === 'number' && Number.isFinite(v) ? v.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '-');
/** The city table's rows as text (the canvas draws them; the app's panel repeats them as a <table>). */
export function localRows(st: Record<string, number>, a: LocalCrs, b: LocalCrs, lang: Lang, labels: { scale: Record<Lang, string>; area: Record<Lang, string>; conv: Record<Lang, string>; dev: Record<Lang, string> }): [string, string, string][] {
  const r = (label: Record<Lang, string>, v: (k: LocalCrs) => string): [string, string, string] => [label[lang], v(a), v(b)];
  return [
    r(labels.scale, (k) => `×${fmt(st[`k_ns_${k}`], lang, 4)} / ×${fmt(st[`k_ew_${k}`], lang, 4)}`),
    r(labels.area, (k) => `×${fmt(st[`area_${k}`], lang, 4)}`),
    r(labels.conv, (k) => `${fmt(st[`conv_${k}`], lang, 2)}°`),
    r(labels.dev, (k) => `${fmt(st[`dev_${k}_m`], lang, 1)} m`),
  ];
}

/** The city in `a` blended to `b` at `t` in the box, on one scale fit to the larger of the two, then the table. */
export function drawLocal(g: Ctx, box: { x: number; y: number; w: number; h: number }, data: LocalData, a: LocalCrs, b: LocalCrs, t: number, lang: Lang, colors: { ui: string }, alpha = 1, labels?: { scale: Record<Lang, string>; area: Record<Lang, string>; conv: Record<Lang, string>; dev: Record<Lang, string> }, /** The small line under the names (what the drawing shows). */ dek?: string) {
  const A = data.systems[a], B = data.systems[b];
  if (!A || !B) return;
  const unit = Math.min(box.w, box.h) / 600, textH = Math.max(110, 0.32 * box.h), mapH = box.h - textH;
  g.save(); g.globalAlpha = alpha;
  g.fillStyle = PAPER; g.fillRect(box.x, box.y, box.w, box.h);
  const ext = (s: typeof A) => s.limit.reduce((m, [x, y]) => Math.max(m, Math.abs(x), Math.abs(y)), 1);
  const s = (Math.min(box.w, mapH) * 0.46) / Math.max(ext(A), ext(B)), cx = box.x + box.w / 2, cy = box.y + mapH / 2;
  const P = (pa: [number, number], pb: [number, number]): [number, number] => [cx + (pa[0] + (pb[0] - pa[0]) * t) * s, cy - (pa[1] + (pb[1] - pa[1]) * t) * s];
  g.save(); g.beginPath(); g.rect(box.x, box.y, box.w, mapH); g.clip();
  g.strokeStyle = INK2; g.lineWidth = Math.max(1, 0.8 * unit); g.globalAlpha = alpha * 0.7;
  A.roads.forEach((r, i) => { const rb = B.roads[i]; if (!rb) return; g.beginPath(); r.forEach((p, j) => { const q = P(p, rb[j]); if (j) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.stroke(); });
  g.globalAlpha = alpha; g.strokeStyle = INK; g.lineWidth = Math.max(1, 1.6 * unit);
  g.beginPath(); A.limit.forEach((p, j) => { const q = P(p, B.limit[j]); if (j) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.closePath(); g.stroke();
  g.fillStyle = '#a0522d'; g.beginPath(); g.arc(cx, cy, 3.5 * unit, 0, Math.PI * 2); g.fill();
  g.restore();
  // the names, then a small table from the stats: scale, area, convergence, left to Stereo 70
  let y = box.y + mapH + 8 * unit; const tx = box.x + 14 * unit, hs = 19 * unit, ns = 14 * unit;
  g.textBaseline = 'top'; g.textAlign = 'left'; g.fillStyle = INK; g.font = `600 ${hs}px ${colors.ui}`;
  g.fillText(`${LOCAL_NAME[a][lang]}  →  ${LOCAL_NAME[b][lang]}`, tx, y, box.w - 28 * unit); y += hs * 1.4;
  if (dek) {
    const ds = Math.max(14, ns); g.font = `400 ${ds}px ${colors.ui}`; g.fillStyle = INK2;
    const rows: string[] = []; let line = '';
    for (const word of dek.split(/\s+/)) { const next = line ? `${line} ${word}` : word; if (g.measureText(next).width <= box.w - 28 * unit || !line) line = next; else { rows.push(line); line = word; } }
    if (line) rows.push(line);
    for (const l of rows.slice(0, 2)) { g.fillText(l, tx, y); y += ds * 1.3; }
    y += 4 * unit; g.fillStyle = INK;
  }
  if (labels) {
    const st = data.stats, cols = [box.x + box.w * 0.36, box.x + box.w * 0.68];
    g.font = `500 ${ns}px ${colors.ui}`; g.fillStyle = INK2;
    g.fillText(LOCAL_NAME[a][lang].split(' (')[0], cols[0], y); g.fillText(LOCAL_NAME[b][lang].split(' (')[0], cols[1], y); y += ns * 1.35;
    for (const [label, va, vb] of localRows(st, a, b, lang, labels)) { g.fillStyle = INK2; g.fillText(label, tx, y); g.fillStyle = INK; g.fillText(va, cols[0], y); g.fillText(vb, cols[1], y); y += ns * 1.3; }
  }
  g.strokeStyle = INK2; g.lineWidth = Math.max(1, unit); g.globalAlpha = alpha; g.strokeRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1);
  g.restore();
}
