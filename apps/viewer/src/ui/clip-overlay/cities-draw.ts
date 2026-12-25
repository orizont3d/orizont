// The step's fixed blocks drawn (ui/clip-overlay/cities-layout.ts): the compact legend block (`fx.stepLegend.block`),
// the ranking panel at the right (`fx.rankPanel`, 16:9 only) and the city labels with straight pins (`fx.cityLabels`).
// Every block fades with the step and never moves. `citiesScene` is the one place the positions come from, for the
// drawing and the tests.
import type { Story, StoryStep } from '../../core/stories';
import type { Lang } from '../../core/types';
import type { Format } from '../../core/series-cards';
import { fillNumbers, type Manifest, type Series } from '@orizont3d/data/manifest';
import { stepLegendItems, stepLegendOf } from '../../core/step-legend';
import { legendItems } from './legend-items';
import { strokeLeader } from '../leader';
import { blockLayout, citiesFrame, cityRadius, placeCityLabels, rankLayout, type BlockLayout, type BlockPart, type CitiesFrame, type CityLabelOut, type LabelMemo, type Measure, type R, type RankLayout } from './cities-layout';
import type { CardColors } from '../draw-cards';
import type { Ctx } from './step-at-time';

export interface BlockSpec { row: Record<Lang, string>[] }
export const blockSpecOf = (step: StoryStep | undefined): BlockSpec | null => { const b = (stepLegendOf(step?.fx) as { block?: BlockSpec } | null)?.block; return b && Array.isArray(b.row) ? b : null; };
export const rankPanelOf = (step: StoryStep | undefined): { series: string } | null => { const r = (step?.fx as { rankPanel?: { series?: string } } | undefined)?.rankPanel; return r && typeof r.series === 'string' ? { series: r.series } : null; };
export const cityLabelsOf = (step: StoryStep | undefined): { from: string } | null => { const r = (step?.fx as { cityLabels?: { from?: string } } | undefined)?.cityLabels; return r && typeof r.from === 'string' ? { from: r.from } : null; };

const statOf = (manifest: unknown, key: string): unknown => { const [layer, k] = key.split('.'); return (manifest as Record<string, { stats?: Record<string, unknown> }> | null)?.[layer]?.stats?.[k]; };

/** The block's title and parts from the step's legend: the module's swatches on one row (labels from `block.row`, numbers from keys), then the
 *  step's own items in their order (texts, the circle sizes). */
export function blockParts(step: StoryStep, clip: Story, manifest: unknown, lang: Lang): { title: string; parts: BlockPart[] } | null {
  const spec = stepLegendOf(step.fx), block = blockSpecOf(step);
  if (!spec || !block) return null;
  const num = (k: string) => { const v = statOf(manifest, k); return typeof v === 'number' ? v : undefined; };
  const rows = stepLegendItems({ ...spec, max: 99 }, (id) => legendItems(id, clip) ?? [], lang, undefined, { stat: num });
  const swatches = rows.filter((r) => r.color && !r.circles && r.kind !== 'text');
  const fill = (t: string) => fillNumbers(t, manifest as Manifest, lang);
  const parts: BlockPart[] = [{ kind: 'row', items: block.row.map((l, k) => ({ label: fill(l[lang]), color: swatches[k]?.color ?? '#999' })) }];
  for (const r of rows.filter((x) => !swatches.includes(x))) {
    if (r.circles) parts.push({ kind: 'area', label: r.label, circles: r.circles, unit: r.unit ?? '' });
    else if (r.label) parts.push({ kind: 'text', label: r.label });
  }
  return { title: fill(spec.title?.[lang] ?? ''), parts };
}

/** The sides each label tries first: away from the country's middle (Bucharest right or under, Sibiu and Timișoara left, Cluj-Napoca above,
 *  Florești left of Cluj-Napoca's circle, its pin crossing it). */
const PREFER: Record<string, ('right' | 'left' | 'top' | 'bottom')[]> = { bucuresti: ['right', 'bottom', 'top', 'left'], sibiu: ['left', 'bottom', 'right', 'top'], 'cluj-napoca': ['top', 'right', 'left', 'bottom'], timisoara: ['left', 'bottom', 'top', 'right'], floresti: ['left', 'bottom', 'top', 'right'] };

export interface CitiesScene { block: BlockLayout; frame: CitiesFrame; rank: RankLayout | null; labels: CityLabelOut[]; missing: string[]; circles: { at: [number, number]; r: number }[] }

/** Everything the step shows, in frame pixels. `project` gives a place's frame position (px), `S` frame px per map px; `top` under the title /
 *  info label, `cueTop` the cue box's highest top over the step. */
export function citiesScene(w: number, h: number, format: Format, step: StoryStep, clip: Story, manifest: unknown, lang: Lang, measure: Measure, top: number, cueTop: number, project: ((p: [number, number]) => [number, number] | null) | null, S: number, extra: R[] = []): CitiesScene | null {
  const bp = blockParts(step, clip, manifest, lang);
  if (!bp) return null;
  // The legend's sample circles on the map's own scale (`S`, the same as the circles and their labels)
  const block = blockLayout(w, h, format, top, bp.title, bp.parts, measure, S);
  const frame = citiesFrame(w, h, format, top, cueTop, block.rect);
  let rank: RankLayout | null = null;
  const rp = rankPanelOf(step);
  if (rp && frame.rank) {
    const [layer, id] = rp.series.split('.');
    const sr = (manifest as Record<string, { series?: (Series & { labelOnly?: number[] })[] }> | null)?.[layer]?.series?.find((x) => x.id === id);
    if (sr) {
      const names = sr.x.map((x, i) => sr.xl?.[lang]?.[i] ?? String(x)), vals = sr.values.map((v) => (typeof v === 'number' ? v : 0));
      const nf = new Intl.NumberFormat(lang === 'ro' ? 'ro-RO' : 'en-US', { maximumFractionDigits: 0 });
      rank = rankLayout(frame.rank, sr.label[lang], names, vals, sr.labelOnly ?? [], sr.current, (v) => nf.format(v), measure, h);
    }
  }
  const obstacles: R[] = [block.rect, ...(frame.register ? [frame.register] : []), ...(rank ? [rank.rect] : []), ...extra];
  const { labels, missing, circles } = cityLabelsScene(step, manifest, lang, measure, frame.zone, obstacles, project, S, h);
  return { block, frame, rank, labels, missing, circles };
}

// The place each label had on the frame before, per step (the labels keep it while it stays clear) (keyed by the
// step's camera and whether it has the block: the step with a later legend is rebuilt on every frame)
const MEMOS = new Map<string, LabelMemo>();
const memoOf = (step: StoryStep): LabelMemo => { const key = `${JSON.stringify(step.cam ?? null)}|${blockSpecOf(step) ? 'block' : 'plain'}`; let m = MEMOS.get(key); if (!m) { m = new Map(); MEMOS.set(key, m); } return m; };

/** The labels of `fx.cityLabels` (and every circle, as the labels' obstacles) in `zone`, clear of `obstacles`. */
export function cityLabelsScene(step: StoryStep, manifest: unknown, lang: Lang, measure: Measure, zone: R, obstacles: R[], project: ((p: [number, number]) => [number, number] | null) | null, S: number, h: number): { labels: CityLabelOut[]; missing: string[]; circles: { at: [number, number]; r: number }[] } {
  const circles: { at: [number, number]; r: number }[] = [];
  const cl = cityLabelsOf(step);
  if (!cl || !project) return { labels: [], missing: [], circles };
  const all = statOf(manifest, `${cl.from}.circles`) as { slug: string; lng: number; lat: number; mean_lei_m: number; mean_per_resident: number }[] | undefined;
  const want = statOf(manifest, `${cl.from}.map_labels`) as { slug: string; en: string; ro: string; value: number; lng: number; lat: number; mean_lei_m: number; reference: boolean }[] | undefined;
  const pos = new Map<string, { at: [number, number]; r: number }>();
  for (const c of all ?? []) { const p = project([c.lng, c.lat]); if (p) { const v = { at: p, r: cityRadius(c.mean_per_resident, S) }; pos.set(c.slug, v); circles.push(v); } }
  const host = pos.get('cluj-napoca');
  // the labels in order of need: Bucharest (what it sums) and Cluj-Napoca first, then Florești, Sibiu, Timișoara
  const ORDER = ['bucuresti', 'cluj-napoca', 'floresti', 'sibiu', 'timisoara'], rank0 = (x: string) => (ORDER.indexOf(x) < 0 ? 99 : ORDER.indexOf(x));
  const ins = [...(want ?? [])].sort((a, b) => rank0(a.slug) - rank0(b.slug)).flatMap((l) => { const p = l.reference ? project([l.lng, l.lat]) : pos.get(l.slug)?.at ?? null; if (!p) return []; const nm = l[lang], par = nm.indexOf(' ('); return [{ slug: l.slug, text: par > 0 ? `${nm.slice(0, par)} ${l.value} lei\n${nm.slice(par + 1)}` : `${nm} ${l.value} lei`, at: p, r: l.reference ? 4 * S : pos.get(l.slug)!.r, reference: l.reference, ...(PREFER[l.slug] ? { prefer: PREFER[l.slug] } : {}), ...(l.reference && host ? { host } : {}) }]; });
  const { placed, missing } = placeCityLabels(ins, circles, zone, obstacles, Math.max(14 * (h / 1080), 14), measure, memoOf(step));
  return { labels: placed, missing, circles };
}

/** The legend block. */
export function drawBlock(g: Ctx, b: BlockLayout, c: CardColors, alpha: number) {
  if (alpha <= 0) return;
  const { size, small } = b;
  g.save();
  g.globalAlpha = 0.9 * alpha; g.fillStyle = c.panel; g.fillRect(b.rect.x, b.rect.y, b.rect.w, b.rect.h);
  g.globalAlpha = alpha; g.textBaseline = 'top'; g.textAlign = 'left'; g.fillStyle = c.text;
  g.font = `600 ${size}px ${c.ui}`; g.fillText(b.title.text, b.title.x, b.title.y);
  g.strokeStyle = c.text; g.lineWidth = Math.max(1, size * 0.06);
  for (const p of b.parts) {
    if (p.kind === 'row') {
      g.font = `500 ${size}px ${c.ui}`;
      for (const it of p.items) { const d = size * 0.8; g.fillStyle = it.color; g.beginPath(); g.arc(it.x + d / 2, p.y + size * 0.55, d * 0.45, 0, Math.PI * 2); g.fill(); g.stroke(); g.fillStyle = c.text; g.fillText(it.label, it.x + d + size * 0.35, p.y); }
    } else if (p.kind === 'text') {
      g.font = `500 ${small}px ${c.ui}`; g.fillStyle = c.text; p.lines.forEach((t, k) => g.fillText(t, b.title.x, p.y + k * small * 1.3));
    } else {
      g.font = `600 ${size}px ${c.ui}`; g.fillStyle = c.text; g.fillText(p.label, p.cx - p.kept[0].r, p.y);
      g.font = `500 ${size}px ${c.ui}`;
      const lw = Math.max(1.2, size * 0.08);
      for (const k of p.kept) {
        g.beginPath(); g.arc(p.cx, p.base - k.r, k.r, 0, Math.PI * 2); g.lineWidth = lw; g.strokeStyle = c.text; g.stroke();
        g.setLineDash([lw * 2, lw * 2]); g.beginPath(); g.moveTo(p.cx, k.top); g.lineTo(p.lineX, k.top); g.stroke(); g.setLineDash([]);
        g.textBaseline = 'middle'; g.fillText(k.text, p.textX, k.top); g.textBaseline = 'top';
      }
    }
  }
  g.restore();
}

/** The ranking panel. */
export function drawRank(g: Ctx, r: RankLayout, c: CardColors, accent: string, alpha: number) {
  if (alpha <= 0 || !r.fits) return;
  g.save();
  g.globalAlpha = 0.9 * alpha; g.fillStyle = c.panel; g.fillRect(r.rect.x, r.rect.y, r.rect.w, r.rect.h);
  g.globalAlpha = alpha; g.textBaseline = 'top'; g.textAlign = 'left';
  g.fillStyle = c.text; g.font = `600 ${r.font}px ${c.ui}`;
  r.title.lines.forEach((t, k) => g.fillText(t, r.rect.x + r.font * 0.6, r.title.y + k * r.font * 1.3));
  for (const row of r.rows) {
    g.fillStyle = row.accent ? accent : c.muted ?? '#888'; g.globalAlpha = alpha * (row.accent ? 1 : 0.6); g.fillRect(row.x, row.y, row.w, row.h); g.globalAlpha = alpha;
    if (row.label) { g.fillStyle = row.accent ? accent : c.text; g.font = `${row.accent ? 700 : 500} ${r.font}px ${c.ui}`; g.textBaseline = 'middle'; g.fillText(row.label.text, row.label.x, row.label.y + row.h / 2); g.textBaseline = 'top'; }
  }
  g.restore();
}

/** The labels with their straight pins (ui/leader.ts). */
export function drawCityLabels(g: Ctx, labels: CityLabelOut[], font: number, c: CardColors, alpha: number) {
  if (alpha <= 0) return;
  g.save(); g.globalAlpha = alpha;
  for (const l of labels) {
    g.strokeStyle = c.text; g.lineWidth = Math.max(1, font * 0.08); strokeLeader(g, l.from, l.to, l.first);
    g.globalAlpha = 0.9 * alpha; g.fillStyle = c.panel; g.fillRect(l.box.x, l.box.y, l.box.w, l.box.h); g.globalAlpha = alpha;
    g.fillStyle = c.text; g.textBaseline = 'top'; g.textAlign = 'left'; l.text.split('\n').forEach((t, k) => { g.font = `${k ? 500 : 600} ${font}px ${c.ui}`; g.fillText(t, l.box.x + font * 0.3, l.box.y + font * 0.1 + k * font * 1.25); });
  }
  g.restore();
}
