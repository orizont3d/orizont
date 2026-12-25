// The petition subthemes and their legend labels: shared by the legend of a step (core/step-legend.ts) and the petitions'
// circle pack (core/petition-pack.ts), so the legend does not depend on the pack.
import type { PetitionSubtheme } from './kit-colors';
import type { Lang } from './types';

/** The subthemes in the pipeline's order (pipeline/sources/petitions_declic.py SUBTHEMES): a row's index points here. */
export const SUBTHEMES: PetitionSubtheme[] = ['trees', 'water', 'waste', 'other'];
export const SUBTHEME_LABELS: Record<PetitionSubtheme, Record<Lang, string>> = {
  trees: { en: 'Trees and forests', ro: 'Copaci și păduri' },
  water: { en: 'Lakes and riverbanks', ro: 'Lacuri și maluri' },
  waste: { en: 'Waste', ro: 'Deșeuri' },
  other: { en: 'Other', ro: 'Altele' },
};

/** The legend's row of the petitions not about the environment (gray, on the map only). */
export const OTHER_PETITIONS: Record<Lang, string> = { en: 'Other petitions (not environment)', ro: 'Alte petiții (nu de mediu)' };
