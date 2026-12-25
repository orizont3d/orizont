import type { Lang } from './types';
import { dist, PACE_M_PER_MIN, type Pt } from './place-card';

export const fold = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 .,]/g, ' ').replace(/\s+/g, ' ').trim();

export interface Kind { id: string; kinds: string[]; label: Record<Lang, string>; tags: string; words: Record<Lang, string[]> }
const K = (id: string, kinds: string[], ro: string, en: string, tags: string, wro: string[], wen: string[]): Kind => ({ id, kinds, label: { ro, en }, tags, words: { ro: wro, en: wen } });
export const KINDS: Kind[] = [
  K('health', ['hospital', 'clinic', 'doctors'], 'locuri de sănătate', 'health places', 'amenity=hospital, clinic, doctors', ['locuri de sanatate', 'sanatate'], ['health places', 'health']),
  K('hospital', ['hospital'], 'spitale', 'hospitals', 'amenity=hospital', ['spitale', 'spitalul', 'spital'], ['hospitals', 'hospital']),
  K('clinic', ['clinic'], 'clinici', 'clinics', 'amenity=clinic', ['clinici', 'clinica'], ['clinics', 'clinic']),
  K('doctors', ['doctors'], 'cabinete medicale', 'doctors\' practices', 'amenity=doctors', ['cabinete medicale', 'cabinet medical', 'cabinete', 'medici'], ['doctors practices', 'doctors', 'doctor', 'practices']),
  K('schools', ['school', 'kindergarten'], 'școli și grădinițe', 'schools and kindergartens', 'amenity=school, kindergarten', ['scoli si gradinite'], ['schools and kindergartens']),
  K('school', ['school'], 'școli', 'schools', 'amenity=school', ['scoli', 'scoala'], ['schools', 'school']),
  K('kindergarten', ['kindergarten'], 'grădinițe', 'kindergartens', 'amenity=kindergarten', ['gradinite', 'gradinita'], ['kindergartens', 'kindergarten']),
  K('culture', ['museum', 'theatre', 'library', 'arts_centre', 'cinema'], 'locuri de cultură', 'places of culture', 'museum, theatre, library, arts_centre, cinema', ['locuri de cultura', 'cultura'], ['places of culture', 'culture']),
  K('museum', ['museum'], 'muzee', 'museums', 'tourism=museum', ['muzee', 'muzeul', 'muzeu'], ['museums', 'museum']),
  K('theatre', ['theatre'], 'teatre', 'theatres', 'amenity=theatre', ['teatre', 'teatru'], ['theatres', 'theaters', 'theatre', 'theater']),
  K('library', ['library'], 'biblioteci', 'libraries', 'amenity=library', ['biblioteci', 'biblioteca'], ['libraries', 'library']),
  K('arts_centre', ['arts_centre'], 'centre de artă', 'arts centres', 'amenity=arts_centre', ['centre de arta', 'centru de arta'], ['arts centres', 'arts centre', 'art centers']),
  K('cinema', ['cinema'], 'cinematografe', 'cinemas', 'amenity=cinema', ['cinematografe', 'cinematograf', 'cinema'], ['cinemas', 'cinema']),
];

/** [name, lng, lat, kind] from gazetteer.json. */
export type Entry = [string, number, number, string];

/** The gazetteer as shown: OSM writes some names with a long dash ("Times Square\u201342nd Street"); the project writes a
 * plain hyphen. Lookups are unchanged: fold() reads both as a space. Rows that are not entries pass through. */
export function plainDashes(g: unknown): Entry[] | null {
  if (!Array.isArray(g)) return null;
  return g.map((e) => (Array.isArray(e) && typeof e[0] === 'string' ? [e[0].replace(/[\u2013\u2014]/g, '-'), e[1], e[2], e[3]] : e) as Entry);
}

export interface Query { kind: Kind; metres: number; minutes: number | null; place: Entry }
export type Parsed = { ok: true; q: Query } | { ok: false; missing: 'kind' | 'distance' | 'place' | 'unknown-place'; heard?: string };

const CONNECTORS = { ro: [' fata de ', ' in jurul ', ' langa ', ' de la ', ' din ', ' de '], en: [' around ', ' near ', ' from ', ' of '] };
const DIST = /(\d+(?:[.,]\d+)?)\s*(minute|minutes|minut|mins|min|kilometri|kilometers|kilometres|km|metri|meters|metres|m)\b/;

/** The gazetteer entry for a heard name: the same name, else one that starts with it, else one that contains it (the
 *  gazetteer's order, best kind first, breaks ties). */
export function findPlace(heard: string, gazetteer: Entry[]): Entry | null {
  const h = fold(heard);
  if (h.length < 3) return null;
  const f = gazetteer.map((e) => [fold(e[0]), e] as const);
  return f.find(([n]) => n === h)?.[1] ?? f.find(([n]) => n.startsWith(h))?.[1] ?? f.find(([n]) => n.includes(h))?.[1] ?? null;
}

export function parse(text: string, lang: Lang, gazetteer: Entry[]): Parsed {
  const t = ` ${fold(text)} `;
  // The longest kind word heard in either language wins ("scoli si gradinite" before "scoli").
  const hits = KINDS.flatMap((k) => [...k.words.ro, ...k.words.en].map((w) => ({ k, w }))).filter(({ w }) => t.includes(` ${w} `)).sort((a, b) => b.w.length - a.w.length);
  if (!hits.length) return { ok: false, missing: 'kind' };
  const d = DIST.exec(t);
  if (!d) return { ok: false, missing: 'distance' };
  const n = Number(d[1].replace(',', '.')), unit = d[2];
  const minutes = unit.startsWith('min') ? n : null;
  const metres = minutes !== null ? minutes * PACE_M_PER_MIN : unit.startsWith('k') ? n * 1000 : n;
  // The place: what follows the last connector after the distance.
  const after = t.slice(d.index + d[0].length);
  const cuts = [...CONNECTORS.ro, ...CONNECTORS.en].map((c) => ({ c, i: after.lastIndexOf(c) })).filter((x) => x.i >= 0).sort((a, b) => b.i - a.i);
  const heard = cuts.length ? after.slice(cuts[0].i + cuts[0].c.length).replace(/^(mers|pe jos|walk|walking)\s+/, '').trim() : '';
  if (!heard) return { ok: false, missing: 'place' };
  const place = findPlace(heard, gazetteer);
  if (!place) return { ok: false, missing: 'unknown-place', heard };
  void lang;
  return { ok: true, q: { kind: hits[0].k, metres: Math.round(metres), minutes, place } };
}

export interface Hit { id: string; name: string | null; kind: string; m: number }
/** The places of the kind within the distance of the place, nearest first. */
export function answer(q: Query, places: { id: string; name: string | null; kind: string; at: Pt }[]): Hit[] {
  const c: Pt = [q.place[1], q.place[2]];
  return places.filter((p) => q.kind.kinds.includes(p.kind)).map((p) => ({ id: p.id, name: p.name, kind: p.kind, m: Math.round(dist(c, p.at)) }))
    .filter((p) => p.m <= q.metres).sort((a, b) => a.m - b.m);
}

/** The rule applied, in words: what was counted, how the distance was read, from which point. */
export function rule(q: Query, lang: Lang): string {
  const d = q.minutes !== null
    ? (lang === 'ro' ? `${q.minutes} minute x 75 m pe minut (4,5 km/h) = ${q.metres} m în linie dreaptă; pe străzi drumul e mai lung` : `${q.minutes} minutes x 75 m a minute (4.5 km/h) = ${q.metres} m in a straight line; along the streets the walk is longer`)
    : (lang === 'ro' ? `${q.metres} m în linie dreaptă` : `${q.metres} m in a straight line`);
  return lang === 'ro'
    ? `Regula: ${q.kind.label.ro} = OSM ${q.kind.tags}; distanța = ${d}; de la "${q.place[0]}" (punctul lui din gazetteer-ul OSM).`
    : `Rule: ${q.kind.label.en} = OSM ${q.kind.tags}; distance = ${d}; from "${q.place[0]}" (its point in the OSM gazetteer).`;
}

/** Completions for the text typed so far: the next part the grammar expects. */
export function suggest(text: string, lang: Lang, gazetteer: Entry[], max = 6): string[] {
  const raw = text.replace(/\s+$/, ''), t = fold(text);
  const kindHeard = KINDS.some((k) => [...k.words.ro, ...k.words.en].some((w) => ` ${t} `.includes(` ${w} `)));
  if (!kindHeard) {
    const last = t.split(' ').pop() ?? '';
    const head = raw.slice(0, raw.length - last.length).trimEnd();
    const start = head || (lang === 'ro' ? 'cate' : 'how many');
    return KINDS.map((k) => k.label[lang]).filter((w) => !last || fold(w).startsWith(last)).slice(0, max).map((w) => `${start} ${w}`);
  }
  if (!DIST.test(t)) {
    const opts = lang === 'ro' ? ['la 5 minute de mers de', 'la 10 minute de mers de', 'la 15 minute de mers de', 'la 500 m de', 'la 1 km de'] : ['within 5 minutes walk of', 'within 10 minutes walk of', 'within 15 minutes walk of', 'within 500 m of', 'within 1 km of'];
    return opts.map((o) => `${raw} ${o}`).slice(0, max);
  }
  const d = DIST.exec(t)!;
  // Padded: a connector typed last ("... de") counts before its trailing space is typed.
  const after = `${t.slice(d.index + d[0].length)} `;
  const cuts = [...CONNECTORS.ro, ...CONNECTORS.en].map((c) => after.lastIndexOf(c) >= 0 ? after.lastIndexOf(c) + c.length : -1).filter((i) => i >= 0);
  if (!cuts.length) return [`${raw} ${lang === 'ro' ? 'de' : 'of'}`];
  const heard = after.slice(Math.max(...cuts)).trim();
  if (heard.length < 2) return gazetteer.filter((e) => e[3] === 'square').slice(0, max).map((e) => `${raw} ${e[0]}`);
  const h = fold(heard);
  const base = raw.slice(0, raw.length - heard.length).trimEnd();
  return gazetteer.filter((e) => fold(e[0]).includes(h)).sort((a, b) => Number(!fold(a[0]).startsWith(h)) - Number(!fold(b[0]).startsWith(h))).slice(0, max).map((e) => `${base} ${e[0]}`);
}
