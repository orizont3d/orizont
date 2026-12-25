// The ONE source of the app's tree species. Each species is one ez-tree preset changed towards the species' habit, one
// fixed seed, its colors (the bark, the summer leaf and the leaf of early November) and its names. Pure data, no
// three.js: core/ may import it.
//
//   tei        Tilia cordata / tomentosa     dense rounded crown, straight trunk         yellow by early November
//   artar      Acer platanoides              ROUND and WIDE, dense (wider than tall)      golden yellow
//   castan     Aesculus hippocastanum        TALL OVAL to conic, very dense, big leaves   rusty brown, darker than the accent
//   mesteacan  Betula pendula                slender, white bark, hanging twigs          yellow, thin crown
//   plop       Populus nigra 'Italica'       columnar, branches close to the trunk       yellow-green
//   carpen     Carpinus betulus              NARROW OVAL, fine dense twigs                dark olive, the dry leaves stay
//   stejar     Quercus robur / cerris        broad, open, gnarled limbs from a short bole  late, olive to brown
//   salcam     Robinia pseudoacacia          SPARSE, irregular, open, crooked limbs       olive yellow-green (3:1 on the lightest hexagons)
//   generic    (no record, no model)         a plain neutral crown                        neutral gray-green ("no data")
//
// The shapes are illustrative (a procedural tree is not a survey of a real one). Their silhouettes are measured by the
// tests (three/tree-silhouette.ts): the crown's width over its height, where it is widest, how full it is.
// Third-party code: see THIRD_PARTY.md.

type Num = Record<string, number>;
export type BasePreset = 'oak_medium' | 'ash_medium' | 'aspen_medium' | 'oak_small' | 'ash_small';
export interface SpeciesShape {
  base: BasePreset;
  branch?: { angle?: Num; children?: Num; length?: Num; radius?: Num; start?: Num; gnarliness?: Num; taper?: Num; force?: { strength: number } };
  leaves?: { count?: number; size?: number; angle?: number; start?: number; sizeVariance?: number };
}
export interface TreeSpecies {
  name: string;
  /** The species the preset was shaped after. */
  latin: string;
  /** Common names on screen, and the genus a record matches by when its own species has no model. */
  en: string;
  ro: string;
  genus: string;
  /** 17:50: the short name of the label on the map ("Castan", not "Castan sălbatic"). */
  label?: { en: string; ro: string };
  /** The recorded species (GBIF names) the model stands for. */
  species: string[];
  shape: SpeciesShape;
  /** The seed the species' tree grows from wherever ONE tree stands for it. */
  seed: number;
  /** sRGB hex: the bark, the summer leaf, the early-November leaf. */
  bark: string;
  summer: string;
  autumn: string;
  /** Typical heights in a street or a park, metres [low, high]. */
  height: [number, number];
  /** How much light passes through the leaves against the sun (0..1): thin leaves more. */
  transl: number;
}

export const TREE_SPECIES: Record<string, TreeSpecies> = {
  tei: { name: 'tei', latin: 'Tilia', en: 'Linden', ro: 'Tei', genus: 'Tilia', species: ['Tilia cordata', 'Tilia tomentosa'], seed: 16,
    bark: '#5d5246', summer: '#58803a', autumn: '#c2a83a', height: [12, 20], transl: 0.55,
    shape: { base: 'oak_medium', branch: { angle: { 1: 48, 2: 50, 3: 34 }, children: { 0: 7, 1: 4, 2: 3 }, gnarliness: { 0: 0.03, 1: 0.05, 2: 0.08, 3: 0.08 }, start: { 1: 0.32, 2: 0.08, 3: 0.12 }, force: { strength: 0.004 } }, leaves: { count: 20, size: 2.1 } } },
  // Round and wide (long limbs at a wide angle from a clear bole), dense; golden yellow
  artar: { name: 'artar', latin: 'Acer platanoides', en: 'Maple', ro: 'Arțar', genus: 'Acer', species: ['Acer platanoides'], seed: 18,
    bark: '#3f3a34', summer: '#4f7a33', autumn: '#ecb72b', height: [10, 17], transl: 0.6,
    shape: { base: 'ash_medium', branch: { angle: { 1: 62, 2: 48, 3: 40 }, children: { 0: 8, 1: 4, 2: 3 }, length: { 0: 28, 1: 32, 2: 12 }, start: { 1: 0.5, 2: 0.25, 3: 0 }, gnarliness: { 0: 0.02, 1: 0.08, 2: 0.1, 3: 0.08 }, force: { strength: 0.02 } }, leaves: { count: 16, size: 3.4, start: 0.3 } } },
  // Tall oval to conic (a long leader, short limbs at a narrow angle from low down), very dense, big leaves; rusty brown,
  // darker and browner than the warm accent #9a3412
  castan: { name: 'castan', latin: 'Aesculus hippocastanum', en: 'Horse chestnut', ro: 'Castan sălbatic', label: { en: 'Horse chestnut', ro: 'Castan' }, genus: 'Aesculus', species: ['Aesculus hippocastanum'], seed: 17,
    bark: '#3b322b', summer: '#4a6e2c', autumn: '#50321e', height: [12, 19], transl: 0.35,
    shape: { base: 'oak_medium', branch: { angle: { 1: 42, 2: 45, 3: 32 }, children: { 0: 8, 1: 4, 2: 3 }, length: { 0: 46, 1: 15, 2: 9 }, start: { 1: 0.2, 2: 0.08, 3: 0.12 }, gnarliness: { 0: 0.02, 1: 0.03, 2: 0.05, 3: 0.08 }, force: { strength: 0.015 } }, leaves: { count: 15, size: 3.6 } } },
  mesteacan: { name: 'mesteacan', latin: 'Betula pendula', en: 'Birch', ro: 'Mesteacăn', genus: 'Betula', species: ['Betula pendula'], seed: 16,
    bark: '#d9d4c8', summer: '#6b9440', autumn: '#d2b84a', height: [9, 16], transl: 0.7,
    shape: { base: 'aspen_medium', branch: { angle: { 1: 48, 2: 40, 3: 20 }, children: { 0: 9, 1: 4, 2: 3 }, radius: { 0: 0.55, 1: 0.35, 2: 0.6, 3: 0.6 }, force: { strength: -0.035 } }, leaves: { count: 14, size: 1.6, start: 0.2 } } },
  plop: { name: 'plop', latin: "Populus nigra 'Italica'", en: 'Poplar', ro: 'Plop', genus: 'Populus', species: ['Populus nigra'], seed: 16,
    bark: '#5a564d', summer: '#5a8538', autumn: '#b7ad45', height: [18, 26], transl: 0.6,
    shape: { base: 'aspen_medium', branch: { angle: { 1: 16, 2: 18, 3: 10 }, children: { 0: 12, 1: 3, 2: 3 }, length: { 0: 50, 1: 9, 2: 6, 3: 1 }, start: { 1: 0.12, 2: 0.3, 3: 0 }, force: { strength: 0.05 } }, leaves: { count: 12, size: 1.9, angle: 20 } } },
  // A narrow oval (many short limbs close to a long leader, bent up), fine dense twigs and small leaves; olive yellow
  carpen: { name: 'carpen', latin: 'Carpinus betulus', en: 'Hornbeam', ro: 'Carpen', genus: 'Carpinus', species: ['Carpinus betulus'], seed: 19,
    bark: '#4a4640', summer: '#4f7d36', autumn: '#766337', height: [10, 15], transl: 0.5,
    shape: { base: 'oak_medium', branch: { angle: { 1: 24, 2: 32, 3: 26 }, children: { 0: 9, 1: 4, 2: 3 }, length: { 0: 50, 1: 10, 2: 7.5 }, start: { 1: 0.28, 2: 0.08, 3: 0.12 }, gnarliness: { 0: 0.02, 1: 0.03, 2: 0.05, 3: 0.06 }, force: { strength: 0.06 } }, leaves: { count: 22, size: 1.6 } } },
  stejar: { name: 'stejar', latin: 'Quercus robur', en: 'Oak', ro: 'Stejar', genus: 'Quercus', species: ['Quercus robur', 'Quercus cerris'], seed: 16,
    bark: '#4a4036', summer: '#4c6f2e', autumn: '#8f7a3a', height: [16, 26], transl: 0.35,
    shape: { base: 'oak_medium', branch: { angle: { 1: 64, 2: 58, 3: 36 }, children: { 0: 6, 1: 4, 2: 3 }, gnarliness: { 0: 0.06, 1: -0.2, 2: -0.2, 3: 0.12 }, start: { 1: 0.3, 2: 0.06, 3: 0.12 }, radius: { 0: 1.7, 1: 1.0, 2: 0.72, 3: 1.2 }, force: { strength: -0.02 } }, leaves: { count: 16, size: 2.6 } } },
  // Black locust, the most recorded tree of the open observations: an open, uneven crown on crooked limbs (as before),
  // small light leaflets; yellow-green by November, 17:34 (the pale crown vanished on the light hexagons) darker and more
  // saturated, 3.3:1 against the ramp's lightest step
  salcam: { name: 'salcam', latin: 'Robinia pseudoacacia', en: 'Black locust', ro: 'Salcâm', genus: 'Robinia', species: ['Robinia pseudoacacia'], seed: 17,
    bark: '#453b33', summer: '#6e8f3e', autumn: '#858a08', height: [12, 20], transl: 0.65,
    shape: { base: 'ash_medium', branch: { angle: { 1: 52, 2: 48, 3: 38 }, children: { 0: 6, 1: 4, 2: 3 }, gnarliness: { 0: 0.07, 1: 0.12, 2: 0.14, 3: 0.1 }, start: { 1: 0.38, 2: 0.1, 3: 0.1 }, force: { strength: 0.006 } }, leaves: { count: 24, size: 1.3 } } },
};
export const TREE_SPECIES_NAMES = Object.keys(TREE_SPECIES);

/** The generic tree (a hexagon without a tree record, or a species without a model): a plain neutral crown, gray-green as "no
 *  data". Its preset is `generic` (three/trees/grow.ts PRESETS); its leaf color the look's `leaf`, its bark the look's `bark`. */
export const GENERIC_TREE = {
  name: 'generic', en: 'Generic tree', ro: 'Copac generic', seed: 18, bark: '#433d36', leaf: '#54605b',
  shape: { base: 'ash_medium', branch: { angle: { 1: 45, 2: 45, 3: 40 }, children: { 0: 6, 1: 4, 2: 3 }, gnarliness: { 0: 0, 1: 0.04, 2: 0.05, 3: 0.05 }, start: { 1: 0.4, 2: 0.15, 3: 0 }, force: { strength: 0.01 } }, leaves: { count: 14, size: 2.8, sizeVariance: 0.3 } } as SpeciesShape,
} as const;

/** A shape's preset: its base preset (a deep copy) with the shape's changes. */
export function shapePreset(shape: SpeciesShape, presets: Record<string, unknown>): Record<string, unknown> {
  const p = JSON.parse(JSON.stringify(presets[shape.base])) as { branch: Record<string, unknown>; leaves: Record<string, unknown> };
  for (const [k, v] of Object.entries(shape.branch ?? {})) {
    if (k === 'force') (p.branch.force as { strength: number }).strength = (v as { strength: number }).strength;
    else p.branch[k] = { ...(p.branch[k] as Num), ...(v as Num) };
  }
  Object.assign(p.leaves, shape.leaves ?? {});
  return p as Record<string, unknown>;
}
