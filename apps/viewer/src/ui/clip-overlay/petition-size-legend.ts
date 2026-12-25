// The size legend of the environment petitions' step, to the scale of what the frame shows. On the map the map phase's
// radius (petition-pack-draw.ts mapRadius); from the flight on, the pack's on-screen radius (sqrt(signatures) times
// the pack's px per unit, per frame and format), the radius in between following the circles' own interpolation. Two
// nested round values, the larger the largest round value (1, 2, 5 times a power of ten, from the data's maximum
// rounded up) whose box fits under the pack bottom left, else beside it bottom right; the smaller a tenth of it. The
// box is the one ui/gap-legend.ts drawSizeLegend draws (the same formula).
import { gapLegendBox } from '../gap-legend';
import { safeInsets, type Format } from '../../core/series-cards';
import { isEnv, type PetitionGroup, type PetitionRow } from '../../core/petition-pack';
import type { Lang } from '../../core/types';
import { calloutBox, mapRadius, packFrame, packHeaderBottomNow, packLabelsOf } from './petition-pack-draw';

/** The round values from `max` rounded up (1, 2, 5 times a power of ten) down to 10, largest first. */
export function niceDescending(max: number): number[] {
  const all: number[] = [];
  for (let e = 10 ** Math.ceil(Math.log10(Math.max(10, max))); e >= 10; e /= 10) for (const m of [5, 2, 1]) all.push(m * e);
  const up = all.filter((v) => v >= max), first = up.length ? Math.min(...up) : all[0];
  return all.filter((v) => v <= first);
}
export interface PetitionSizeLegend { values: [number, number]; r: [number, number]; right: boolean; box: { x: number; y: number; w: number; h: number }; clear: boolean }
type Box = { x: number; y: number; w: number; h: number };
const meetsCircle = (b: Box, c: { x: number; y: number; r: number }) => { const dx = Math.max(b.x - c.x, 0, c.x - (b.x + b.w)), dy = Math.max(b.y - c.y, 0, c.y - (b.y + b.h)); return dx * dx + dy * dy < c.r * c.r; };
const meetsBox = (a: Box, b: { x0: number; y0: number; x1: number; y1: number }): boolean => a.x < b.x1 && b.x0 < a.x + a.w && a.y < b.y1 && b.y0 < a.y + a.h;

/** The box drawSizeLegend takes for a largest radius `rMax` (px) and labels as wide as `labelW`, its foot at `foot`, on the left or the right. */
export function sizeLegendBox(w: number, h: number, format: Format, rMax: number, titleW: number, labelW: number, foot: number, right: boolean): Box {
  const b = gapLegendBox(w, h, format), { size, pad } = b, x2off = rMax + Math.max(8, size * 0.6);
  const innerW = Math.max(titleW, rMax + x2off + size * 0.4 + labelW), bw = innerW + 2 * pad, bh = 2 * pad + size * 1.45 + size * 0.7 + 2 * rMax + size * 0.6;
  return { x: right ? w - safeInsets(format).right * w - bw : b.x, y: foot - bh, w: bw, h: bh };
}

/** The legend at morph `m` (0 on the map, 1 in the pack). `textW` measures a label at the legend's size; `measure` the pack's labels (for what to avoid). */
export function petitionSizeLegendOf(w: number, h: number, format: Format, rows: PetitionRow[], groups: PetitionGroup[], lang: Lang, m: number, foot: number,
  textW: (t: string) => number, measure: (t: string, size: number) => number, title: string, fmt: (v: number) => string, unit: string): PetitionSizeLegend | null {
  if (!rows.length) return null;
  const fr = packFrame(w, h, rows), k = fr.k, envMax = Math.max(0, ...rows.filter(isEnv).map((r) => r.sig)), allMax = Math.max(...rows.map((r) => r.sig));
  const rMap = (v: number) => mapRadius(v, h), rPack = (v: number) => Math.sqrt(v) * k;
  const labels = packLabelsOf(w, h, rows, groups, lang, measure).callouts.map(calloutBox), top = packHeaderBottomNow(w, h);
  const titleBox = { x0: fr.outer.x - fr.outer.r, x1: fr.outer.x + fr.outer.r, y0: fr.titleY - fr.size * 1.3, y1: fr.titleY + fr.size * 0.3 };
  const fits = (b: Box) => b.y >= top && b.x >= 0 && b.x + b.w <= w && !meetsCircle(b, fr.outer) && !labels.some((l) => meetsBox(b, l)) && !meetsBox(b, titleBox);
  const at = (v: number, rOf: (v: number) => number, right: boolean) => sizeLegendBox(w, h, format, rOf(v), textW(title), textW(`${fmt(v)} ${unit}`), foot, right);
  // on the map: the map phase's scale, every petition's maximum rounded up, and its tenth
  if (m <= 0) { const v = niceDescending(allMax)[0], box = at(v, rMap, false); return { values: [v, v / 10], r: [rMap(v), rMap(v / 10)], right: false, box, clear: true }; }
  // in the pack: the largest round value (from the environment's maximum rounded up) whose box fits bottom left, else bottom right; its tenth
  let pick: PetitionSizeLegend | null = null;
  for (const v of niceDescending(envMax)) for (const right of [false, true]) { const box = at(v, rPack, right); if (!pick && fits(box)) pick = { values: [v, v / 10], r: [rPack(v), rPack(v / 10)], right, box, clear: true }; }
  if (!pick) { const v = 100; pick = { values: [v, v / 10], r: [rPack(v), rPack(v / 10)], right: true, box: at(v, rPack, true), clear: false }; }
  if (m >= 1) return pick;
  // during the flight: the pack's values, each radius between its map size and its pack size as the circles fly
  const [a, b] = pick.values, r: [number, number] = [rMap(a) + (rPack(a) - rMap(a)) * m, rMap(b) + (rPack(b) - rMap(b)) * m];
  return { ...pick, r, box: sizeLegendBox(w, h, format, r[0], textW(title), textW(`${fmt(a)} ${unit}`), foot, pick.right) };
}
