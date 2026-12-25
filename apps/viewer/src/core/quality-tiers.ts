// Level 0 is tonight's look; an export always draws at 0 (map/quality.ts marks the exporting map). The governor
// steps down after 2 s under 40 fps and back after 8 s over 56, so a step's effects change a few times at most.
// Pure: the story's fx in, the fx to draw out (only the keys this touches), nothing else read.
//
//   level | trees (fx.treeLod)          | street rows       | grass (blades, width)     | water mirror (target)
//   0     | the story's own             | the story's own   | all                       | 1/2 of the canvas
//   1     | LOD on, full from 56 px     | as the story      | 60%, 1.29x wider          | 1/3
//   2     | LOD on, full from 96 px     | cards only        | 35%, 1.69x wider          | 1/4
//   3     | LOD on, full from 160 px    | off               | off                       | the sky only (no city)
import { TREE_LOD, type TreeLodLook } from '../three/trees/tree-lod';
import { GRASS } from './grass';

export type Level = 0 | 1 | 2 | 3;
export interface QualityTier {
  level: Level;
  /** The tree LOD forced on from level 1, with the full trees' threshold raised. */
  treeLod: Partial<TreeLodLook> | null;
  /** The street rows: as the story says, cards only (no full tree), or none. */
  streetTrees: 'story' | 'cards' | 'off';
  /** The share of the grass blades kept (thinned evenly), each widened by 1 / sqrt(share) to keep the cover. */
  grass: number;
  /** The water mirror's target, a share of the canvas's width and height; 0 = no mirrored city (sky and glints). */
  mirror: number;
}

export const TIERS: Record<Level, QualityTier> = {
  0: { level: 0, treeLod: null, streetTrees: 'story', grass: 1, mirror: 1 / 2 },
  1: { level: 1, treeLod: { enabled: true, fullPx: 56 }, streetTrees: 'story', grass: 0.6, mirror: 1 / 3 },
  2: { level: 2, treeLod: { enabled: true, fullPx: 96 }, streetTrees: 'cards', grass: 0.35, mirror: 1 / 4 },
  3: { level: 3, treeLod: { enabled: true, fullPx: 160 }, streetTrees: 'off', grass: 0, mirror: 0 },
};

/** The tier for the governor's level; an export is always level 0. */
export const qualityTier = (level: number, exporting: boolean): QualityTier => TIERS[(exporting ? 0 : Math.max(0, Math.min(3, Math.round(level)))) as Level];

type Fx = Record<string, unknown>;
const obj = (v: unknown): Fx => (v && typeof v === 'object' ? (v as Fx) : {});

/** The keys it writes: treeLod, streetTrees (enabled, cardsOnly), grass (spacing, max, width, enabled), waterMirror
 *  (targetScale, cityFromZoom). An effect the story leaves off stays off. */
export function tieredFx(fx: Fx | undefined, tier: QualityTier): Fx {
  const out: Fx = { ...(fx ?? {}) };
  if (tier.level === 0) return out;
  if (tier.treeLod) out.treeLod = { ...TREE_LOD, ...obj(fx?.treeLod), ...tier.treeLod };
  const street = obj(fx?.streetTrees);
  if (street.enabled) {
    if (tier.streetTrees === 'off') out.streetTrees = { ...street, enabled: false };
    else if (tier.streetTrees === 'cards') out.streetTrees = { ...street, cardsOnly: true };
  }
  const grass = obj(fx?.grass);
  if (grass.enabled) {
    if (tier.grass <= 0) out.grass = { ...grass, enabled: false };
    else {
      // the grid's step grown by 1 / sqrt(share): share x the blades, evenly; each as much wider (the same cover)
      const max = typeof grass.max === 'number' ? grass.max : GRASS.max, width = typeof grass.width === 'number' ? grass.width : GRASS.width, spacing = typeof grass.spacing === 'number' ? grass.spacing : GRASS.spacing, k = 1 / Math.sqrt(tier.grass);
      out.grass = { ...grass, spacing: +(spacing * k).toFixed(3), max: Math.max(1, Math.round(max * tier.grass)), width: +(width * k).toFixed(3) };
    }
  }
  const water = obj(fx?.waterMirror);
  if (water.enabled) out.waterMirror = { ...water, targetScale: tier.mirror > 0 ? tier.mirror : 1 / 4, ...(tier.mirror <= 0 ? { cityFromZoom: 99 } : {}) };
  return out;
}

/** F12: the mirror's target size for a canvas (at least 1 x 1). */
export const mirrorTarget = (canvasW: number, canvasH: number, scale = 0.5) => ({ w: Math.max(1, Math.round(canvasW * scale)), h: Math.max(1, Math.round(canvasH * scale)) });
