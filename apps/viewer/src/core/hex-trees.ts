// The hexagons of the observations low and flat, and on each ONE tree: the tree species with the most records in the
// hexagon (pipeline/sources/species_trees.py, GBIF open licences), drawn with the app's tree models where the species
// or its genus has one, a generic tree otherwise (a tree species without a model, or no tree record at all). The
// tree's HEIGHT is the hexagon's number of species of every kind, on a scale between two heights (the hexagon with the
// most species the tallest); it is not the height of any tree. Pure: the mapping, the scale, where the trees stand and
// the legend's rows; the layer is three/ez-trees-layer.ts (one bark and one leaf InstancedMesh per model), wired in
// map/hex-trees.ts.
import type { PlacedTree, TreeLookBase } from './ez-trees';
import { hash01 } from './ez-trees';
import { ELEVATE_EPS, FLAT_EXTRA } from './kit-layers';
import { KIT_GREEN_LIGHT } from './kit-colors';
import { GENERIC_TREE, TREE_SPECIES } from '../three/tree-species';
import type { Lang } from './types';

/** The models, by the genus they stand for: the name on screen (English, Romanian), the genus, the species the model was
 *  shaped after and its leaf colors (summer, early November), read from three/tree-species.ts (never copied). */
export const TREE_MODELS: Record<string, { en: string; ro: string; genus: string; species: string[]; summer: string; autumn: string }> = Object.fromEntries(
  Object.entries(TREE_SPECIES).map(([k, t]) => [k, { en: t.en, ro: t.ro, genus: t.genus, species: t.species, summer: t.summer, autumn: t.autumn }]));
export const GENERIC = 'generic';
export type TreeMatch = 'species' | 'genus' | 'no-model' | 'no-record';

/** The model for a hexagon's most recorded tree species: the species' own model, else its genus' model, else the generic
 *  tree; `by` says which (a hexagon without a tree record: 'no-record'). */
export function modelOf(tree: string | null | undefined): { model: string; by: TreeMatch } {
  if (!tree) return { model: GENERIC, by: 'no-record' };
  for (const [k, m] of Object.entries(TREE_MODELS)) if (m.species.includes(tree)) return { model: k, by: 'species' };
  const genus = tree.split(' ')[0];
  for (const [k, m] of Object.entries(TREE_MODELS)) if (m.genus === genus) return { model: k, by: 'genus' };
  return { model: GENERIC, by: 'no-model' };
}

export interface HexTreesLook extends TreeLookBase {
  /** The place's source with one point per hexagon (species-trees-a). */
  source: string;
  /** The module whose hexagons go flat under the trees. */
  module: string;
  /** The scale: a hexagon without a count (under 10 observations) stands a tree of `minM` meters, the hexagon with the
   *  most species one of `maxM`; between them in proportion to the number of species. */
  minM: number;
  maxM: number;
  /** The generic tree's preset (three/trees/grow.ts PRESETS: 'generic', three/tree-species.ts GENERIC_TREE). Its colors are the look's `leaf` and `bark`. */
  generic: string;
  /** The flat hexagons' one color. */
  hexColor: string;
  /** 17:50: the view the legend's pictures of the models are rendered from, the step's camera pitch and bearing (degrees),
   *  so the legend's tree is the map's tree as seen; absent: the map's camera when the pictures are baked. */
  legendView?: { pitch: number; bearing: number };
  /** The trees grow from the ground over this many seconds when the step comes on (none under reduced motion). */
  grow: number;
}
export const HEX_TREES: HexTreesLook = {
  enabled: false, source: 'species-trees-a', module: 'viata-deschis', minM: 120, maxM: 1170, generic: GENERIC_TREE.name,
  // not used by the scale (the heights come from the species), kept for the shared look
  height: [120, 1170], max: 1000, variants: [], seed: 16,
  // the generic tree a neutral gray-green ("no data"), apart from every species' own leaf; its trunk dark
  leaf: GENERIC_TREE.leaf, bark: GENERIC_TREE.bark, hexColor: KIT_GREEN_LIGHT,
  // still trees: the map rests once they have grown.: the crowns exactly their species' November color (a second
  // coding: autumn 1, no spread), lit by a neutral white light strong enough that the color reads at the step's zoom (no black crowns)
  wind: 0, detail: 'lite', autumn: 1, spread: 0, lighten: 0, lift: 0.6, ambient: 1.6, sun: 1, light: 'fixed', grow: 0.6,
  // 17:34: the small trees keep their crown at the step's zoom
  keepLeaves: true,
};
export const hexTreesLook = (fx: unknown): HexTreesLook => ({ ...HEX_TREES, ...(((fx as { hexTrees?: Partial<HexTreesLook> } | undefined)?.hexTrees) ?? {}) });

/** The height in meters of the tree of a hexagon with `species` species, `max` the most species in one hexagon (the
 *  manifest's `species.a_max_species`): linear from `minM` at no count to `maxM` at the maximum. */
export function treeHeightM(species: number | null | undefined, max: number, look: Pick<HexTreesLook, 'minM' | 'maxM'> = HEX_TREES): number {
  const s = Math.max(0, Math.min(max, species ?? 0));
  return max > 0 ? look.minM + ((look.maxM - look.minM) * s) / max : look.minM;
}

/** The flat hexagons' paint (a fill-extrusion FLAT_EXTRA thick on the raised base, one color, opaque): nothing tall is left
 *  to fight the ground or a neighbor. */
export const flatHexPaint = (color: string = HEX_TREES.hexColor) => ({
  'fill-extrusion-color': color, 'fill-extrusion-base': ELEVATE_EPS, 'fill-extrusion-height': ELEVATE_EPS + FLAT_EXTRA,
  'fill-extrusion-opacity': 1, 'fill-extrusion-vertical-gradient': false,
});

export interface HexTreeFeature { geometry: { coordinates: [number, number] }; properties: { id: string; species?: number | null; tree?: string | null; generic?: boolean } }

/** Where the trees stand: one per hexagon at its center, on the flat hexagon's top, its model by the hexagon's most
 *  recorded tree species, its height by the hexagon's species; a turn about its axis from the hexagon's id (stable).
 *  Returns the trees, the look with its variants (the models in use, the generic preset last when used), the most
 *  species in a hexagon, and how many hexagons fall to each model and to each kind of match. */
export function placeHexTrees(features: HexTreeFeature[], look: HexTreesLook) {
  const max = features.reduce((m, f) => Math.max(m, f.properties.species ?? 0), 0);
  const matched = features.map((f) => ({ f, ...modelOf(f.properties.tree) }));
  const used = [...Object.keys(TREE_MODELS).filter((k) => matched.some((x) => x.model === k)), ...(matched.some((x) => x.model === GENERIC) ? [GENERIC] : [])];
  const variants = used.map((k) => (k === GENERIC ? look.generic : k));
  // Each model its own fixed seed (the same tree whichever other models are on the map, and in the legend)
  const seeds = used.map((k) => modelSeed(k));
  const byModel: Record<string, number> = {}, byMatch: Record<TreeMatch, number> = { species: 0, genus: 0, 'no-model': 0, 'no-record': 0 };
  const trees: PlacedTree[] = matched.map(({ f, model, by }) => {
    byModel[model] = (byModel[model] ?? 0) + 1; byMatch[by] += 1;
    let h = 0; for (const c of f.properties.id) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0;
    return { lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], variant: used.indexOf(model), h: treeHeightM(f.properties.species, max, look), rot: hash01(h, 16, look.seed) * Math.PI * 2, z: ELEVATE_EPS + FLAT_EXTRA };
  });
  return { trees, look: { ...look, variants, seeds }, max, byModel, byMatch };
}

/** A model's fixed seed (three/tree-species.ts): the species' own, the generic tree's. */
export const modelSeed = (model: string) => TREE_SPECIES[model]?.seed ?? GENERIC_TREE.seed;
/** The variant name a model is drawn with (its preset): the species' own, the look's generic preset. */
export const modelVariant = (model: string, look: Pick<HexTreesLook, 'generic'> = HEX_TREES) => (model === GENERIC ? look.generic : model);

/** A model's leaf color as the layer tints it for the look's season (the middle of the per-tree spread), sRGB hex. */
export function modelLeaf(model: string, look: Pick<HexTreesLook, 'autumn' | 'leaf'> = HEX_TREES): string {
  const m = TREE_MODELS[model];
  if (!m) return look.leaf;
  const t = Math.max(0, Math.min(1, look.autumn ?? 0)), p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const a = p(m.summer), b = p(m.autumn);
  return `#${a.map((x, i) => Math.round(x + (b[i] - x) * t).toString(16).padStart(2, '0')).join('')}`;
}

/** The legend's rows for the models on the map, from the manifest's numbers (`<prefix><genus>` = hexagons whose most
 *  recorded tree is of that genus; pipeline stats `species.trees_a_genus_*`): a row per model with at least one hexagon,
 *  its common name and its genus, then the generic tree. No number of the manifest, no row. */
export function treeModelRows(stat: (key: string) => number | undefined, prefix: string, lang: Lang, look: Pick<HexTreesLook, 'autumn' | 'leaf'> & Partial<Pick<HexTreesLook, 'generic'>> = HEX_TREES): { label: string; color: string; kind: string; model: string }[] {
  // A small tree, not a dot; the picture of the model itself (core/tree-thumbs.ts, by its variant name) when baked
  const rows = Object.entries(TREE_MODELS).filter(([, m]) => (stat(`${prefix}${m.genus.toLowerCase()}`) ?? 0) > 0)
    .map(([k, m]) => ({ label: `${m[lang]} (${m.genus})`, color: modelLeaf(k, look), kind: 'tree', model: k }));
  return [...rows, { label: lang === 'ro' ? GENERIC_TREE.ro : GENERIC_TREE.en, color: look.leaf, kind: 'tree', model: modelVariant(GENERIC, { generic: look.generic ?? HEX_TREES.generic }) }];
}
