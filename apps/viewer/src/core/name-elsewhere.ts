// A name the place does not have is said not found here, and the other places whose gazetteer has that exact name are
// offered (Palatul Culturii: Iasi, Targu Mures, Ploiesti...). Only exact names (case, diacritics and punctuation
// ignored): never a guess. Pure.
import type { Entry } from './ask';
import { foldText } from './street-search';

export interface Elsewhere { place: string; name: string }

/** The places (other than `here`) whose gazetteer names `text` exactly, in the order given, one hit per place. */
export function namesElsewhere(text: string, gazetteers: Record<string, Entry[] | null | undefined>, here: string, max = 5): Elsewhere[] {
  const want = foldText(text);
  if (want.length < 3) return [];
  const out: Elsewhere[] = [];
  for (const [place, g] of Object.entries(gazetteers)) {
    if (place === here || !Array.isArray(g)) continue;
    const hit = g.find((e) => typeof e?.[0] === 'string' && foldText(e[0]) === want);
    if (hit) out.push({ place, name: hit[0] });
    if (out.length >= max) break;
  }
  return out;
}

/** The line said when nothing in the place has the name. */
export const notFoundText = (placeName: string, lang: 'en' | 'ro') => (lang === 'ro' ? `Nu s-a găsit în ${placeName}.` : `Not found in ${placeName}.`);
