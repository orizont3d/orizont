import type { Lang } from './types';
import { fold, KINDS, type Entry, type Kind } from './ask';
import { EXT_SEARCH_FLAG, extQuestion } from './cautare-extinsa-flag';

/** The kinds only the query service counts (its own files: OSM pharmacies and parks, the transit stops); the
 *  local rule has no data for them and says so, it never counts them from another layer. */
const S = (id: string, ro: string, en: string, wro: string[], wen: string[]): Kind => ({ id, kinds: [id], label: { ro, en }, tags: '', words: { ro: wro, en: wen } });
export const SERVICE_KINDS: Kind[] = [
  S('pharmacy', 'farmacii', 'pharmacies', ['farmacii', 'farmaciile', 'farmacia', 'farmacie'], ['pharmacies', 'pharmacy']),
  S('park', 'parcuri', 'parks', ['parcuri', 'parcurile', 'parcul', 'parc'], ['parks', 'park']),
  S('stops', 'stații de transport public', 'public transport stops', ['statii', 'statiile', 'statie', 'statia', 'opriri'], ['public transport stops', 'transit stops', 'stops']),
  S('bus_stops', 'stații de autobuz', 'bus stops', ['statii de autobuz', 'statia de autobuz'], ['bus stops', 'bus stop']),
  S('tram_stops', 'stații de tramvai', 'tram stops', ['statii de tramvai', 'statia de tramvai'], ['tram stops', 'tram stop']),
  S('trolleybus_stops', 'stații de troleibuz', 'trolleybus stops', ['statii de troleibuz', 'statia de troleibuz'], ['trolleybus stops', 'trolleybus stop']),
];
/** Every kind the search knows (the menu, the question's words). */
export const ALL_KINDS: Kind[] = [...KINDS, ...SERVICE_KINDS];
/** Whether the question names a kind only the service counts. */
export const serviceOnly = (text: string) => { const t = ` ${fold(text)} `; return SERVICE_KINDS.some((k) => [...k.words.ro, ...k.words.en].some((w) => t.includes(` ${w} `))) && !KINDS.some((k) => [...k.words.ro, ...k.words.en].some((w) => t.includes(` ${w} `))); };

const DIST = /(\d+(?:[.,]\d+)?)\s*(minute|minutes|minut|mins|min|kilometri|kilometers|kilometres|km|metri|meters|metres|m)\b/;
const START = /^(how many|how much|cate|cati)\b/;
// The intents the service reads (list, exists, nearest, count), at the start of the text, with words after them; a
// lone word stays a place search (a name may start with it).
const INTENT_START = /^(which|where are|where is|show me|find me|find|list|count|are there|is there|any|nearest|closest|the nearest|the closest|numara|care|unde sunt|unde gasesc|unde se afla|unde|arata mi|arata|gaseste mi|gaseste|exista|am vreo|am vreun|e vreo|e vreun|cel mai apropiat|cea mai apropiata|cele mai apropiate|cei mai apropiati)\s+\S+\s+\S+/;
// A time in words ("ten minutes", "zece minute", "half an hour", "un sfert de ora") and the walk words.
const NUM_WORD = '(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty(?: \\w+)?|thirty|unu|doi|doua|trei|patru|cinci|sase|sapte|opt|noua|zece|unsprezece|doisprezece|douasprezece|treisprezece|paisprezece|cincisprezece|saisprezece|saptesprezece|optsprezece|nouasprezece|douazeci(?: si \\w+)?|treizeci)';
const DIST_WORDS = new RegExp(`\\b(${NUM_WORD}(?: de)? (?:minute|minutes|minut|mins|min)|half an hour|a quarter of an hour|jumatate de ora|(?:un )?sfert de ora)\\b`);
const WALKISH = /\b(walk|walking|on foot|by foot|pe jos|de mers|reach|ajung|near me|langa mine|from here|de aici)\b/;

export function isQuestion(text: string): boolean {
  const t = fold(text.replace(/[-‐]/g, ' '));
  if (START.test(t) || INTENT_START.test(t)) return true;
  if (EXT_SEARCH_FLAG.enabled && extQuestion(text)) return true;
  if (DIST_WORDS.test(t)) return true;
  if (!DIST.test(t)) return false;
  if (WALKISH.test(t)) return true;
  return ALL_KINDS.some((k) => [...k.words.ro, ...k.words.en].some((w) => ` ${t} `.includes(` ${w} `)));
}

export type Mode = 'walk' | 'circle';
export interface Controls { kind: string; mode: Mode; minutes: number; metres: number; place: string; /** a kind of the OSM dictionary (`osm:...`): the words the question used for it */ label?: string }

/** The question written from the controls, in the field's language (the text the service reads back the same way). */
export function compose(c: Controls, lang: Lang): string {
  const k = ALL_KINDS.find((x) => x.id === c.kind);
  const what = k ? k.label[lang] : c.label ?? c.kind;
  if (lang === 'ro') return c.mode === 'walk' ? `câte ${what} sunt la ${c.minutes} minute de mers de ${c.place}` : `câte ${what} sunt la ${distWords(c.metres, lang)} de ${c.place}`;
  return c.mode === 'walk' ? `how many ${what} within ${c.minutes} minutes walk of ${c.place}` : `how many ${what} within ${distWords(c.metres, lang)} of ${c.place}`;
}
const nf = (lang: Lang, digits = 1) => new Intl.NumberFormat(lang === 'ro' ? 'ro-RO' : 'en-GB', { maximumFractionDigits: digits });
/** The distance as the parser reads it back (compose): whole hundreds from 1 km as km, else plain metres. */
const distWords = (m: number, lang: Lang) => (m >= 1000 && m % 100 === 0 ? `${nf(lang).format(m / 1000)} km` : `${m} m`);
/** The distance for the eye (labels, spoken values), never parsed: 1500 m = "1,5 km" (ro) / "1.5 km", 1250 m with the
 *  language's own grouping. */
export const distText = (m: number, lang: Lang) => (m >= 1000 && m % 100 === 0 ? `${nf(lang).format(m / 1000)} km` : `${nf(lang, 0).format(m)} m`);

/** The singular of each kind's label (the plural is Kind.label); Romanian and English. */
const SINGULAR: Record<string, Record<Lang, string>> = {
  health: { ro: 'loc de sănătate', en: 'health place' }, hospital: { ro: 'spital', en: 'hospital' }, clinic: { ro: 'clinică', en: 'clinic' },
  doctors: { ro: 'cabinet medical', en: 'doctor\'s practice' }, schools: { ro: 'școală sau grădiniță', en: 'school or kindergarten' },
  school: { ro: 'școală', en: 'school' }, kindergarten: { ro: 'grădiniță', en: 'kindergarten' }, culture: { ro: 'loc de cultură', en: 'place of culture' },
  museum: { ro: 'muzeu', en: 'museum' }, theatre: { ro: 'teatru', en: 'theatre' }, library: { ro: 'bibliotecă', en: 'library' },
  arts_centre: { ro: 'centru de artă', en: 'arts center' }, cinema: { ro: 'cinematograf', en: 'cinema' },
  pharmacy: { ro: 'farmacie', en: 'pharmacy' }, park: { ro: 'parc', en: 'park' }, stops: { ro: 'stație de transport public', en: 'public transport stop' },
  bus_stops: { ro: 'stație de autobuz', en: 'bus stop' }, tram_stops: { ro: 'stație de tramvai', en: 'tram stop' }, trolleybus_stops: { ro: 'stație de troleibuz', en: 'trolleybus stop' },
};
/** "1 school" / "25 schools" / "1 școală" / "5 școli" / "25 de școli": the plural category from Intl.PluralRules (CLDR:
 *  Romanian one = 1, few = 0 and 2 to 19 (and 101 to 119 ...), other = 20 and over, which takes "de"). `forms` holds
 *  the plural label and, when known, the singular. */
export function countText(n: number, forms: { one?: string; many: string }, lang: Lang): string {
  const cat = new Intl.PluralRules(lang === 'ro' ? 'ro-RO' : 'en-GB').select(n);
  const label = cat === 'one' && forms.one ? forms.one : forms.many;
  return `${nf(lang, 0).format(n)}${lang === 'ro' && cat === 'other' ? ' de' : ''} ${label}`;
}
/** countText for a kind by its id, or by its plural label (what the answer view passes). */
export function countKind(n: number, kind: string, lang: Lang): string {
  const k = ALL_KINDS.find((x) => x.label.ro === kind || x.label.en === kind) ?? ALL_KINDS.find((x) => x.id === kind);
  return k ? countText(n, { one: SINGULAR[k.id]?.[lang], many: k.label[lang] }, lang) : countText(n, { many: kind }, lang);
}

/** The controls from the service's answer (its parsed parts); null when a part is missing. */
export function controlsOf(parsed: { place: { name: string } | null; layer: string | null; mode: string | null; minutes: number | null; meters: number | null; fragments?: { text: string; role: string }[]; at?: string | null } | null | undefined): Controls | null {
  // the person's location or the map's centre are not a name the controls can write back: no controls then
  if (!parsed?.place || !parsed.layer || parsed.at) return null;
  if (parsed.mode === null && parsed.meters === null) return null; // the nearest one: no distance to slide
  const mode: Mode = parsed.mode === 'walk' ? 'walk' : 'circle';
  const minutes = parsed.minutes ?? Math.max(1, Math.round((parsed.meters ?? 750) / 75));
  const c: Controls = { kind: parsed.layer, mode, minutes, metres: Math.round(parsed.meters ?? minutes * 75), place: parsed.place.name };
  if (parsed.layer.startsWith('osm:')) { const w = parsed.fragments?.find((f) => f.role === 'what')?.text; if (!w) return null; c.label = w; }
  return c;
}

/** The slider's spoken value: "10-minute walking isochrone, on the street network, 4.5 km/h,
 *  estimated, 7 schools" / "straight line, 750 m, 9 schools". */
export function valueText(c: Controls, count: number | null, lang: Lang): string {
  const n = count === null ? '' : `, ${countKind(count, c.kind, lang)}`;
  if (lang === 'ro') return c.mode === 'walk' ? `izocrona pe jos de ${c.minutes} minute, pe rețeaua de străzi, 4,5 km/h, estimată${n}` : `linie dreaptă, ${distText(c.metres, lang)}${n}`;
  return c.mode === 'walk' ? `${c.minutes}-minute walking isochrone, on the street network, 4.5 km/h, estimated${n}` : `straight line, ${distText(c.metres, lang)}${n}`;
}

/** The kinds the place's data has (each of a kind's OSM kinds present in its services), the menu's choices. */
export function kindsPresent(present: Set<string>): Kind[] {
  return KINDS.filter((k) => k.kinds.every((x) => present.has(x)));
}

/** Two or three questions that work here, drawn from the data (the kinds present, the gazetteer's squares in its own
 *  order, minutes 5 / 10 / 15), never written by hand; deterministic for the same data. */
export function examples(lang: Lang, kinds: Kind[], gazetteer: Entry[], n = 3): string[] {
  const squares = gazetteer.filter((e) => e[3] === 'square');
  const spots = (squares.length ? squares : gazetteer).filter((e) => !/\d/.test(e[0]));
  const singles = kinds.filter((k) => k.kinds.length === 1);
  if (!spots.length || !singles.length) return [];
  const out: string[] = [];
  const mins = [10, 5, 15];
  for (let i = 0; i < n; i++) {
    const k = singles[(i * 3) % singles.length], p = spots[(i * 7) % spots.length];
    out.push(compose({ kind: k.id, mode: 'walk', minutes: mins[i % mins.length], metres: mins[i % mins.length] * 75, place: p[0] }, lang));
  }
  return [...new Set(out)];
}

/** The gazetteer's names closest to a heard one (folded token overlap, then the shared prefix), at most `max`; the
 *  question asked back offers them, it never picks one by itself. */
export function closest(heard: string, gazetteer: Entry[], max = 3): string[] {
  const h = fold(heard), ht = new Set(h.split(' ').filter((w) => w.length > 2));
  if (!h) return [];
  const score = (name: string) => {
    const f = fold(name), ft = f.split(' ');
    const overlap = ft.filter((w) => ht.has(w) || [...ht].some((x) => x.length > 3 && (w.startsWith(x.slice(0, 4)) || x.startsWith(w.slice(0, 4))))).length;
    let pre = 0; while (pre < Math.min(f.length, h.length) && f[pre] === h[pre]) pre++;
    return overlap * 100 + pre;
  };
  return [...new Set(gazetteer.map((e) => e[0]))].map((name) => ({ name, s: score(name) })).filter((x) => x.s >= 100).sort((a, b) => b.s - a.s || a.name.localeCompare(b.name)).slice(0, max).map((x) => x.name);
}
