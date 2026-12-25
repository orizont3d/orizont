// Off, the search is exactly as before: isQuestion does not read the new words and nothing new is loaded. The link is
// read once as the app loads (app/link-flags.ts sets `enabled`), before the app rewrites it. The rules live in
// core/search-extinsa.ts, loaded lazily. core/ask.ts's fold, copied: this file is read as the app loads, and must not
// pull the ask code into the first chunk.
const fold = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 .,]/g, ' ').replace(/\s+/g, ' ').trim();

export const EXT_SEARCH_FLAG_ID = 'cautare-extinsa';
export const EXT_SEARCH_FLAG = { enabled: false };
/** The place files only this flag reads (manifest entry -> file). Each entry is in places/<place>/withheld.json, so
 *  pipeline/publish.py never sends it (gate: pipeline/tests/test_flag_data_withheld.py, which reads every `FLAG_DATA`
 *  of core/*-flag.ts). A build that reads the published manifest does not list them, so even with the flag it never
 *  asks for them. */
export const FLAG_DATA = { place: 'cluj-napoca', entries: { 'buy-places': 'buy-places.json', 'transit-lines': 'transit-lines.json' } } as const;

/** True when the query string carries `f=cautare-extinsa` (alone, repeated or in a comma list). */
export function extSearchOn(search: string): boolean {
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim()).includes(EXT_SEARCH_FLAG_ID);
}

const BUY = /\b(buy|purchase|sells?|selling|cumpar|cumpara|cumparati|cumparam|cumpere|se vinde|se vand|vinde|vand)\b/;
const SHOP_WITH = /\b(magazin|magazine|magazinul|shop|shops|store|stores)\b.*\b(with|selling|that|cu|care|unde|where)\b/;
const BUS = /\b(bus|buses|line|tram|trolleybus|public transport|autobuz|autobuzul|autobuze|autobuzele|linia|liniei|linie|liniile|tramvai|tramvaiul|troleibuz|troleibuzul|transport in comun)\b/;
const BUS_SHAPE = /\b(from|to|stop|stops|stopping|nearest|closest|de la|din|statie|statia|statii|statiile|opreste|apropiat|apropiata)\b/;

/** Whether the text is a question of the extension (a buy word; a shop word with what it holds; a transit word with a from / to / stop word). */
export function extQuestion(text: string): boolean {
  const t = fold(text.replace(/[-‐]/g, ' '));
  return BUY.test(t) || SHOP_WITH.test(t) || (BUS.test(t) && BUS_SHAPE.test(t));
}
