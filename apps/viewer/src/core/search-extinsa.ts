// Pure functions over the place's files; used by ui/ask-run.ts only with the flag.
// - What is sold where: "where can I buy bread near Piata Unirii" / "unde pot cumpara paine langa Grigorescu". The product
//   word goes through the iD presets' own names and search terms (core/buy-words.json, built by
//   pipeline/sources/search_extended.py from server/osm_phrases.json) to the shop kinds that sell it; one kind is
//   answered (the nearest ones, in a straight line), several are asked back as buttons, none falls through to the
//   search's usual answer (asked back). OSM records the kind of shop, never its shelves: the answer says so.
// - By bus: "which bus goes from X to Y" (lines that stop within 400 m of both ends), "nearest stop of line 24 to X";
//   "by bus" inside a buy question adds each shop's nearest stop and the lines shared with the stops near X. From the
//   OSM route relations (transit-lines.json); no direction, no timetable (the operator's GTFS is tier D), said so.
// - The price: Monitorul Preturilor has no licence: "price unknown", never ordered by price.
import { sourceDate, sourceDateText } from '@orizont3d/data/manifest';
import type { Lang } from './types';
import { fold, type Entry } from './ask';
import { dist, PACE_M_PER_MIN, type Pt } from './place-card';
import { countText } from './search-ask';
import BUY_GROUPS_FILE from './buy-groups.json';

/** A word -> its shop kinds in tiers (the first tier listed first). One line per word in core/buy-groups.json; a word
 *  there wins over the dictionary and is never asked back. */
export const BUY_GROUPS: Record<string, string[][]> = BUY_GROUPS_FILE.groups;

export interface Preset { tags: Record<string, string>; label: { en: string; ro: string | null }; plural: { en: string; ro: string | null } }
export interface BuyWords { presets: Record<string, Preset>; words: Record<Lang, Record<string, [string, string][]>> }
// The words (core/buy-words.json, ~90 KB) are their own lazy chunk: the caller loads them and hands them over once
// (loadBuyWords), so this small file can sit with the search's answer without the dictionary.
let BUY_WORDS: BuyWords = { presets: {}, words: { en: {}, ro: {} } };
export const setBuyWords = (w: BuyWords) => { BUY_WORDS = w; };
export const buyWordsReady = () => Object.keys(BUY_WORDS.presets).length > 0;
export async function loadBuyWords(): Promise<void> { if (!buyWordsReady()) setBuyWords((await import('./buy-words.json')).default as unknown as BuyWords); }

/** [id, name, lon, lat, preset, brand, opening_hours] (data/<place>/buy-places.json). */
export type BuyRow = [string, string | null, number, number, string, string | null, string | null];
/** [id, name, lon, lat, lines] (data/<place>/transit-lines.json). */
export type StopRow = [string, string, number, number, string[]];
/** `osm_extracted` is the day the step that wrote the file RAN (its name is older than this rule); `osm_data_date` is
 *  the day the OSM data is from. */
export interface PlaceRows<R> { osm_extracted: string; osm_data_date?: string; rows: R[] }
export function osmDateText(d: { osm_extracted?: string; osm_data_date?: string } | null | undefined, lang: Lang): string {
  const sd = sourceDate({ source: 'OpenStreetMap', license: 'ODbL-1.0', extracted: d?.osm_extracted ?? null, osm_data_date: d?.osm_data_date ?? null }, lang);
  return sourceDateText(sd, lang) ?? '';
}

/** A stop counts as near a point within this straight line (about 5 minutes on foot). */
export const STOP_RADIUS_M = 400;
/** A neighbourhood (gazetteer kind 'place') is an area named at one point: its stops count within this. */
export const AREA_STOP_RADIUS_M = 1000;
const radiusOf = (e: Entry) => (e[3] === 'place' ? AREA_STOP_RADIUS_M : STOP_RADIUS_M);
export const NEAREST_N = 10;

const GENERIC = new Set(['shop', 'shops', 'store', 'stores', 'retailer', 'retailers', 'market', 'markets', 'magazin', 'magazine', 'magazinul', 'magazinele', 'produse', 'products', 'product',
  // words of the question itself that an iD term also uses: "unde pot cumpara" (pot = cannabis / pottery), "frozen" (ice cream)
  'pot', 'frozen']);
const BUY = /\b(buy|purchase|sells?|selling|cumpar|cumpara|cumparati|cumparam|cumpere|se vinde|se vand|vinde|vand)\b/;
const SHOP_WITH = /\b(magazin|magazine|magazinul|shop|shops|store|stores)\b.*\b(with|selling|that|cu|care|unde|where)\b/;
const PRICE = /\b(cheap|cheaper|cheapest|inexpensive|price|prices|priced|cost|costs|ieftin|ieftina|ieftine|ieftini|pret|preturi|preturile|pretul|preturilor|costa)\b/;
const BUS_IN = /\b(bus|buses|tram|trolleybus|public transport|autobuz|autobuzul|autobuze|tramvai|tramvaiul|troleibuz|troleibuzul|transport in comun)\b/;
const LINE = /\b(?:line|linia|liniei|linie|bus|autobuzul|autobuz|tram|tramvaiul|trolleybus|troleibuzul|number|nr)\s+(m?\d{1,3}[a-z]?)\b/;
const DIST = /(\d+(?:[.,]\d+)?)\s*(minute|minutes|minut|mins|min|kilometri|kilometers|kilometres|km|metri|meters|metres|m)\b/;
// A place phrase: after a connector; the strong ones (near, around) first.
const STRONG = [' near ', ' around ', ' close to ', ' next to ', ' nearby ', ' from ', ' langa ', ' aproape de ', ' in apropiere de ', ' in zona ', ' in jurul ', ' de la '];
const WEAK = [' in ', ' at ', ' of ', ' to ', ' din ', ' la ', ' de ', ' prin ', ' spre '];
// It ends at a clause's start.
const BREAK = /,| (?:by|with|that|which|where|easy|easily|cu|unde|care|usor|for|pentru|and|si) /;

const folded = new WeakMap<Entry[], string[]>();
const foldedNames = (places: Entry[]) => { let f = folded.get(places); if (!f) { f = places.map((e) => fold(e[0])); folded.set(places, f); } return f; };

/** The place at the start of `tail`: the longest run of words that is a name (exact, folded), else, for two words or
 *  more, the start of a name ("piata mihai viteazu" -> "Piața Mihai Viteazul"). One word is never a prefix. */
export function placeAt(tail: string, places: Entry[], city = ''): { e: Entry; words: number } | null {
  const ws = tail.split(BREAK)[0].trim().split(' ').filter(Boolean);
  const names = foldedNames(places), c = fold(city);
  const ok = (i: number) => i >= 0 && names[i] !== c && names[i] !== 'cluj';
  for (let n = Math.min(ws.length, 7); n >= 1; n--) {
    const h = ws.slice(0, n).join(' ');
    if (h.length < 3) continue;
    const i = names.findIndex((x) => x === h);
    if (ok(i)) return { e: places[i], words: n };
  }
  for (let n = Math.min(ws.length, 7); n >= 2; n--) {
    const h = ws.slice(0, n).join(' ');
    const i = names.findIndex((x) => x.startsWith(h));
    if (ok(i)) return { e: places[i], words: n };
  }
  return null;
}

/** The first place named after a connector (the strong ones first), with the span of its words in `t`. */
export function findPlaceIn(t: string, places: Entry[], city = ''): { e: Entry; from: number; to: number; heard: string } | null {
  let heard = '';
  for (const group of [STRONG, WEAK]) {
    const at = group.flatMap((c) => { const out: { i: number; c: string }[] = []; let i = t.indexOf(c); while (i >= 0) { out.push({ i, c }); i = t.indexOf(c, i + 1); } return out; }).sort((a, b) => a.i - b.i);
    for (const { i, c } of at) {
      const start = i + c.length, tail = t.slice(start);
      const hit = placeAt(tail, places, city);
      if (hit) { const span = tail.split(' ').filter(Boolean).slice(0, hit.words).join(' '); return { e: hit.e, from: start, to: start + span.length, heard: span }; }
      if (!heard && group === STRONG) heard = tail.split(BREAK)[0].trim();
    }
  }
  return null;
}

const label = (pid: string, lang: Lang, plural = false) => { const p = BUY_WORDS.presets[pid]; if (!p) return pid; const x = plural ? p.plural : p.label; return (lang === 'ro' ? x.ro : null) ?? (plural ? p.plural.en : p.label.en); };
const tagText = (pid: string) => Object.entries(BUY_WORDS.presets[pid]?.tags ?? {}).map(([k, v]) => `${k}=${v}`).join(' + ');

export interface Heard { word: string; pids: string[]; strength: 'name' | 'term'; tiers?: string[][] }
/** The shop kinds the text names (an iD preset's name) and the products it names (search terms, local words), longest
 *  first, never overlapping; the generic "shop" / "store" never counts. */
export function productsIn(t: string): { names: Heard[]; products: Heard[] } {
  const padded = ` ${t.replace(/[.,|]/g, ' ')} `;
  const hits: { word: string; at: number; pids: string[]; strength: 'name' | 'term'; tiers?: string[][] }[] = [];
  for (const [w, tiers] of Object.entries(BUY_GROUPS)) {
    const at = padded.indexOf(` ${w} `);
    if (at >= 0) hits.push({ word: w, at, pids: [...new Set(tiers.flat())], strength: 'term', tiers });
  }
  for (const lang of ['en', 'ro'] as Lang[]) {
    for (const [w, rows] of Object.entries(BUY_WORDS.words[lang])) {
      if (w.length < 3 || GENERIC.has(w) || BUY_GROUPS[w]) continue;
      const at = padded.indexOf(` ${w} `);
      if (at < 0) continue;
      const names = rows.filter(([pid, s]) => s === 'name' && pid !== 'shop').map(([pid]) => pid);
      const terms = rows.filter(([pid, s]) => s !== 'name' && pid !== 'shop').map(([pid]) => pid);
      if (names.length) hits.push({ word: w, at, pids: [...new Set(names)], strength: 'name' });
      else if (terms.length) hits.push({ word: w, at, pids: [...new Set(terms)], strength: 'term' });
    }
  }
  hits.sort((a, b) => b.word.length - a.word.length || a.at - b.at);
  const taken: [number, number][] = [], out: Heard[] = [];
  for (const h of hits) {
    const a = h.at, b = h.at + h.word.length + 1;
    if (taken.some(([x, y]) => a < y && x < b)) continue;
    if (out.some((o) => o.word === h.word)) continue;
    taken.push([a, b]); out.push({ word: h.word, pids: h.pids, strength: h.strength, ...(h.tiers ? { tiers: h.tiers } : {}) });
  }
  return { names: out.filter((h) => h.strength === 'name'), products: out.filter((h) => h.strength === 'term') };
}

export type ExtQuery =
  | { kind: 'buy'; presets: string[]; heard: Heard[]; place: Entry | null; heardPlace: string; metres: number | null; price: boolean; bus: boolean; tiers?: string[][] }
  | { kind: 'which-kind'; word: string; choices: string[]; price: boolean }
  | { kind: 'bus-between'; from: Entry | null; to: Entry | null; heardFrom: string; heardTo: string }
  | { kind: 'line-stop'; line: string; place: Entry | null; heardPlace: string };

/** Which family the text belongs to, before any file is read: 'buy', 'bus' or null (the search's usual way). */
export function extKind(text: string): 'buy' | 'bus' | null {
  const t = fold(text.replace(/[-‐]/g, ' '));
  if (BUY.test(t) || SHOP_WITH.test(t)) return 'buy';
  if (BUS_IN.test(t) || LINE.test(t)) return 'bus';
  return null;
}

/** Several words' tiers into one: tier i of each word into tier i, a kind kept at its first (earliest) tier. */
export function mergeTiers(all: string[][][]): string[][] {
  const out: string[][] = [], seen = new Set<string>();
  for (let i = 0; i < Math.max(0, ...all.map((t) => t.length)); i++) {
    const tier = all.flatMap((t) => t[i] ?? []).filter((p) => !seen.has(p) && seen.add(p));
    if (tier.length) out.push(tier);
  }
  return out;
}

/** The rows to list, at most `n`: with one tier, the nearest; with several, each later tier keeps up to n / tiers rows
 *  (when it has them) and the first tiers fill the rest, so the first kind leads but the others are never pushed out.
 *  `hits` are sorted by distance. The list is the first tier's rows, then the next tier's, each by distance. */
export function pickTiers<H extends { pid: string }>(hits: H[], tiers: string[][] | undefined, n: number): H[] {
  if (!tiers || tiers.length < 2) return hits.slice(0, n);
  const by = tiers.map((t) => hits.filter((h) => t.includes(h.pid)));
  const share = Math.floor(n / tiers.length);
  const out: H[] = [];
  by.forEach((rows, i) => {
    const later = by.slice(i + 1).reduce((s, r) => s + Math.min(r.length, share), 0);
    out.push(...rows.slice(0, Math.max(0, n - out.length - later)));
  });
  return out;
}

const BETWEEN: RegExp[] = [/\bfrom (.+?) to (.+)$/, /\bbetween (.+?) and (.+)$/, /\b(?:de la|din) (.+?) (?:pana la|pana in|spre|la|in) (.+)$/, /\bintre (.+?) si (.+)$/];

/** The question read into a query of the extension, or null when it is not one (the search's usual answer follows). */
export function parseExt(text: string, gazetteer: Entry[], opts: { city?: string; stops?: StopRow[] } = {}): ExtQuery | null {
  const t = fold(text.replace(/[-‐]/g, ' ').replace(/[()?!]/g, ' '));
  const fam = extKind(text);
  if (fam === 'buy') {
    const p = findPlaceIn(t, gazetteer, opts.city);
    const rest = p ? `${t.slice(0, p.from)} | ${t.slice(p.to)}` : t;
    const { names, products } = productsIn(rest);
    const price = PRICE.test(t), bus = BUS_IN.test(t);
    let presets: string[];
    let tiers: string[][] | undefined;
    if (names.length) presets = [...new Set(names.flatMap((h) => h.pids))];
    else {
      if (!products.length) return null;
      const amb = products.find((h) => !h.tiers && h.pids.length > 1);
      if (amb) return { kind: 'which-kind', word: amb.word, choices: amb.pids, price };
      presets = [...new Set(products.flatMap((h) => h.pids))];
      if (products.some((h) => h.tiers)) tiers = mergeTiers(products.map((h) => h.tiers ?? [h.pids]));
    }
    const d = DIST.exec(t);
    const metres = d ? (d[2].startsWith('min') ? Number(d[1].replace(',', '.')) * PACE_M_PER_MIN : d[2].startsWith('k') ? Number(d[1].replace(',', '.')) * 1000 : Number(d[1].replace(',', '.'))) : null;
    const heardPlace = p?.heard ?? '';
    return { kind: 'buy', presets: tiers ? tiers.flat() : presets, heard: [...names, ...products], place: p?.e ?? null, heardPlace, metres: metres === null ? null : Math.round(metres), price, bus, ...(tiers && tiers.length > 1 ? { tiers } : {}) };
  }
  if (fam === 'bus') {
    const places = [...gazetteer, ...(opts.stops ?? []).map((s) => [s[1], s[2], s[3], 'stop'] as Entry)];
    for (const re of BETWEEN) {
      const m = re.exec(t);
      if (!m) continue;
      const a = placeAt(m[1], places, opts.city), b = placeAt(m[2], places, opts.city);
      return { kind: 'bus-between', from: a?.e ?? null, to: b?.e ?? null, heardFrom: m[1].split(BREAK)[0].trim(), heardTo: m[2].split(BREAK)[0].trim() };
    }
    const l = LINE.exec(t);
    if (l) {
      const p = findPlaceIn(t.slice(0, l.index) + ' '.repeat(l[0].length) + t.slice(l.index + l[0].length), places, opts.city);
      return { kind: 'line-stop', line: l[1].toUpperCase(), place: p?.e ?? null, heardPlace: p?.heard ?? '' };
    }
  }
  return null;
}

export interface ExtRow { name: string; kind: string; m: number | null; extra: string; at: Pt }
export interface ExtAnswer {
  title: string;
  notes: string[];
  rows: ExtRow[];
  columns: [string, string, string, string];
  from: Pt | null;
  /** The question asked back: each choice rewrites the question. */
  choices: { label: string; question: string }[];
  sources: string[];
  /** The answer is a question asked back (nothing counted). */
  asks: boolean;
}

const nf = (lang: Lang) => new Intl.NumberFormat(lang === 'ro' ? 'ro-RO' : 'en-GB', { maximumFractionDigits: 0 });
const minutes = (m: number) => Math.max(1, Math.round(m / PACE_M_PER_MIN));
const L = {
  en: {
    cols: ['Name', 'Kind', 'Distance', 'Notes'] as [string, string, string, string], stopCols: ['Stop', 'Lines', 'Distance', 'Notes'] as [string, string, string, string], lineCols: ['Line', 'Stop near the start', 'Stop near the end', 'Notes'] as [string, string, string, string],
    unnamed: '(no name in OSM)', hours: (h: string) => `hours as mapped: ${h} (to check)`,
    read: (w: string, kinds: string) => `Read: "${w}" = ${kinds}.`, kinds: (pid: string) => `"${label(pid, 'en')}" (${tagText(pid)})`,
    shelves: 'OpenStreetMap records the kind of shop, not what is on its shelves: another shop (a supermarket) may sell it too, and this one may be out of it.',
    straight: 'Distances are in a straight line; the walk at 4.5 km/h is longer along the streets.',
    price: 'Price unknown: no open source of shop prices is available. Monitorul Preturilor (Consiliul Concurentei) states no license for reuse, so nothing is ordered by price.',
    busNote: `Stops and lines from the OpenStreetMap route relations; a stop counts within ${STOP_RADIUS_M} m in a straight line (${nf('en').format(AREA_STOP_RADIUS_M)} m around a neighborhood's point). No direction and no timetable: check the operator before you go.`,
    nearestStop: (s: string, m: number, lines: string) => `stop ${s} (${m} m): ${lines}`, direct: (l: string) => `direct from the start: ${l}`, noDirect: 'no line shared with the stops near the start',
    found: (n: string, near: string) => `${n} near ${near}, the nearest first.`,
    foundTiers: (n: string, near: string, first: string) => `${n} near ${near}: ${first} first, each by distance.`,
    within: (n: string, m: number, near: string) => `${n} within ${nf('en').format(m)} m of ${near}.`,
    none: (what: string, near: string) => `No ${what} mapped in OpenStreetMap near ${near}.`,
    where: (n: string) => `Near where? ${n} mapped in the place; name a place ("... near Piata Unirii") to list the nearest.`,
    which: (w: string) => `"${w}" names more than one kind of shop. Which one?`,
    between: (lines: string, a: string, b: string) => `Lines that stop near both ${a} and ${b}: ${lines}.`,
    noLine: (a: string, b: string) => `No single line stops near both ${a} and ${b}. A change may work; it is not computed here.`,
    noStopNear: (a: string, r = STOP_RADIUS_M) => `No mapped stop within ${nf('en').format(r)} m of ${a}.`,
    unknownPlace: (h: string) => `"${h}" is not in the place's gazetteer or its stops. Try another name.`,
    missingEnds: 'From where to where? For example "which bus goes from Piata Unirii to Grigorescu".',
    lineStops: (l: string, p: string) => `The stops of line ${l} nearest to ${p}.`,
    unknownLine: (l: string, some: string) => `Line ${l} is not in the place's OpenStreetMap routes. Lines mapped: ${some}.`,
    lineWhere: (l: string) => `Near where? For example "nearest stop of line ${l} to Piata Unirii".`,
    srcOsm: (d: string) => `Source: OpenStreetMap contributors (ODbL).${d ? ` ${d}.` : ''}`, srcWords: 'Words: iD tagging schema presets (ISC) and a short local list.',
    m: (m: number) => `${nf('en').format(m)} m (~${minutes(m)} min)`,
  },
  ro: {
    cols: ['Nume', 'Tip', 'Distanță', 'Note'] as [string, string, string, string], stopCols: ['Stație', 'Linii', 'Distanță', 'Note'] as [string, string, string, string], lineCols: ['Linie', 'Stația de lângă plecare', 'Stația de lângă sosire', 'Note'] as [string, string, string, string],
    unnamed: '(fără nume în OSM)', hours: (h: string) => `program cartat: ${h} (de verificat)`,
    read: (w: string, kinds: string) => `Citit: "${w}" = ${kinds}.`, kinds: (pid: string) => `„${label(pid, 'ro')}” (${tagText(pid)})`,
    shelves: 'OpenStreetMap înregistrează tipul magazinului, nu ce e pe rafturi: îl poate vinde și alt magazin (un supermarket), iar acesta poate să nu-l aibă.',
    straight: 'Distanțele sunt în linie dreaptă; pe jos, cu 4,5 km/h, drumul pe străzi e mai lung.',
    price: 'Preț necunoscut: nu există o sursă deschisă a prețurilor din magazine. Monitorul Prețurilor (Consiliul Concurenței) nu declară o licență de reutilizare, deci nimic nu e ordonat după preț.',
    busNote: `Stațiile și liniile vin din relațiile de rută OpenStreetMap; o stație contează până la ${STOP_RADIUS_M} m în linie dreaptă (${nf('ro').format(AREA_STOP_RADIUS_M)} m în jurul punctului unui cartier). Fără sens de mers și fără orar: verifică la operator înainte de drum.`,
    nearestStop: (s: string, m: number, lines: string) => `stația ${s} (${m} m): ${lines}`, direct: (l: string) => `direct de la plecare: ${l}`, noDirect: 'nicio linie comună cu stațiile de lângă plecare',
    found: (n: string, near: string) => `${n} lângă ${near}, cele mai apropiate primele.`,
    foundTiers: (n: string, near: string, first: string) => `${n} lângă ${near}: întâi ${first}, fiecare după distanță.`,
    within: (n: string, m: number, near: string) => `${n} la cel mult ${nf('ro').format(m)} m de ${near}.`,
    none: (what: string, near: string) => `Nu sunt ${what} cartate în OpenStreetMap lângă ${near}.`,
    where: (n: string) => `Lângă ce loc? Cartate în oraș: ${n}; numește un loc („... lângă Piața Unirii”) ca să le văd pe cele mai apropiate.`,
    which: (w: string) => `„${w}” numește mai multe tipuri de magazin. Care dintre ele?`,
    between: (lines: string, a: string, b: string) => `Liniile care opresc și lângă ${a}, și lângă ${b}: ${lines}.`,
    noLine: (a: string, b: string) => `Nicio linie nu oprește și lângă ${a}, și lângă ${b}. Poate merge cu o schimbare; aici nu se calculează.`,
    noStopNear: (a: string, r = STOP_RADIUS_M) => `Nicio stație cartată la cel mult ${nf('ro').format(r)} m de ${a}.`,
    unknownPlace: (h: string) => `„${h}” nu e în gazetteer-ul locului și nici printre stații. Încearcă alt nume.`,
    missingEnds: 'De unde până unde? De exemplu „ce autobuz merge de la Piața Unirii la Grigorescu”.',
    lineStops: (l: string, p: string) => `Stațiile liniei ${l} cele mai apropiate de ${p}.`,
    unknownLine: (l: string, some: string) => `Linia ${l} nu e în rutele OpenStreetMap ale locului. Linii cartate: ${some}.`,
    lineWhere: (l: string) => `Lângă ce loc? De exemplu „cea mai apropiată stație a liniei ${l} de Piața Unirii”.`,
    srcOsm: (d: string) => `Sursa: contribuitorii OpenStreetMap (ODbL).${d ? ` ${d}.` : ''}`, srcWords: 'Cuvintele: preseturile iD tagging schema (ISC) și o listă locală scurtă.',
    m: (m: number) => `${nf('ro').format(m)} m (~${minutes(m)} min)`,
  },
};

const near = (stops: StopRow[], at: Pt, r = STOP_RADIUS_M) => stops.filter((s) => s[4].length).map((s) => ({ s, m: Math.round(dist(at, [s[2], s[3]])) })).filter((x) => x.m <= r).sort((a, b) => a.m - b.m);
const lineOrder = (a: string, b: string) => { const n = (x: string) => Number(x.replace(/\D/g, '')) || 0; return Number(!/^\d/.test(a)) - Number(!/^\d/.test(b)) || n(a) - n(b) || a.localeCompare(b); };

/** The answer to a query, from the place's rows (buy places, stops), in the question's language. */
export function answerExt(q: ExtQuery, lang: Lang, data: { buy?: PlaceRows<BuyRow> | null; stops?: PlaceRows<StopRow> | null }, question: string): ExtAnswer {
  const t = L[lang];
  const base: ExtAnswer = { title: '', notes: [], rows: [], columns: t.cols, from: null, choices: [], sources: [], asks: false };
  if (q.kind === 'which-kind') {
    return { ...base, asks: true, title: t.which(q.word), choices: q.choices.map((pid) => ({ label: label(pid, lang), question: `${question} (${label(pid, lang)})` })), notes: q.price ? [t.price] : [], sources: [t.srcWords] };
  }
  if (q.kind === 'buy') {
    const rows = data.buy?.rows ?? [];
    const whatOf = (pids: string[]) => new Intl.ListFormat(lang === 'ro' ? 'ro-RO' : 'en-GB', { type: 'conjunction' }).format(pids.map((p) => label(p, lang, true)));
    const what = whatOf(q.presets);
    // The count names the kinds actually listed ("1 bakery", not "1 bakeries and supermarkets").
    const count = (n: number, pids = q.presets) => countText(n, { one: pids.length === 1 ? label(pids[0], lang).toLowerCase() : undefined, many: whatOf(pids) }, lang);
    const kinds = q.presets.map(t.kinds).join(lang === 'ro' ? ' sau ' : ' or ');
    const notes = [t.read(q.heard.map((h) => h.word).join(', '), kinds), t.shelves];
    const sources = [t.srcOsm(osmDateText(data.buy, lang)), t.srcWords];
    const all = rows.filter((r) => q.presets.includes(r[4]));
    if (q.price) notes.push(t.price);
    if (!q.place) return { ...base, asks: true, title: t.where(count(all.length)), notes, sources };
    const c: Pt = [q.place[1], q.place[2]];
    let hits = all.map((r) => ({ r, pid: r[4], m: Math.round(dist(c, [r[2], r[3]])) })).sort((a, b) => a.m - b.m || a.r[0].localeCompare(b.r[0]));
    if (q.metres !== null) hits = hits.filter((h) => h.m <= q.metres!);
    const total = hits.length;
    const inAll = q.presets.filter((p) => hits.some((h) => h.pid === p));
    hits = pickTiers(hits, q.tiers, NEAREST_N);
    const listed = q.presets.filter((p) => hits.some((h) => h.pid === p));
    notes.push(t.straight);
    const stops = data.stops?.rows ?? [];
    const startLines = q.bus ? new Set(near(stops, c, radiusOf(q.place)).flatMap((x) => x.s[4])) : new Set<string>();
    if (q.bus) notes.push(t.busNote);
    const out: ExtRow[] = hits.map(({ r, m }) => {
      const extra: string[] = [];
      if (r[6]) extra.push(t.hours(r[6]));
      if (q.bus) {
        const st = near(stops, [r[2], r[3]])[0];
        if (!st) extra.push(t.noStopNear(r[1] ?? t.unnamed));
        else {
          extra.push(t.nearestStop(st.s[1], st.m, st.s[4].join(', ')));
          const direct = st.s[4].filter((l) => startLines.has(l));
          extra.push(direct.length ? t.direct(direct.join(', ')) : t.noDirect);
        }
      }
      const name = r[1] ?? (r[5] ? `${r[5]} ${t.unnamed}` : t.unnamed);
      return { name, kind: label(r[4], lang), m, extra: extra.join('; '), at: [r[2], r[3]] };
    });
    const firstTier = q.tiers && listed.some((p) => q.tiers![0].includes(p)) && listed.some((p) => !q.tiers![0].includes(p)) ? whatOf(q.tiers[0]) : null;
    const title = !total ? t.none(what, q.place[0])
      : q.metres !== null ? t.within(count(total, inAll), q.metres, q.place[0])
      : firstTier ? t.foundTiers(count(hits.length, listed), q.place[0], firstTier)
      : t.found(count(hits.length, listed), q.place[0]);
    return { ...base, title, notes, rows: out, from: c, sources };
  }
  const stops = data.stops?.rows ?? [];
  const sources = [t.srcOsm(osmDateText(data.stops, lang))];
  if (q.kind === 'bus-between') {
    if (!q.from || !q.to) {
      const h = !q.from ? q.heardFrom : q.heardTo;
      return { ...base, asks: true, title: h ? t.unknownPlace(h) : t.missingEnds, sources };
    }
    const a: Pt = [q.from[1], q.from[2]], b: Pt = [q.to[1], q.to[2]];
    const na = near(stops, a, radiusOf(q.from)), nb = near(stops, b, radiusOf(q.to));
    if (!na.length || !nb.length) return { ...base, title: !na.length ? t.noStopNear(q.from[0], radiusOf(q.from)) : t.noStopNear(q.to[0], radiusOf(q.to)), notes: [t.busNote], from: a, sources };
    const lines = [...new Set(na.flatMap((x) => x.s[4]))].filter((l) => nb.some((y) => y.s[4].includes(l))).sort(lineOrder);
    if (!lines.length) return { ...base, title: t.noLine(q.from[0], q.to[0]), notes: [t.busNote], from: a, sources };
    const rows: ExtRow[] = lines.map((l) => {
      const sa = na.find((x) => x.s[4].includes(l))!, sb = nb.find((y) => y.s[4].includes(l))!;
      return { name: l, kind: `${sa.s[1]} (${sa.m} m)`, m: null, extra: `${sb.s[1]} (${sb.m} m)`, at: [sa.s[2], sa.s[3]] };
    });
    return { ...base, title: t.between(lines.join(', '), q.from[0], q.to[0]), notes: [t.busNote], rows, columns: [t.lineCols[0], t.lineCols[1], t.lineCols[2], t.lineCols[3]], from: a, sources };
  }
  // line-stop
  const known = [...new Set(stops.flatMap((s) => s[4]))].sort(lineOrder);
  const line = known.find((l) => l.toUpperCase() === q.line);
  if (!line) return { ...base, asks: true, title: t.unknownLine(q.line, known.join(', ')), sources };
  if (!q.place) return { ...base, asks: true, title: q.heardPlace ? t.unknownPlace(q.heardPlace) : t.lineWhere(line), sources };
  const c: Pt = [q.place[1], q.place[2]];
  const best = stops.filter((s) => s[4].includes(line)).map((s) => ({ s, m: Math.round(dist(c, [s[2], s[3]])) })).sort((a, b) => a.m - b.m).slice(0, 3);
  const rows: ExtRow[] = best.map(({ s, m }) => ({ name: s[1], kind: s[4].join(', '), m, extra: '', at: [s[2], s[3]] }));
  return { ...base, title: t.lineStops(line, q.place[0]), notes: [t.straight, t.busNote], rows, columns: t.stopCols, from: c, sources };
}

/** The distance cell's text (empty when the row has none). */
export const distCell = (m: number | null, lang: Lang) => (m === null ? '' : L[lang].m(m));
