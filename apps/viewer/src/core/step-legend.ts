// A step's own legend in the clip, from the
// modules it shows (their legend items, as the app's legend has them) and a few lines of its own (what a circle's size
// means). `fx.stepLegend: { modules, max?, title?, extra? }`. Pure; drawn by ui/gap-legend.ts drawSwatchLegend.
import type { Lang } from './types';
import { petitionRadius } from './petition-radius';
import { budgetRadius, perResidentRadius } from './budget-radius';
import { KIT_OTHER, KIT_SUBTHEME, rampColour } from './kit-colors';
import { OTHER_PETITIONS, SUBTHEME_LABELS, SUBTHEMES } from './petition-labels';
import { heightPx, hexHeightM } from './kit-layers';
import { GENERIC, HEX_TREES, modelVariant, treeHeightM, treeModelRows, type HexTreesLook } from './hex-trees';

/** The nearest of 1, 2, 5 times a power of ten, in log distance: 97.5 gives 100, 48.8 gives 50, 6158 gives 5000. */
export function niceRound(v: number): number {
  if (!(v > 0)) return 0;
  const e = 10 ** Math.floor(Math.log10(v)); let best = e, d = Infinity;
  for (const m of [1, 2, 5, 10]) { const c = m * e, k = Math.abs(Math.log(c / v)); if (k < d) { d = k; best = c; } }
  return best;
}
/** The legend's values: the real maximum (rounded only when a round number is within 2 %), then the round fractions of it, each below the one before. */
export function maxAndFractions(max: number, fractions: number[] = [1, 0.5, 0.25]): number[] {
  const out: number[] = [];
  for (const f of fractions) { const v = f === 1 ? max : niceRound(max * f); if (v > 0 && (out.length === 0 || v < out[out.length - 1])) out.push(v); }
  return out;
}
/** The round values under a maximum, largest first: 5, 2, 1 times each power of ten below it (down to 10), the pool the legend draws its second circle (or prism) from. */
export function roundBelow(max: number): number[] {
  const out: number[] = [];
  for (let e = 10 ** Math.floor(Math.log10(max)); e >= 10; e /= 10) for (const m of [5, 2, 1]) if (m * e < max) out.push(m * e);
  return out;
}
/** What a legend needs from the frame: a manifest stat by 'layer.key', the measured height in frame pixels of a hexagon of `value` species at the real maximum's place, and the frame pixels per map pixel. */
export interface LegendCtx { stat?: (key: string) => number | undefined; prismPx?: (value: number) => number | null; mapScale?: number; /** The step's look (fx.hexTrees: the scale's two heights, the season), and the measured height in frame pixels of `metres` standing at the largest hexagon */ treeLook?: Pick<HexTreesLook, 'minM' | 'maxM' | 'autumn' | 'leaf'> & Partial<Pick<HexTreesLook, 'generic'>>; metresPx?: (metres: number) => number | null }

/** The camera the legend is read at: zoom, latitude, pitch (degrees). */
export interface LegendCam { zoom: number; lat: number; pitch: number }

/** `area`: a size legend of nested circles (kind 'area'), values and the map's own radius scale by name (AREA_SCALES), the unit on the last value. */
export interface StepLegendItem { label: Record<Lang, string>; color?: string; kind?: string; /** A tree row's model (core/tree-thumbs.ts key) */ model?: string; area?: { scale: string; values: number[]; unit: Record<Lang, string>; /** the real maximum from a manifest stat ('petitions.max_signatures'), the largest value, the others its round fractions */ maxFrom?: string; fractions?: number[] }; /** kind 'height': prisms of these values (candidates, any order), the unit said once */ height?: { values: number[]; unit: Record<Lang, string>; maxFrom?: string; fractions?: number[] }; /** kind 'trees': reference trees at the heights of the map's own scale (core/hex-trees.ts treeHeightM), the largest the real maximum of `maxFrom`; without that number, no row */ trees?: { unit: Record<Lang, string>; maxFrom: string; /** The model the reference trees are drawn with (core/hex-trees.ts model key; default the generic tree, the most frequent on the map) */ model?: string }; /** kind 'tree-models': a row per tree model on the map and the generic tree, from the manifest's numbers `<statPrefix><genus>` */ treeModels?: { statPrefix: string } }
export interface LegendRow { label: string; color: string; kind?: string; /** A 'cased' line's dark edge */ edge?: string; /** an 'area' row: the candidate circles, largest first (radius in px at 1080p, the map's own; the value; the value as written) and the unit, said once */ circles?: { r: number; value: number; text: string }[]; unit?: string; /** a 'height' row: the candidate prisms, largest first (height in px at 1080p on the map as seen, the value, its color, its text) */ prisms?: { h: number; value: number; color: string; text: string }[]; /** a 'trees' row: the reference trees, largest first (height in px at 1080p on the map as seen, the number of species, its text) */ trees?: { h: number; value: number; text: string }[]; /** A 'tree' or 'trees' row's model, the key of its picture (core/tree-thumbs.ts) */ model?: string; /** frame pixels per 1080p pixel for the sizes of this row (measured on the map: 1 for prisms already in frame pixels); absent = the frame's height / 1080 */ scale?: number; /** the real maximum and its place, for the mark on the map */ max?: { value: number; text: string } }
/** The radius scales of the maps' proportional circles, by name: the legend uses the map's own function. */
export const AREA_SCALES: Record<string, (v: number) => number> = { petitions: petitionRadius, budget: budgetRadius, 'per-resident': perResidentRadius };
export interface StepLegendFx { modules?: string[]; /** at most this many items of the modules (the long ones go last) */ max?: number; title?: Record<Lang, string>; extra?: StepLegendItem[] }

export const stepLegendOf = (fx: unknown): StepLegendFx | null => {
  const v = (fx as { stepLegend?: StepLegendFx } | undefined)?.stepLegend;
  return v && typeof v === 'object' ? v : null;
};

/** The legend's rows in the clip's language: the modules' items (up to `max`, none that has no color) then the step's own. */
export function stepLegendItems(spec: StepLegendFx, moduleItems: (id: string) => StepLegendItem[], lang: Lang, cam?: LegendCam, ctx?: LegendCtx): LegendRow[] {
  const fromModules = (spec.modules ?? []).flatMap((id) => moduleItems(id)).filter((i) => i.color).slice(0, spec.max ?? 8);
  const look = ctx?.treeLook ?? HEX_TREES;
  // A 'tree-models' item becomes a row per model the manifest counts, and the generic tree
  // A 'petition-subthemes' item becomes a row per subtheme, in the pack's own colors (core/kit-colors.ts KIT_SUBTHEME)
  const extra = (spec.extra ?? []).flatMap((i): StepLegendItem[] => (i.treeModels ? treeModelRows((k) => ctx?.stat?.(k), i.treeModels.statPrefix, lang, look).map((r) => ({ label: { en: r.label, ro: r.label }, color: r.color, kind: r.kind, model: r.model })) 
    : i.kind === 'petition-subthemes' ? [...SUBTHEMES.map((id) => ({ label: SUBTHEME_LABELS[id], color: KIT_SUBTHEME[id].fill, kind: 'point' })), { label: OTHER_PETITIONS, color: KIT_OTHER, kind: 'point' }] : [i]));
  return [...fromModules, ...extra].map((i0) => {
    const fn = i0.area ? AREA_SCALES[i0.area.scale] : undefined;
    const fmtN = (v: number) => new Intl.NumberFormat(lang === 'ro' ? 'ro-RO' : 'en-GB').format(v);
    // A label may name a manifest number ({budget_neighbors.b1}), never typed: the choropleth's class breaks
    const i = /\{[\w.-]+\}/.test(i0.label[lang]) ? { ...i0, label: { ...i0.label, [lang]: i0.label[lang].replace(/\{([\w.-]+)\}/g, (m, k: string) => { const v = ctx?.stat?.(k); return v === undefined ? m : fmtN(v); }) } } : i0;
    const aMax = i.area?.maxFrom ? ctx?.stat?.(i.area.maxFrom) : undefined;
    const aVals = i.area ? (aMax ? [aMax, ...(i.area.fractions?.length === 1 ? [] : roundBelow(aMax))] : i.area.values) : [];   // Fractions [1] = the maximum alone
    const circles = i.area && fn ? [...aVals].sort((a, b) => b - a).map((v) => ({ r: fn(v), value: v, text: fmtN(v) })) : undefined;
    const hMax = i.height?.maxFrom ? ctx?.stat?.(i.height.maxFrom) : undefined;
    const hVals = i.height ? (hMax ? [hMax, ...roundBelow(hMax)] : i.height.values) : [];
    // measured on the map when the frame can (the largest hexagon's own projected height, the others in proportion to their height), else the formula at the camera
    const formulaPx = hMax && cam ? heightPx(hexHeightM(hMax), cam.zoom, cam.lat, cam.pitch) : null;
    const measured = hMax ? ctx?.prismPx?.(hMax) ?? null : null;
    // a projection that is not the map's (the globe's transform, a stale matrix) gives a height far from the formula's or not a number: it is ignored, the formula is used
    const maxPx = measured !== null && Number.isFinite(measured) && measured > 0 && (formulaPx === null || (measured > formulaPx / 4 && measured < formulaPx * 4)) ? measured : null;
    const prisms = i.height && (cam || maxPx !== null) ? [...hVals].sort((a, b) => b - a).map((v) => ({
      h: maxPx !== null && hMax ? (hexHeightM(v) / hexHeightM(hMax)) * maxPx : heightPx(hexHeightM(v), cam!.zoom, cam!.lat, cam!.pitch), value: v, color: rampColour(v), text: fmtN(v) })) : undefined;
    // The reference trees: the map's own scale (treeHeightM) at the real maximum and the round values under it; measured on the map when the frame can, else the formula at the camera
    const tMax = i.trees ? ctx?.stat?.(i.trees.maxFrom) : undefined;
    const tFormula = tMax && cam ? heightPx(treeHeightM(tMax, tMax, look), cam.zoom, cam.lat, cam.pitch) : null;
    const tMeasured = tMax ? ctx?.metresPx?.(treeHeightM(tMax, tMax, look)) ?? null : null;
    const tPx = tMeasured !== null && Number.isFinite(tMeasured) && tMeasured > 0 && (tFormula === null || (tMeasured > tFormula / 4 && tMeasured < tFormula * 4)) ? tMeasured : null;
    const trees = tMax && (cam || tPx !== null) ? [tMax, ...roundBelow(tMax)].map((v) => ({
      h: tPx !== null ? (treeHeightM(v, tMax, look) / treeHeightM(tMax, tMax, look)) * tPx : heightPx(treeHeightM(v, tMax, look), cam!.zoom, cam!.lat, cam!.pitch), value: v, text: fmtN(v) })) : undefined;
    const scale = (prisms && maxPx !== null) || (trees && tPx !== null) ? 1 : circles && ctx?.mapScale ? ctx.mapScale : undefined;
    const maxMark = tMax ? { value: tMax, text: `${fmtN(tMax)} ${i.trees!.unit[lang]}` } : aMax ? { value: aMax, text: `${fmtN(aMax)} ${i.area!.unit[lang]}` } : hMax ? { value: hMax, text: `${fmtN(hMax)} ${i.height!.unit[lang]}` } : undefined;
    const model = i.model ?? (i.trees ? modelVariant(i.trees.model ?? GENERIC, { generic: look.generic ?? HEX_TREES.generic }) : undefined);
    return { label: i.label[lang], color: i.color ?? '', ...(model ? { model } : {}), ...(i.kind ? { kind: i.kind } : {}), ...((i as { edge?: string }).edge ? { edge: (i as { edge?: string }).edge } : {}), ...(circles ? { circles, unit: i.area!.unit[lang] } : {}), ...(prisms ? { prisms, unit: i.height!.unit[lang] } : {}), ...(trees ? { trees, unit: i.trees!.unit[lang] } : {}), ...(scale !== undefined ? { scale } : {}), ...(maxMark ? { max: maxMark } : {}) };
  });
}

/** Where the nested circles and their values stand. The circles share their base
 *  (the lowest line), each value's dotted line leaves the TOP of its circle, and a value stays only if its line is at least one
 *  row (`rowH`) from the lines of the larger ones already kept: when two do not fit, the larger stays (as the chart's notes).
 *  `S` scales the 1080p radii to the frame. The unit is said once, at the largest value kept. Pure. */
export function sizeLegendLayout(circles: { r: number; value: number }[], S: number, rowH: number): { kept: { r: number; value: number; top: number; unit: boolean }[]; height: number } {
  const rMax = Math.max(0, ...circles.map((c) => c.r)) * S, base = 2 * rMax;
  const kept: { r: number; value: number; top: number; unit: boolean }[] = [];
  for (const c of [...circles].sort((a, b) => b.value - a.value)) {
    const top = base - 2 * c.r * S;
    if (kept.every((k) => Math.abs(k.top - top) >= rowH)) kept.push({ r: c.r * S, value: c.value, top, unit: kept.length === 0 });
  }
  return { kept, height: Math.max(base, kept.length ? Math.max(...kept.map((k) => k.top)) + rowH * 0.5 : 0) };
}

/** The height legend's layout: prisms side by side on one base, the tallest first; each value's dotted
 *  line leaves the TOP of its prism to the right, and a value stays only if its line is a row (`rowH`) from the larger ones kept; the unit once, on the largest.
 *  `S` scales the 1080p pixels to the frame. Pure. */
export function heightLegendLayout(prisms: { h: number; value: number }[], S: number, rowH: number): { kept: { h: number; value: number; top: number; unit: boolean }[]; height: number } {
  const hMax = Math.max(0, ...prisms.map((p) => p.h)) * S;
  const kept: { h: number; value: number; top: number; unit: boolean }[] = [];
  for (const p of [...prisms].sort((a, b) => b.value - a.value)) {
    const top = hMax - p.h * S;
    if (kept.every((k) => Math.abs(k.top - top) >= rowH)) kept.push({ h: p.h * S, value: p.value, top, unit: kept.length === 0 });
  }
  return { kept, height: hMax };
}
