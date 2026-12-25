// "Try it yourself": a link that opens the map on a neighborhood, a landmark or (once the street search is in) a
// street, by its name: `?place=cluj-napoca&go=Gheorgheni&l=en`. The name is looked up in what the app already loads
// for the place (no geocoding service, no network); nothing is placed where the data has no name. A name that is not
// found leaves the map on the place's view and opens the search with the words typed, so the person sees what exists.
// Pure: the matching and the link builder; App.tsx does the flying.

/** One thing that has a name and a point: a neighborhood, a landmark, a street. */
export interface Named { id: string; name: string; kind: 'subunit' | 'street' | 'landmark'; lng: number; lat: number; zoom: number }

export interface GoHit extends Named { how: 'exact' | 'start' | 'word' }

/** The longest `go=` text read from a link (a street name with its type word fits). */
export const MAX_GO = 80;

/** Case, diacritics (comma and cedilla forms alike) and punctuation folded away; one space between words. */
export const fold = (s: string): string =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** The `go=` value of a link, cleaned: trimmed, at most MAX_GO characters, undefined when empty. */
export function readGo(raw: string | null): string | undefined {
  const v = (raw ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_GO);
  return v ? v : undefined;
}

// A neighborhood wins a tie: the launch link names where people live.
const RANK: Record<Named['kind'], number> = { subunit: 0, street: 1, landmark: 2 };
const HOW: Record<GoHit['how'], number> = { exact: 0, start: 1, word: 2 };

/** The best match for a name: exact, then the start of a name, then a whole word inside it; ties go to the kind's rank,
 *  then to the shorter name. Fewer than two letters match nothing. */
export function resolveGo(text: string, items: Named[]): GoHit | null {
  const q = fold(text);
  if (q.length < 2) return null;
  let best: GoHit | null = null;
  for (const it of items) {
    const n = fold(it.name);
    if (!n) continue;
    const how: GoHit['how'] | null = n === q ? 'exact' : n.startsWith(q) ? 'start' : ` ${n} `.includes(` ${q} `) ? 'word' : null;
    if (!how) continue;
    const hit: GoHit = { ...it, how };
    if (!best || HOW[how] < HOW[best.how] || (HOW[how] === HOW[best.how] && (RANK[it.kind] < RANK[best.kind] || (RANK[it.kind] === RANK[best.kind] && it.name.length < best.name.length)))) best = hit;
  }
  return best;
}

/** The named things of a place, from the data the app loads for it (neighborhoods' label points, landmark points). */
export function namedOf(subunits: { id: string; name: string; label: [number, number] }[] | undefined,
  landmarks: { features?: unknown[] } | null | undefined): Named[] {
  const out: Named[] = (subunits ?? []).map((u) => ({ id: `sub/${u.id}`, name: u.name, kind: 'subunit', lng: u.label[0], lat: u.label[1], zoom: 14 }));
  for (const f of (landmarks?.features ?? []) as { properties?: { id?: string; name?: string }; geometry?: { type?: string; coordinates?: number[] } }[]) {
    const c = f.geometry?.coordinates;
    if (f.geometry?.type !== 'Point' || !c || !f.properties?.name) continue;
    out.push({ id: `lm/${f.properties.id ?? f.properties.name}`, name: f.properties.name, kind: 'landmark', lng: c[0], lat: c[1], zoom: 15.5 });
  }
  return out;
}

/** The "Try it" link for a post or a page: the app's address, the place, the name to go to, the language. */
export function tryItLink(appUrl: string, place: string, go: string, lang?: 'en' | 'ro'): string {
  const u = new URL(appUrl);
  u.search = '';
  u.searchParams.set('place', place);
  u.searchParams.set('go', readGo(go) ?? '');
  if (lang) u.searchParams.set('l', lang);
  return u.toString().replace(/%2C/g, ',');
}
