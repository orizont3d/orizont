// 17:50: the tree species are named ON THE MAP, not in the legend: one small
// label per modeled species, on its tallest tree (the hexagon with the most species where that species is the most recorded tree),
// chosen from the data (species-trees-a.geojson), never by hand. The anchors (pure, from the hexagons' features), the registry the
// trees' layer fills (map/hex-trees.ts) and the overlay reads (ui/clip-overlay/tree-labels-draw.ts), and the placement: each label
// at the end of a pin from its tree's projected top (vertical then horizontal, ui/leader.ts), on the first side that keeps clear of
// the legends, the cue box, the other labels and the frame's edges. Pure.
import { GENERIC, modelOf, treeHeightM, type HexTreeFeature, type HexTreesLook } from './hex-trees';
import { TREE_SPECIES } from '../three/tree-species';
import type { Lang } from './types';

export interface TreeLabelAnchor { model: string; lng: number; lat: number; species: number; hM: number; id: string }

/** Per modeled species (the generic tree has no label), its tallest tree: the most species among the hexagons where it is the
 *  most recorded tree (a tie: the smaller id). Its height in meters is the map's (treeHeightM, the maximum of all hexagons). */
export function treeLabelAnchors(features: HexTreeFeature[], look: Pick<HexTreesLook, 'minM' | 'maxM'>): TreeLabelAnchor[] {
  const max = features.reduce((m, f) => Math.max(m, f.properties.species ?? 0), 0), best = new Map<string, HexTreeFeature>();
  for (const f of features) {
    const { model } = modelOf(f.properties.tree);
    if (model === GENERIC) continue;
    const b = best.get(model), s = f.properties.species ?? 0, bs = b?.properties.species ?? 0;
    if (!b || s > bs || (s === bs && f.properties.id < b.properties.id)) best.set(model, f);
  }
  return [...best.entries()].map(([model, f]) => ({ model, lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], species: f.properties.species ?? 0, hM: treeHeightM(f.properties.species, max, look), id: f.properties.id }));
}
/** The label's words: the species' short name in the clip's language ("Horse chestnut", "Castan"). */
export const treeLabelText = (model: string, lang: Lang) => TREE_SPECIES[model]?.label?.[lang] ?? (lang === 'ro' ? TREE_SPECIES[model]?.ro : TREE_SPECIES[model]?.en) ?? model;

let anchors: TreeLabelAnchor[] = [];
export const setTreeLabelAnchors = (a: TreeLabelAnchor[]) => { anchors = a; };
export const treeLabelAnchorsNow = () => anchors;

export type Box = { x: number; y: number; w: number; h: number };
const meet = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const area = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
export interface PlacedLabel { model: string; text: string; top: [number, number]; end: [number, number]; side: 'left' | 'right'; box: Box; clear: boolean }

/** Places the labels: from each tree's top (`top`, frame px) a pin up then sideways to the label (`size` its text size, `width`
 *  its text's width); the candidates right or left, 1.6 or 4 text sizes aside, rising 1.8 to 11 text sizes; the first whose box and pin keep clear
 *  of `obstacles`, of the labels placed before (and their pins) and inside `frame`; none clear: the one that overlaps least
 *  (`clear` false). The highest tree first. */
export function placeTreeLabels(items: { model: string; text: string; top: [number, number]; width: number }[], size: number, obstacles: Box[], frame: Box): PlacedLabel[] {
  const out: PlacedLabel[] = [], taken: Box[] = [...obstacles];
  const pad = size * 0.25;
  // the other trees' tops and the room straight above them (where their own pins rise): a label avoids covering them
  const columns = items.map((o) => ({ model: o.model, box: { x: o.top[0] - size * 0.3, y: o.top[1] - 4.5 * size, w: size * 0.6, h: 4.5 * size + size * 0.3 } }));
  for (const it of [...items].sort((a, b) => a.top[1] - b.top[1])) {
    const others = columns.filter((c) => c.model !== it.model).map((c) => c.box);
    let best: PlacedLabel | null = null, bestCost = Infinity;
    for (const rise of [1.8, 3, 4.5, 6.5, 8.5, 11]) for (const reach of [1.6, 4]) for (const side of ['right', 'left'] as const) {
      const dx = reach * size;
      const end: [number, number] = [it.top[0] + (side === 'right' ? dx : -dx), it.top[1] - rise * size];
      const tx = side === 'right' ? end[0] + size * 0.3 : end[0] - size * 0.3 - it.width;
      const box: Box = { x: tx - pad, y: end[1] - size * 0.7, w: it.width + 2 * pad, h: size * 1.4 };
      // the pin: its vertical and its horizontal leg, a little wide
      const pin: Box[] = [{ x: it.top[0] - 1, y: end[1], w: 2, h: it.top[1] - end[1] }, { x: Math.min(it.top[0], end[0]), y: end[1] - 1, w: Math.abs(end[0] - it.top[0]), h: 2 }];
      const inside = box.x >= frame.x && box.y >= frame.y && box.x + box.w <= frame.x + frame.w && box.y + box.h <= frame.y + frame.h;
      const cost = (inside ? 0 : 1e6) + taken.reduce((s, o) => s + area(box, o) + pin.reduce((q, p) => q + (meet(p, o) ? 50 : 0), 0), 0) + others.reduce((s, o) => s + (meet(box, o) ? 30 : 0), 0) + rise + reach;
      if (cost < bestCost) { bestCost = cost; best = { model: it.model, text: it.text, top: it.top, end, side, box, clear: inside && taken.every((o) => !meet(box, o) && pin.every((p) => !meet(p, o))) && others.every((o) => !meet(box, o)) }; }
      if (best?.clear) break;
    }
    if (best?.clear === false) { /* kept: the least overlap */ }
    if (best) { out.push(best); taken.push(best.box); }
  }
  return out;
}
