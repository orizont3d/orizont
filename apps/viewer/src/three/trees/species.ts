
import { TREE_SPECIES, TREE_SPECIES_NAMES, shapePreset, type SpeciesShape, type TreeSpecies } from '../tree-species';
export type { SpeciesShape };
/** The species are defined ONCE, in three/tree-species.ts. */
export type Species = TreeSpecies;
export const SPECIES: Record<string, Species> = TREE_SPECIES;
export const SPECIES_NAMES = TREE_SPECIES_NAMES;
export const isSpecies = (name: string) => name in SPECIES;

/** The species' preset: its base preset (a deep copy) with the species' changes. */
export const speciesPreset = (name: string, presets: Record<string, unknown>): Record<string, unknown> => shapePreset(SPECIES[name].shape, presets);

const parse = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
/** A tree's leaf colour (linear 0..1 sRGB components) for the season `autumn` 0 (summer) .. 1 (early November), each
 *  tree turning a little earlier or later by its own hash `h` (0..1), and its shade (0.82..1.18, a hash too). */
export function leafColour(sp: Species, autumn: number, h: number, shade: number): [number, number, number] {
  const t = Math.max(0, Math.min(1, autumn + (h - 0.5) * 0.6)), a = parse(sp.summer), b = parse(sp.autumn);
  return [0, 1, 2].map((i) => Math.min(1, (a[i] + (b[i] - a[i]) * t) * shade)) as [number, number, number];
}
export const barkColour = (sp: Species, shade: number): [number, number, number] => parse(sp.bark).map((c) => Math.min(1, c * (0.9 + 0.2 * (shade - 0.82) / 0.36))) as [number, number, number];

/** The fresh green the leaves lighten towards (fx look
 *  `lighten`, 0..1), mixed in sRGB after the season and the shade. 0 leaves the colour as it was (the other days). */
export const LIGHT_LEAF = '#9ccf5a';
export function lightenLeaf(c: [number, number, number], k: number): [number, number, number] {
  const t = Math.max(0, Math.min(1, k)), g = parse(LIGHT_LEAF);
  return [0, 1, 2].map((i) => c[i] + (g[i] - c[i]) * t) as [number, number, number];
}
/** The leaves' light for a `lift` (the look's `lighten`): the crown's occlusion relaxed towards 1 and a soft sky fill
 *  added to the diffuse (times `fill`, the daylight: 1 by day, 0 at night). The shaders' twin (ez-trees-layer withWind,
 *  tree-cards bakeAtlas); lift 0 = exactly as before. */
export function leafLight(ao: number, lift: number, fill: number): { ao: number; fill: number } {
  const l = Math.max(0, Math.min(1, lift));
  return { ao: ao + (1 - ao) * 0.8 * l, fill: 0.8 * l * Math.max(0, Math.min(1, fill)) };
}
/** The daylight weight of that fill by the sun's altitude (degrees): 1 from 6 degrees up, 0 from 6 degrees down. */
export const leafFill = (altitude: number) => Math.max(0, Math.min(1, (altitude + 6) / 12));
