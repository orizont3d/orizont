// The launch's "Try it" link with a question or a street:
// `?place=cluj-napoca&q=how+many+benches+within+10+minutes+walk+of+Piata+Unirii&l=en` opens the app with the question
// asked, or `?place=cluj-napoca&q=Strada+Memorandumului` with the map on that street. A question (core/search-ask.ts
// isQuestion) is asked as if typed; any other text is a place search: an exact name (a street of the street index, a
// gazetteer name, a landmark, a neighborhood) flies there; anything else opens the search with the words typed, so the
// person sees what exists. Nothing is placed where the data has no name. Pure.
import { isQuestion } from './search-ask';
import { searchPlaces, isExactName, type SearchHit } from './street-search';
import { MAX_QUESTION } from './ask-api';

/** The `q=` value of a link, cleaned: one space between words, at most the service's 200 characters, undefined when empty. */
export function readQ(raw: string | null): string | undefined {
  const v = (raw ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_QUESTION);
  return v ? v : undefined;
}

export type QAction = { kind: 'ask'; text: string } | { kind: 'go'; hit: SearchHit; number: string | null } | { kind: 'open'; text: string };

/** What the link's text does: ask it, fly to the one place it names exactly (an address goes to its street, with the
 *  number said not available), or open the search with it. */
export function qAction(text: string, hits: SearchHit[]): QAction {
  if (isQuestion(text)) return { kind: 'ask', text };
  const found = searchPlaces(text, hits, 8);
  const top = found.hits[0];
  if (!top) return { kind: 'open', text };
  if (found.number) return { kind: 'go', hit: top, number: found.number };
  if (!isExactName(top, text)) return { kind: 'open', text };
  // "42nd Street" is the whole of West and East 42nd Street: the flight frames both halves, each a real box
  const halves = top.bbox ? found.hits.filter((h) => h.kind === top.kind && h.bbox && isExactName(h, text)) : [];
  if (halves.length < 2) return { kind: 'go', hit: top, number: null };
  const bbox: [number, number, number, number] = [Math.min(...halves.map((h) => h.bbox![0])), Math.min(...halves.map((h) => h.bbox![1])), Math.max(...halves.map((h) => h.bbox![2])), Math.max(...halves.map((h) => h.bbox![3]))];
  return { kind: 'go', hit: { ...top, bbox, lng: (bbox[0] + bbox[2]) / 2, lat: (bbox[1] + bbox[3]) / 2 }, number: null };
}

/** The "Try it" link: the app's address, the place, the question or the street, the language. */
export function searchLink(appUrl: string, place: string, q: string, lang?: 'en' | 'ro'): string {
  const u = new URL(appUrl);
  u.search = '';
  u.searchParams.set('place', place);
  u.searchParams.set('q', readQ(q) ?? '');
  if (lang) u.searchParams.set('l', lang);
  return u.toString();
}

/** When the link's `q` runs. Once per place and text (the `key` kept by the caller), only on a city view (not the
 *  start globe, not a story), with the map made, and once the place's names have answered (loaded or found absent),
 *  or after the wait cap (`timedOut`). `q` itself stays in the link until the person changes the search. */
export type QStep = { kind: 'none' } | { kind: 'wait' } | { kind: 'run'; key: string };
export function qStep(o: { q?: string; place: string; home?: boolean; story?: string; mapReady: boolean; namesReady: boolean; timedOut?: boolean; lastKey: string | null }): QStep {
  if (!o.q || o.home || o.story) return { kind: 'none' };
  const key = `${o.place}|${o.q}`;
  if (o.lastKey === key) return { kind: 'none' };
  if (!o.mapReady || (!o.namesReady && !o.timedOut)) return { kind: 'wait' };
  return { kind: 'run', key };
}
