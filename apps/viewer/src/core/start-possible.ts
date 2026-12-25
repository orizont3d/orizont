// Beside "N map stories", how many places a map story COULD be made in. The number is never written by hand: it is the
// row count of the place name index the search already reads, or the places of this build without a story. No file, a
// broken file or a count that is not a whole positive number: null, and nothing is shown (null over wrong). It is the
// size of the index, not a per-place check of the data: the words say where the number comes from.
import { formatNumber } from '../i18n';
import type { Lang } from './types';
import { storyCountText } from './start-stories';
import { GENERATOR_FLAG } from './generator-flag';

/** The `rows` of the index's own summary file, or null when it is not a whole positive number. */
export function possibleFromIndex(meta: unknown): number | null {
  const rows = (meta as { rows?: unknown } | null)?.rows;
  return typeof rows === 'number' && Number.isInteger(rows) && rows > 0 ? rows : null;
}

/** The places of the build that have no story yet. */
export function possibleFromPlaces(placeIds: readonly string[], stories: readonly { place: string; day: number }[]): number {
  const withStory = new Set(stories.filter((s) => s.day > 0).map((s) => s.place));
  return placeIds.filter((id) => !withStory.has(id)).length;
}

let asked: Promise<number | null> | null = null;
/** The index's row count from our own data host, asked once; null when it cannot be read (a failed read is not kept). */
export function loadPossible(url: (path: string) => string, fetcher: typeof fetch = fetch): Promise<number | null> {
  if (!asked) {
    asked = fetcher(url('data/geonames/index.json')).then((r) => (r.ok ? r.json() : null)).then(possibleFromIndex).catch(() => null);
    void asked.then((n) => { if (n === null) asked = null; });
  }
  return asked;
}
export const clearPossibleCache = () => { asked = null; };

/** A visitor can make a story in a new place only with live generation on; until then the number says what
 *  the search does with it, not a promise ("could be made") the build does not keep. */
export const canMakeHere = (): boolean => GENERATOR_FLAG.enabled;

/** "Search any of N places" / "Caută oricare dintre cele N de locuri"; with `canMake`, "N places where one could be made" /
 *  "N de locuri unde s-ar putea face una" (the number formatted for the language). */
export function possibleText(m: number, lang: Lang, canMake: boolean = canMakeHere()): string {
  const de = m % 100 >= 1 && m % 100 < 20 ? 'locuri' : 'de locuri';
  if (!canMake) {
    if (lang === 'ro') return m === 1 ? 'Caută 1 loc' : `Caută oricare dintre cele ${formatNumber(lang, m)} ${de}`;
    return m === 1 ? 'Search 1 place' : `Search any of ${formatNumber(lang, m)} places`;
  }
  if (lang === 'ro') return m === 1 ? '1 loc unde s-ar putea face una' : `${formatNumber(lang, m)} ${de} unde s-ar putea face una`;
  return `${formatNumber(lang, m)} ${m === 1 ? 'place' : 'places'} where one could be made`;
}

/** The start screen's count line: the stories there are and, when known, the places of the search (or, with a way to
 *  make one, the places one could be made in). */
export const startCountText = (n: number, m: number | null, lang: Lang, canMake: boolean = canMakeHere()): string => (m === null ? storyCountText(n, lang) : `${storyCountText(n, lang)} · ${possibleText(m, lang, canMake)}`);

/** Where the number comes from, said beside it. */
export const POSSIBLE_NOTE: Record<'geonames' | 'places', Record<Lang, string>> = {
  geonames: {
    en: 'The second number is the size of the place name index (GeoNames, CC BY 4.0): towns and villages of 500 people or more, and every town and village in Romania. Most have no map story yet.',
    ro: 'Al doilea număr este mărimea indexului de nume de locuri (GeoNames, CC BY 4.0): localități de cel puțin 500 de locuitori și toate localitățile din România. Cele mai multe nu au încă o poveste pe hartă.',
  },
  places: {
    en: 'The second number counts the places this app has data for and no map story yet.',
    ro: 'Al doilea număr sunt locurile pentru care aplicația are date și încă nicio poveste pe hartă.',
  },
};
