// A step's own legend in the clip frame (`fx.stepLegend`): the swatch legend of its modules' colors, the size legend
// (nested circles), the height legend (prisms), and the marks on the map for the largest object of each. Out of
// draw-clip-frame.ts so that it can be tested: every step that declares a legend draws it.
import { type Story, type StoryStep } from '../../core/stories';
import { type Lang } from '../../core/types';
import { modules } from '../../core/modules';
import { hexHeightM } from '../../core/kit-layers';
import { hexTreesLook, treeHeightM } from '../../core/hex-trees';
import { drawTreeLegend } from '../tree-legend';
import { stepLegendItems, stepLegendOf } from '../../core/step-legend';
import { legendFoot, shortLineLayout, cueRectNow } from '../clip-short';
import { fillMarked, fillNumbers } from '@orizont3d/data/manifest';
import { drawHeightLegend, drawMaxMark, drawSizeLegend, drawSwatchLegend, gapLegendBox, legendTopNow, maxMarkBox, noteLegendRect, noteTopLegendRect, takeLegendRects, topLegendRectNow, type LegendRect } from '../gap-legend';
import { treeLabelAnchorsNow } from '../../core/tree-labels';
import { drawTreeLabels } from './tree-labels-draw';
import { petitionGroupsOf, petitionPhaseAt, petitionRowsOf } from '../../core/petition-pack';
import { petitionSizeLegendOf } from './petition-size-legend';
import { legendItems } from './legend-items';
import { blockSpecOf, citiesScene, cityLabelsOf, cityLabelsScene, drawBlock, drawCityLabels, drawRank } from './cities-draw';
import { safeInsets } from '../../core/series-cards';
import type { Ctx } from './step-at-time';
import type { ElementId } from '../../core/step-elements';
import { scaleBarBox } from './draw-frame-source';
import { sourceRow } from '../clip-layout';
import { scaleBarAt } from '../../core/scale';
import { isBistro } from './bistro';
import type { CardColors } from '../draw-cards';
import type { Format } from '../../core/series-cards';

export interface StepLegendFrame {
  cam?: number[]; manifest: unknown; mapSize?: [number, number]; captions?: boolean;
  projectPrism?: (p: [number, number], hMetres: number) => { base: [number, number]; top: [number, number] } | null;
  project?: (p: [number, number]) => [number, number] | null;
  /** false under reduced motion (the petitions' pack: no flight) */ grow?: boolean;
}
export interface StepLegendArgs { step: StoryStep; clip: Story; time: number; startNow: number; quiet: number; lang: Lang; colors: CardColors; rows: number; f: StepLegendFrame;
  /** Where each part is drawn, by its name (the frame's own elements); none: on `g`. */ part?: <T>(id: ElementId, on: Ctx, draw: (g: Ctx) => T) => T | undefined }

/** Draws the step's legend (nothing for a step without `fx.stepLegend`); returns whether it drew. */
/** `fx.stepLegendAfter: { at,...a stepLegend }` takes the legend's place from `at` seconds into the step (0.3 s
 * crossfade); the block and the ranking give way to it. */
export function drawStepLegend(g: Ctx, w: number, h: number, format: Format, p: StepLegendArgs): boolean {
  const after = (p.step.fx as { stepLegendAfter?: { at: number } } | undefined)?.stepLegendAfter;
  if (!after) return drawStepLegendOne(g, w, h, format, p);
  const u = p.time - p.startNow, k = Math.max(0, Math.min(1, (u - after.at + 0.15) / 0.3));
  const { at: _at, ...spec2 } = after as { at: number } & Record<string, unknown>;
  const stepB = { ...p.step, fx: { ...(p.step.fx as object), stepLegend: spec2, rankPanel: undefined } } as StoryStep;
  let drew = false;
  if (k < 1) drew = drawStepLegendOne(g, w, h, format, { ...p, quiet: p.quiet * (1 - k) }) || drew;
  if (k > 0) drew = drawStepLegendOne(g, w, h, format, { ...p, step: stepB, quiet: p.quiet * k }) || drew;
  return drew;
}
function drawStepLegendOne(g: Ctx, w: number, h: number, format: Format, p: StepLegendArgs): boolean {
  const { step, clip, time, startNow, quiet, lang, colors, rows, f } = p;
  const spec = stepLegendOf(step.fx);
  if (!spec) return false;
  const part = p.part ?? (<T,>(_id: ElementId, on: Ctx, draw: (g: Ctx) => T): T => draw(on));
  const u = time - startNow, a = Math.max(0, Math.min(1, u / 0.4, (step.duration - u) / 0.4));
  // The legend as ONE fixed block, the ranking panel at the right, the labels with pins
  // (ui/clip-overlay/cities-draw.ts)
  if (blockSpecOf(step)) {
    const measure = (t: string, px: number, bold = false) => { g.font = `${bold ? 600 : 500} ${px}px ${colors.ui}`; return g.measureText(t).width; };
    const top = legendTopNow() || gapLegendBox(w, h, format).y, cueTop = cueTopOfStep(g, w, h, format, step, lang, f.manifest, colors.ui, rows);
    const k = (step.fx as { circleScale?: number } | undefined)?.circleScale ?? 1, S = (f.mapSize ? h / f.mapSize[1] : h / 1080) * k;
    const project = f.project ? (p: [number, number]): [number, number] | null => { const q = f.project!(p); return q ? [q[0] * w, q[1] * h] : null; } : null;
    const bar = scaleBarObstacle(g, w, h, format, p);
    const bottom = Number.isFinite(cueTop) ? cueTop : Math.min(h, bar ? bar.y : h);
    const sc = citiesScene(w, h, format, step, clip, f.manifest, lang, measure, top, bottom, project, S, [...(bar ? [bar] : []), ...citiesAvoid]);
    if (!sc) return false;
    noteLegendRect(sc.block.rect); noteTopLegendRect(sc.block.rect);
    if (sc.rank?.fits) noteLegendRect(sc.rank.rect);
    // With `fx.rankPanel.at` the legend block shows first, the ranking takes its turn from `at` s (0.3 s crossfade)
    const rAt = (step.fx as { rankPanel?: { at?: number } } | undefined)?.rankPanel?.at, kr = rAt === undefined ? 1 : Math.max(0, Math.min(1, (u - rAt + 0.15) / 0.3));
    part('stepLegend', g, (g) => drawBlock(g, sc.block, colors, a * quiet * (rAt === undefined ? 1 : 1 - kr)));
    if (sc.rank) { const rank = sc.rank; part('rankPanel', g, (g) => drawRank(g, rank, colors, colors.accent, a * quiet * kr)); }
    part('legendMarks', g, (g) => drawCityLabels(g, sc.labels, Math.max(14 * (h / 1080), 14), colors, a * quiet));
    return true;
  }
  const camNow = f.cam ?? (step.cam as number[] | undefined);
  const statOf = (key: string): number | undefined => { const [layer, k] = key.split('.'); const v = (f.manifest as Record<string, { stats?: Record<string, unknown> }> | null)?.[layer]?.stats?.[k]; return typeof v === 'number' ? v : undefined; };
  const mapSz = f.mapSize, hexAt = (): [number, number] | null => { const lng = statOf('species.a_max_lng'), lat = statOf('species.a_max_lat'); return lng !== undefined && lat !== undefined ? [lng, lat] : null; };
  // the largest hexagon's own height as the map shows it now (perspective and pitch), in frame pixels; null when the frame has no map to ask
  const prismPx = (value: number): number | null => {
    const at = hexAt(), pr = at && f.projectPrism && mapSz ? f.projectPrism(at, hexHeightM(value)) : null;
    return pr && mapSz ? Math.hypot((pr.top[0] - pr.base[0]) * mapSz[0], (pr.top[1] - pr.base[1]) * mapSz[1]) * (h / mapSz[1]) : null;
  };
  // A height of `metres` standing at the largest hexagon, as the map shows it now (the reference trees); a frame
  // without a map, or a projection that throws, gives null (the formula at the camera is used)
  const treeLook = hexTreesLook(step.fx);
  const metresPx = (metres: number): number | null => {
    try { const at = hexAt(), pr = at && f.projectPrism && mapSz ? f.projectPrism(at, metres) : null; return pr && mapSz ? Math.hypot((pr.top[0] - pr.base[0]) * mapSz[0], (pr.top[1] - pr.base[1]) * mapSz[1]) * (h / mapSz[1]) : null; } catch { return null; }
  };
  const safePrismPx = (value: number): number | null => { try { return prismPx(value); } catch { return null; } };
  const legendRows = stepLegendItems(spec, (id) => legendItems(id, clip) ?? [], lang, camNow ? { zoom: camNow[2], lat: camNow[1], pitch: camNow[4] ?? 0 } : undefined, { stat: statOf, prismPx: safePrismPx, treeLook, metresPx, ...(mapSz ? { mapScale: h / mapSz[1] } : {}) });
  // The title's numbers from the manifest too
  const title = fillNumbers(spec.title?.[lang] ?? modules[spec.modules?.[0] ?? '']?.title[lang] ?? '', (f.manifest ?? null) as never, lang);
  const plain = legendRows.filter((r) => !r.circles && !r.prisms && !r.trees);
  noteTopLegendRect(null);
  if (plain.length) part('stepLegend', g, (g) => drawSwatchLegend(g, w, h, format, title, plain, colors, a * quiet, isBistro(clip)));
  const sizeRow = legendRows.find((r) => r.circles), heightRow = legendRows.find((r) => r.prisms), treeRow = legendRows.find((r) => r.trees);
  // Each block on its own: a mark that cannot be projected (a transform without the matrix, a map being restyled) no
  // longer takes the legends drawn after it
  const safe = (what: string, draw: () => void) => { try { draw(); } catch (e) { console.error(`step legend: ${what} could not be drawn`, e); } };
  // In the tall formats the bottom legends stand above the TALLEST cue box of the step (measured)
  const foot = format === '16x9' ? legendFoot(w, h, format, f.captions, rows) : Math.min(legendFoot(w, h, format, f.captions, rows), cueTopOfStep(g, w, h, format, step, lang, f.manifest, colors.ui, rows) - 0.02 * h);
  // the mark on the map for each legend's largest object, so the largest value in the legend is visibly that object
  safe('the mark of the tallest hexagon', () => { if (heightRow?.max && f.projectPrism && mapSz) { const at = hexAt(), pr = at ? f.projectPrism(at, hexHeightM(heightRow.max.value)) : null; if (pr) { const t = heightRow.max.text; part('legendMarks', g, (g) => drawMaxMark(g, w, h, [pr.top[0] * w, pr.top[1] * h], t, colors, a * quiet)); } } });
  const packed = (step as { petitionPack?: unknown }).petitionPack ? true : (step as { districtPack?: unknown }).districtPack ? time - startNow > 0.6 : false;
  safe('the mark of the largest circle', () => { if (sizeRow?.max && f.project && !packed) { const lyr = (spec.extra ?? []).find((i) => i.area?.maxFrom)?.area?.maxFrom?.split('.')[0] ?? 'petitions', lng = statOf(`${lyr}.max_lng`), lat = statOf(`${lyr}.max_lat`), pt = lng !== undefined && lat !== undefined ? f.project([lng, lat]) : null; if (pt) { const big = sizeRow.circles?.[0]; const t = sizeRow.max.text; part('legendMarks', g, (g) => drawMaxMark(g, w, h, [pt[0] * w, pt[1] * h], t, colors, a * quiet, { lift: big ? big.r * (sizeRow.scale ?? h / 1080) : 0, rise: 3 })); } } });   // From the circle's top, higher, clear of its name
  // The mark on the tallest tree of the map (the hexagon with the most species)
  safe('the mark of the tallest tree', () => { if (treeRow?.max && f.projectPrism && mapSz) { const at = hexAt(), pr = at ? f.projectPrism(at, treeHeightM(treeRow.max.value, treeRow.max.value, treeLook)) : null; if (pr) { const t = treeRow.max.text; part('legendMarks', g, (g) => drawMaxMark(g, w, h, [pr.top[0] * w, pr.top[1] * h], t, colors, a * quiet)); } } });
  safe('the height legend', () => { if (heightRow) part('stepLegend', g, (g) => drawHeightLegend(g, w, h, format, heightRow, colors, a * quiet, foot)); });
  // On the petitions' step the size legend follows what the frame shows, the map phase's scale on the map, the pack's
  // own scale from the flight on, two round values (ui/clip-overlay/petition-size-legend.ts)
  safe('the size legend', () => {
    if (!sizeRow) return;
    if ((step as { petitionPack?: unknown }).petitionPack) {
      // A cut may leave the pack's size legend out (X: ~7.6 px in the feed, and it met the cue box)
      if ((clip.clip as { packSizeLegend?: boolean } | undefined)?.packSizeLegend === false) return;
      const rowsP = petitionRowsOf(f.manifest), m = petitionPhaseAt(Math.max(0, time - startNow - ((step as { petitionPack?: { delay?: number } }).petitionPack?.delay ?? 0)), f.grow === false, (step as { petitionPack?: { still?: number } }).petitionPack?.still).morph, nf = new Intl.NumberFormat(lang === 'ro' ? 'ro-RO' : 'en-US');
      const size = gapLegendBox(w, h, format).size, textW = (t: string) => { g.font = `500 ${size}px ${colors.ui}`; return g.measureText(t).width; };
      const measure = (t: string, px: number) => { g.font = `700 ${px}px ${colors.ui}`; return g.measureText(t).width; };
      const lg = petitionSizeLegendOf(w, h, format, rowsP, petitionGroupsOf(f.manifest), lang, m, foot, textW, measure, sizeRow.label, (v) => nf.format(v), sizeRow.unit ?? '');
      const fade = lg && !lg.clear ? Math.max(0, 1 - 3 * m) : 1;
      if (lg && fade > 0) part('stepLegend', g, (g) => drawSizeLegend(g, w, h, format, { ...sizeRow, circles: lg.values.map((v, i) => ({ r: lg.r[i], value: v, text: nf.format(v) })), scale: 1 }, colors, a * quiet * fade, foot, { right: lg.right }));
      return;
    }
    part('stepLegend', g, (g) => drawSizeLegend(g, w, h, format, sizeRow, colors, a * quiet, foot));
  });
  let treeRect: LegendRect | undefined;
  safe('the trees legend', () => { if (treeRow) treeRect = part('stepLegend', g, (g) => drawTreeLegend(g, w, h, format, treeRow, colors, a * quiet, foot)); });
  // 17:50: the species named on the map, on the tallest tree of each, clear of the legends, the cue box, the chapter
  // title and the tallest tree's mark
  safe('the species labels', () => {
    if (!treeLook.enabled || !f.projectPrism || !mapSz) return;
    const obstacles: LegendRect[] = [topLegendRectNow(), treeRect, cueRectNow(), legendTopNow() > 0 ? { x: 0, y: 0, w, h: legendTopNow() } : null].filter((r): r is LegendRect => !!r);
    if (treeRow?.max) { const at = hexAt(), pr = at ? f.projectPrism(at, treeHeightM(treeRow.max.value, treeRow.max.value, treeLook)) : null; const mb = pr ? maxMarkBox(g, w, h, [pr.top[0] * w, pr.top[1] * h], treeRow.max.text, colors) : null; if (mb) obstacles.push(mb); }
    part('legendMarks', g, (g) => drawTreeLabels(g, w, h, format, treeLabelAnchorsNow(), lang, (an) => { const pr = f.projectPrism!([an.lng, an.lat], an.hM); return pr ? [pr.top[0] * w, pr.top[1] * h] : null; }, obstacles, colors, a * quiet));
  });
  // A step without the block but with the cities' labels ("Where it went"): the same labels, clear of its legend and
  // the cue box
  safe('the cities labels', () => {
    if (!cityLabelsOf(step) || !f.project) return;
    const measure = (t: string, px: number, bold = false) => { g.font = `${bold ? 600 : 500} ${px}px ${colors.ui}`; return g.measureText(t).width; };
    const s = safeInsets(format), top = legendTopNow() || s.top * h, cueTop = cueTopOfStep(g, w, h, format, step, lang, f.manifest, colors.ui, rows);
    const zone = { x: s.left * w, y: top, w: w * (1 - s.left - s.right), h: (Number.isFinite(cueTop) ? cueTop : h * (1 - s.bottom)) - 12 - top };
    const k = (step.fx as { circleScale?: number } | undefined)?.circleScale ?? 1, S = (f.mapSize ? h / f.mapSize[1] : h / 1080) * k;
    const project = (p: [number, number]): [number, number] | null => { const q = f.project!(p); return q ? [q[0] * w, q[1] * h] : null; };
    const top0 = topLegendRectNow();
    const bar = scaleBarObstacle(g, w, h, format, { step, clip, time, startNow, quiet, lang, colors, rows, f });
    const sc = cityLabelsScene(step, f.manifest, lang, measure, zone, [...(top0 ? [top0] : []), ...(bar ? [bar] : []), ...citiesAvoid], project, S, h);
    part('legendMarks', g, (g) => drawCityLabels(g, sc.labels, Math.max(14 * (h / 1080), 14), colors, a * quiet));
  });
  return plain.length > 0 || !!sizeRow || !!heightRow || !!treeRow;
}

/** The rectangles the step's bottom-left legends WILL take, measured by running the real drawing on a context that only
 *  measures text (nothing is painted), so the cue box can keep clear of them before they are drawn. */
export function stepLegendRects(g: Ctx, w: number, h: number, format: Format, p: StepLegendArgs): LegendRect[] {
  const state: Record<string | symbol, unknown> = {};
  const dry = new Proxy(state, {
    get: (t, k) => (k === 'measureText' ? (txt: string) => { g.font = String(t.font ?? g.font); return g.measureText(txt); } : k in t ? t[k] : () => undefined),
    set: (t, k, v) => { t[k] = v; return true; },
  }) as unknown as Ctx;
  takeLegendRects();
  try { drawStepLegend(dry, w, h, format, { ...p, part: undefined, f: { ...p.f, project: undefined, projectPrism: undefined } as StepLegendArgs['f'] }); } catch { /* a legend that cannot be measured leaves no rectangle */ }
  return takeLegendRects();
}

const clearMemo = new WeakMap<object, Map<string, LegendRect[]>>();
/** The bottom-left legend rectangles of a step over its WHOLE duration (sampled at 7 moments, the union kept): the cue box keeps clear of the widest, so it
 *  never moves while the legend grows (the petitions' size legend follows the pack). Memoized per clip, step, format, size and language. */
export function stepLegendRectsOverStep(g: Ctx, w: number, h: number, format: Format, p: StepLegendArgs): LegendRect[] {
  let m = clearMemo.get(p.clip); if (!m) { m = new Map(); clearMemo.set(p.clip, m); }
  const key = `${p.clip.steps.indexOf(p.step)}|${format}|${w}x${h}|${p.lang}`;
  const hit = m.get(key); if (hit) return hit;
  const out: LegendRect[] = [];
  for (const k of [0.05, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95]) out.push(...stepLegendRects(g, w, h, format, { ...p, time: p.startNow + k * p.step.duration }));
  m.set(key, out);
  return out;
}

/** The highest top of the step's cue boxes (its `short` lines, numbers filled), as the cue box draws them; +Infinity without cues. */
let citiesAvoid: LegendRect[] = [];
export function setCitiesAvoid(rects: LegendRect[]) { citiesAvoid = rects; }

function scaleBarObstacle(g: Ctx, w: number, h: number, format: Format, p: StepLegendArgs): LegendRect | null {
  const { f, step, lang, colors, rows } = p;
  if (!f.cam) return null;
  const bar = scaleBarAt(f.cam[1], f.cam[2], 110, lang, f.cam[4] ?? 0);
  const b = scaleBarBox(g, w, h, format, bar, colors.mono, sourceRow(w, h, format, f.captions, rows).above, h / 1080, cueRectOfStep(g, w, h, format, step, lang, f.manifest, colors.ui, rows));
  const m = Math.max(4, 0.006 * h);
  return { x: b.x - m, y: b.y - m, w: b.w + 2 * m, h: b.h + 2 * m };
}

export function cueRectOfStep(g: Ctx, w: number, h: number, format: Format, step: StoryStep, lang: Lang, manifest: StepLegendFrame['manifest'], ui: string, rows: number): LegendRect | null {
  const measure = (t: string, font: string) => { g.font = font; return g.measureText(t).width; };
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const l of step.short ?? []) {
    const text = fillMarked(l.text[lang], (manifest ?? null) as never, lang);
    if (/\{[\w-]+\.[\w-]+\}/.test(text)) continue;
    const lay = shortLineLayout(w, h, format, text, ui, measure, rows, 0), r = lay.r;
    const eb = (step as { eyebrow?: unknown; chapter?: unknown }).eyebrow || (step as { chapter?: unknown }).chapter ? Math.max(14, lay.size * 0.62) * 1.7 + lay.size * 0.2 : 0;
    x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y - eb); x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h);
  }
  return Number.isFinite(x0) ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

export function cueTopOfStep(g: Ctx, w: number, h: number, format: Format, step: StoryStep, lang: Lang, manifest: StepLegendFrame['manifest'], ui: string, rows: number): number {
  const measure = (t: string, font: string) => { g.font = font; return g.measureText(t).width; };
  let top = Infinity;
  for (const l of step.short ?? []) {
    const text = fillMarked(l.text[lang], (manifest ?? null) as never, lang);
    if (/\{[\w-]+\.[\w-]+\}/.test(text)) continue;
    top = Math.min(top, shortLineLayout(w, h, format, text, ui, measure, rows, 0).r.y);
  }
  return top;
}
