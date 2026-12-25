// One short line per series, the unit and the reading, never a figure (the figures come from the manifest, into the
// headline and the dek). The same line for the clip's chart card (ui/clip-card.ts) and the tests. Pure.
import type { Series } from '@orizont3d/data/manifest';
import type { Lang } from './types';

const NB = ' ';
const BY_ID: Record<string, Record<Lang, string>> = {
  residents_by_walk_to_food: {
    en: 'Percent of residents, by minutes on foot to the nearest mapped food shop. A longer bar means more residents. The darkest bar is the one in the headline.',
    ro: 'Procent din locuitori, după minutele pe jos până la cel mai apropiat magazin alimentar cartat. O bară mai lungă înseamnă mai mulți locuitori. Bara cea mai închisă este cea din titlu.',
  },
  restaurants_per_1000_by_district: {
    en: `Mapped restaurants, fast food and food courts per 1,000 residents: the eight districts with the most, the longest bar first. The darkest bar is the one in the headline.`,
    ro: `Restaurante, fast-food și food court-uri cartate la 1${NB}000 de locuitori: cele opt cartiere cu cele mai multe, bara cea mai lungă prima. Bara cea mai închisă este cea din titlu.`,
  },
  top_cells_share: {
    en: 'Percent of each kind found in the busiest cells. A longer bar means a larger share. The darkest bar is the one in the headline.',
    ro: 'Procent din fiecare fel, aflat în celulele cele mai pline. O bară mai lungă înseamnă o pondere mai mare. Bara cea mai închisă este cea din titlu.',
  },
  bread_places: {
    en: 'Count of mapped places, by kind. A longer bar means more places.',
    ro: 'Număr de locuri cartate, pe fel de loc. O bară mai lungă înseamnă mai multe locuri.',
  },
};

/** The chart's "what it shows" line: the series' own (by id), else the reading of its kind and unit; null for a kind
 *  with no honest generic reading (nothing is guessed). */
export function chartShows(series: Pick<Series, 'id' | 'kind' | 'unit'>, lang: Lang): string | null {
  const own = BY_ID[series.id];
  if (own) return own[lang];
  if (series.kind === 'categories') return series.unit === '%'
    ? { en: 'Percent of the total. A longer bar means a larger share.', ro: 'Procent din total. O bară mai lungă înseamnă o pondere mai mare.' }[lang]
    : { en: 'A count for each kind. A longer bar means more.', ro: 'Un număr pentru fiecare fel. O bară mai lungă înseamnă mai mult.' }[lang];
  if (series.kind === 'ordered') return { en: 'One bar per unit, the longest first. A longer bar means more.', ro: 'O bară pe unitate, cea mai lungă prima. O bară mai lungă înseamnă mai mult.' }[lang];
  return null;
}
