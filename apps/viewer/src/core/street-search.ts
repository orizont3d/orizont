// The public search finds a STREET (the OSM street names of `data/<place>/streets.json`) as well as landmarks,
// neighbourhoods and cities. No house numbers: a full address ("Strada Memorandumului 28") goes to the street and says
// that the exact number is not available yet; no point is ever invented. Everything is local: no geocoding service, no
// network. Matching ignores case and diacritics (ă â î ș ț, and the cedilla forms ş ţ) and the street-type words
// ("str.", "strada", "bd.", "bulevardul", "calea", "piața", "aleea" ...). Pure.
import type { Lang } from './types';

/** One street of streets.json: [name, lng, lat, west, south, east, north]. */
export type StreetEntry = [string, number, number, number, number, number, number];

export interface SearchHit { id: string; name: string; kind: string; lng: number; lat: number; zoom: number; place?: string; bbox?: [number, number, number, number] }

/** Case, diacritics (comma and cedilla forms alike) and punctuation folded away; one space between words. */
export const foldText = (s: string): string =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[‐-―'’`"„”]/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();

// The street-type words (folded), written out or abbreviated. "p-ta" folds to "p ta".
const TYPES: Record<string, string> = {
  str: 'strada', strada: 'strada', strazii: 'strada',
  bd: 'bulevardul', bdul: 'bulevardul', bul: 'bulevardul', blvd: 'bulevardul', bulevardul: 'bulevardul', bulevard: 'bulevardul',
  calea: 'calea', cal: 'calea',
  piata: 'piata', pta: 'piata', 'p ta': 'piata', pt: 'piata',
  aleea: 'aleea', al: 'aleea', aleii: 'aleea',
  soseaua: 'soseaua', sos: 'soseaua', splaiul: 'splaiul', spl: 'splaiul',
  intrarea: 'intrarea', intr: 'intrarea', fundatura: 'fundatura', fnd: 'fundatura', drumul: 'drumul', dr: 'drumul',
  street: 'strada', st: 'strada', avenue: 'bulevardul', ave: 'bulevardul', boulevard: 'bulevardul', square: 'piata', alley: 'aleea', road: 'drumul',
};

const TRAILING: Record<string, string> = {
  street: 'strada', st: 'strada', avenue: 'bulevardul', ave: 'bulevardul', av: 'bulevardul', boulevard: 'bulevardul', blvd: 'bulevardul',
  road: 'drumul', rd: 'drumul', square: 'piata', sq: 'piata', alley: 'aleea', place: 'place', pl: 'place', drive: 'drive', dr: 'drive',
  lane: 'lane', ln: 'lane', terrace: 'terrace', parkway: 'parkway', pkwy: 'parkway', plaza: 'plaza',
};
const DIRECTIONS: Record<string, string> = { w: 'west', west: 'west', e: 'east', east: 'east', n: 'north', north: 'north', s: 'south', south: 'south' };
const UNITS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth'];
const TEENS = ['tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth'];
const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const TENTHS = ['twentieth', 'thirtieth', 'fortieth', 'fiftieth', 'sixtieth', 'seventieth', 'eightieth', 'ninetieth'];
const ORDINAL_WORD: Record<string, number> = Object.fromEntries([
  ...UNITS.map((w, i) => [w, i + 1]), ...TEENS.map((w, i) => [w, i + 10]), ...TENTHS.map((w, i) => [w, (i + 2) * 10]),
]);

/** The ordinals in one spelling: "42nd" and "forty second" -> "42", "fifth" -> "5" (a plain number stays as it is). */
function ordinals(words: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i], t = TENS.indexOf(w), u = UNITS.indexOf(words[i + 1] ?? '');
    if (t >= 0 && u >= 0) { out.push(String((t + 2) * 10 + u + 1)); i++; continue; }
    const suffixed = /^(\d+)(?:st|nd|rd|th)$/.exec(w);
    out.push(suffixed ? suffixed[1] : ORDINAL_WORD[w] !== undefined ? String(ORDINAL_WORD[w]) : w);
  }
  return out;
}

/** "bd. Eroilor" -> { type: 'bulevardul', key: 'eroilor' }; "W 42nd St" -> { type: 'strada', key: 'west 42' }; a text
 *  without a type word has type null. */
export function parseStreet(text: string): { type: string | null; key: string } {
  const { type, key } = parseFull(text);
  return { type, key };
}

/** parseStreet with the trailing type word as written ("terrace" of "Broadway Terrace"), null when the type led or was absent. */
function parseFull(text: string): { type: string | null; key: string; trail: string | null } {
  const f = foldText(text);
  let type: string | null = null, rest = f;
  const two = /^(p ta)\b\s*/.exec(f), m = /^([a-z]+)\b\s*(.*)$/.exec(f);
  if (two) { type = TYPES[two[1]]; rest = f.slice(two[0].length); }
  else if (m && TYPES[m[1]]) { type = TYPES[m[1]]; rest = m[2]; }
  let words = rest ? rest.split(' ') : [], trail: string | null = null;
  if (!type && words.length > 1 && TRAILING[words[words.length - 1]]) { trail = words[words.length - 1]; type = TRAILING[trail]; words = words.slice(0, -1); }
  if (words.length > 1 && DIRECTIONS[words[0]]) words = [DIRECTIONS[words[0]], ...words.slice(1)];
  return { type, key: ordinals(words).join(' '), trail };
}

/** The key without its leading direction ("west 42" -> "42"); the key itself when it has none. */
const undirected = (key: string) => { const w = key.split(' '); return w.length > 1 && DIRECTIONS[w[0]] === w[0] ? w.slice(1).join(' ') : key; };

export function splitHouseNumber(text: string): { street: string; number: string } | null {
  const t = text.trim().replace(/[,;]+\s*$/, '');
  const m = /^(.*?\S)[\s,]+(?:(?:nr|no|numarul|numărul|number|#)\.?\s*)?(\d+\s*[a-zA-Z]?(?:\s*[/-]\s*\d+[a-zA-Z]?)?)(?:[\s,]+(?:bl|bloc|sc|scara|ap|apt|et)\b.*)?$/i.exec(t);
  if (!m || !parseStreet(m[1]).key) return null;
  return { street: m[1].trim(), number: m[2].replace(/\s+/g, '') };
}
const explicitNumber = (text: string) => /[\s,](?:nr|no|numarul|numărul|number|#)\.?\s*\d/i.test(text);

/** The streets as hits (a street without a usable name or box is dropped, never placed at 0, 0). */
export function streetHits(rows: StreetEntry[]): SearchHit[] {
  const out: SearchHit[] = [];
  rows.forEach(([name, lng, lat, w, s, e, n], i) => {
    if (typeof name !== 'string' || !name.trim() || ![lng, lat, w, s, e, n].every((v) => Number.isFinite(v)) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return;
    out.push({ id: `st/${i}`, name: name.trim(), kind: 'street', lng, lat, zoom: 16, bbox: [w, s, e, n] });
  });
  return out;
}

/** The kinds in the order a search prefers them within one match rank. */
const KIND_ORDER: Record<string, number> = { street: 0, landmark: 1, subunit: 2, neighbour: 3, place: 3 };
export const kindOrder = (kind: string) => KIND_ORDER[kind] ?? 9;

/** A street hit: one of the street index, or (without the index) one of the gazetteer's street points. */
const isStreet = (kind: string) => kind === 'street' || kind === 'gz-street';

/** 0 the whole name, 1 starts with the text, 2 a word starts with it, null no match; on the keys (type words dropped).
 *  With the hit's kind: a text that names a street type ("Strada Horea", "Bleecker Street") is not the exact name of a
 *  point that has no type word ("Horea", a statue): the street wins, or the search opens. */
function rankKey(name: string, query: string, kind?: string): number | null {
  const q = parseStreet(query), parsed = parseFull(name);
  // a trailing type word is part of the name for a text without one: "Broadway" is not "Broadway Terrace"
  const n = !q.type && parsed.trail ? { type: null, key: `${parsed.key} ${parsed.trail}` } : parsed;
  const nk = n.key, qk = q.key;
  if (!qk) { const fq = foldText(query); return fq && foldText(name).startsWith(fq) ? 1 : null; } // a lone type word: plain prefix
  // "piata unirii" must not match a street "Strada Unirii" as an exact name: the type words must agree when both are typed
  const typeOk = (!q.type || !n.type || q.type === n.type) && !(q.type && !n.type && kind !== undefined && !isStreet(kind));
  // a bare number ("5") is not the whole name of "5th Avenue"
  const bare = !q.type && /^\d+$/.test(qk);
  if (nk === qk) return typeOk && !bare ? 0 : 1;
  // a numbered street without its direction ("42nd Street") is the whole of "West 42nd Street" and "East 42nd Street"; not
  // for a named one ("Broadway" is not "West Broadway")
  if (/^\d/.test(qk) && undirected(nk) === qk && nk !== qk) return typeOk && !bare ? 0 : 1;
  if (nk.startsWith(qk)) return 1;
  if (nk.split(' ').some((_w, i, a) => i > 0 && a.slice(i).join(' ').startsWith(qk))) return 2;
  const full = foldText(name), fq = foldText(query);
  if (full.startsWith(fq)) return 1;
  return full.includes(fq) ? 3 : null; // somewhere inside, as the place search always did
}

/** The best `max` hits: by match rank (the whole name first), then the kind (street, landmark, neighbourhood, city), then a
 *  typed street-type that agrees with the street's own, then the shorter name; one entry per name and kind. */
export function rankSearch(query: string, hits: SearchHit[], max = 8): SearchHit[] {
  const q = parseStreet(query);
  // B4: a text with a street type word puts the streets (of the index or the gazetteer) first within one rank
  const scored = hits.flatMap((h) => { const r = rankKey(h.name, query, h.kind); return r === null ? [] : [{ h, r, s: q.type && !isStreet(h.kind) ? 1 : 0, t: q.type && parseStreet(h.name).type === q.type ? 0 : 1 }]; });
  scored.sort((a, b) => a.r - b.r || a.s - b.s || kindOrder(a.h.kind) - kindOrder(b.h.kind) || a.t - b.t || a.h.name.length - b.h.name.length || a.h.name.localeCompare(b.h.name));
  const seen = new Set<string>(), out: SearchHit[] = [];
  for (const { h } of scored) {
    const k = `${foldText(h.name)}|${h.kind}`;
    if (seen.has(k)) continue;
    seen.add(k); out.push(h);
    if (out.length >= max) break;
  }
  return out;
}

export interface SearchResult { hits: SearchHit[]; /** the house number the text carried, when it was an address */ number: string | null }

/** The hit is the whole name the text says (type words, directions of a numbered street and ordinal spellings aside). */
export const isExactName = (hit: SearchHit, text: string): boolean => foldText(hit.name) === foldText(text) || rankKey(hit.name, text, hit.kind) === 0;

/** A LEADING house number, the US order ("350 5th Avenue", "350 Fifth Ave"): the number and the street part. Only tried
 *  when the text has no trailing number, and only taken when the rest names a street whole. */
export function splitLeadingNumber(text: string): { street: string; number: string } | null {
  const m = /^(?:(?:no|nr|#)\.?\s*)?(\d+[a-zA-Z]?(?:-\d+)?)[\s,]+(.*\S)\s*$/i.exec(text.trim());
  if (!m || /^(?:st|nd|rd|th)\b/i.test(m[2]) || !parseStreet(m[2]).key) return null;
  return { street: m[2], number: m[1] };
}

/** The panel's list: the streets the text names whole ("W 42nd St", "Bleecker Street") first, then the usual list
 *  without them; a text with no street word and no whole street keeps the usual list as it was. */
export function streetsFirst<T extends SearchHit>(text: string, found: T[], usual: T[]): T[] {
  const whole = found.filter((h) => isStreet(h.kind) && isExactName(h, text));
  if (!whole.length || (!parseStreet(text).type && usual.length)) return usual;
  return [...whole, ...usual.filter((u) => !whole.some((w) => w.id === u.id))].slice(0, Math.max(usual.length, whole.length, 8));
}

/** The search of a text: the whole text first; when it names no street whole and ends in a house number, the street
 *  part is searched and the number reported (the app never places it). A number first ("350 5th Avenue") counts only
 *  when the rest is a whole street name. */
export function searchPlaces(query: string, hits: SearchHit[], max = 8): SearchResult {
  const whole = rankSearch(query, hits, max);
  const sp = splitHouseNumber(query);
  if (!sp) {
    const lead = splitLeadingNumber(query);
    if (!lead || whole.some((h) => isStreet(h.kind) && rankKey(h.name, query, h.kind) === 0)) return { hits: whole, number: null };
    const streets = rankSearch(lead.street, hits.filter((h) => isStreet(h.kind)), max);
    return streets.length && rankKey(streets[0].name, lead.street, streets[0].kind) === 0 ? { hits: streets, number: lead.number } : { hits: whole, number: null };
  }
  const exactWhole = whole.some((h) => isStreet(h.kind) && rankKey(h.name, query, h.kind) === 0);
  if (exactWhole && !explicitNumber(query)) return { hits: whole, number: null };
  const streets = rankSearch(sp.street, hits.filter((h) => isStreet(h.kind)), max);
  if (!streets.length) return { hits: whole, number: null };
  // text that is still a prefix of a longer street name is a name being typed, not an address
  if (!explicitNumber(query) && whole.length && !streets.some((h) => rankKey(h.name, sp.street, h.kind) === 0)) return { hits: whole, number: null };
  return { hits: streets, number: sp.number };
}

/** The line said (aria-live) and shown when an address went to its street. */
export const NUMBER_NOTE: Record<Lang, string> = { en: 'The exact number is not available yet.', ro: 'Numărul exact nu e încă disponibil.' };

/** The zoom that frames a box in a viewport (Web Mercator, 512 px world at zoom 0 as MapLibre), clamped to 13..18. */
export function zoomForBbox(bbox: [number, number, number, number], width: number, height: number, padding = 80): number {
  const [w, s, e, n] = bbox;
  const merc = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
  const dx = Math.max((e - w) / 360, 1e-9), dy = Math.max((merc(n) - merc(s)) / (2 * Math.PI), 1e-9);
  const zx = Math.log2(Math.max(width - 2 * padding, 100) / 512 / dx), zy = Math.log2(Math.max(height - 2 * padding, 100) / 512 / dy);
  return Math.min(18, Math.max(13, Math.min(zx, zy)));
}
