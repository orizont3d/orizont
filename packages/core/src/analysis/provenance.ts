import { TIERS, type Certainty, type Tier } from '@orizont3d/core/layers/types';
import { isNonCommercialLicense } from '@orizont3d/core/licence/output-gate';

export const asTier = (v: unknown): Tier | null => (typeof v === 'string' && (TIERS as string[]).includes(v) ? (v as Tier) : null);

/** From the least to the most restricted use: open (A), an API's terms (C), non-commercial only (B), not confirmed (D).
 *  B and C are not on one axis (B limits the USE, C sets terms), but a result must carry the restriction of its most
 *  restricted input: with a B input it is non-commercial, whatever else went in. */
const BY_RESTRICTION: Tier[] = ['A', 'C', 'B', 'D'];

/** The weakest (most restricted) of the tiers; null when the list is empty or one of them is unknown. */
export function weakestTier(tiers: readonly (Tier | null | undefined)[]): Tier | null {
  if (!tiers.length) return null;
  let worst = -1;
  for (const t of tiers) {
    const i = t ? BY_RESTRICTION.indexOf(t) : -1;
    if (i < 0) return null;
    worst = Math.max(worst, i);
  }
  return BY_RESTRICTION[worst];
}

/** At least one input is non-commercial (tier B, or a license that says so next to another tier): the result is too. */
export const anyNonCommercial = (tiers: readonly (Tier | null | undefined)[], licenses: readonly (string | null | undefined)[] = []): boolean => tiers.includes('B') || licenses.some((l) => isNonCommercialLicense(l));

export function resultCertainty(model: boolean, inputs: readonly { estimated?: boolean }[]): Certainty | null {
  if (model) return 'modeled';
  if (inputs.some((i) => i.estimated)) return 'estimated';
  return null;
}
