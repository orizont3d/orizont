// The search's extension, fixed rules over tiny fixtures (no data folder needed).
import { describe, expect, it } from 'vitest';
import type { Entry } from './ask';
import { osmDateText, answerExt, BUY_GROUPS, extKind, mergeTiers, parseExt, pickTiers, placeAt, productsIn, setBuyWords, type BuyRow, type BuyWords, type StopRow } from './search-extinsa';
import WORDS from './buy-words.json';

setBuyWords(WORDS as unknown as BuyWords);
import { EXT_SEARCH_FLAG, extQuestion, extSearchOn } from './cautare-extinsa-flag';
import { isQuestion } from './search-ask';

const GAZ: Entry[] = [
  ['Piața Unirii', 23.5896, 46.7697, 'square'], ['Piața Mihai Viteazul', 23.5935, 46.7720, 'square'],
  ['Grigorescu', 23.5391, 46.7690, 'place'], ['Pădurea Hoia', 23.54, 46.78, 'park'], ['Mărăști', 23.5956, 46.7846, 'place'],
];
const STOPS: StopRow[] = [
  ['n/1', 'Memorandumului', 23.5880, 46.7695, ['24', '35']], ['n/2', 'Grigorescu Sud', 23.5400, 46.7685, ['24', '9']],
  ['n/3', 'Piața Mărăști', 23.5960, 46.7840, ['35', '101']], ['n/4', 'Fără linii', 23.589, 46.770, []],
];
const BUY: BuyRow[] = [
  ['n/10', 'Brutăria Unirii', 23.5899, 46.7699, 'shop/bakery', null, 'Mo-Fr 07:00-19:00'],
  ['n/11', null, 23.5410, 46.7688, 'shop/bakery', 'Panemar', null],
  ['n/12', 'Pescăria', 23.5901, 46.7700, 'shop/seafood', null, null],
  ['n/13', 'Lidl', 23.5398, 46.7689, 'shop/supermarket', 'Lidl', null],
];
const data = { buy: { osm_extracted: '2026-11-21', rows: BUY }, stops: { osm_extracted: '2026-10-27', rows: STOPS } };

describe('the flag', () => {
  it('is off without ?f=cautare-extinsa and reads it in a list', () => {
    expect(EXT_SEARCH_FLAG.enabled).toBe(false);
    expect(extSearchOn('')).toBe(false);
    expect(extSearchOn('?f=acces')).toBe(false);
    expect(extSearchOn('?f=acces,cautare-extinsa')).toBe(true);
    expect(extSearchOn('?f=cautare-extinsa')).toBe(true);
  });
  it('off, the search reads text exactly as before: a buy question stays a place search', () => {
    EXT_SEARCH_FLAG.enabled = false;
    expect(isQuestion('where can I buy bread near Piata Unirii')).toBe(false);
    expect(isQuestion('buy bread near Piata Unirii')).toBe(false);
    expect(isQuestion('Piata 1 Mai')).toBe(false);
  });
  it('on, the new questions go to the answer; place names stay place searches', () => {
    EXT_SEARCH_FLAG.enabled = true;
    try {
      expect(isQuestion('where can I buy bread near Piata Unirii')).toBe(true);
      expect(isQuestion('unde pot cumpara paine langa Grigorescu')).toBe(true);
      expect(isQuestion('which bus goes from Piata Unirii to Grigorescu')).toBe(true);
      expect(isQuestion('Piata 1 Mai')).toBe(false);
      expect(isQuestion('Strada 21 Decembrie 1989')).toBe(false);
      expect(isQuestion('VIVO!')).toBe(false);
    } finally { EXT_SEARCH_FLAG.enabled = false; }
  });
  it('knows its two families', () => {
    expect(extQuestion('where can I buy bread')).toBe(true);
    expect(extKind('gaseste un magazin cu fructe langa Grigorescu')).toBe('buy');
    expect(extKind('nearest stop of line 24 to Piata Unirii')).toBe('bus');
    expect(extKind('how many schools within 10 minutes of Piata Unirii')).toBe(null);
  });
});

describe('the place', () => {
  it('takes the longest name, a prefix only for two words or more', () => {
    expect(placeAt('piata mihai viteazu', GAZ)?.e[0]).toBe('Piața Mihai Viteazul');
    expect(placeAt('grigorescu, easy by bus', GAZ)?.e[0]).toBe('Grigorescu');
    expect(placeAt('padure congelate', GAZ)).toBe(null); // "fructe de padure" is not Padurea Hoia
  });
});

describe('what is sold where', () => {
  it('a product word goes through the iD terms to one shop kind', () => {
    const q = parseExt('where can I buy almonds near Piata Unirii', GAZ);
    expect(q).toMatchObject({ kind: 'buy', presets: ['shop/nuts'], place: GAZ[0], price: false, bus: false });
  });
  it('bread: bakeries first, then supermarkets and convenience stores', () => {
    const q = parseExt('where can I buy bread near Piata Unirii', GAZ);
    expect(q).toMatchObject({ kind: 'buy', presets: ['shop/bakery', 'shop/supermarket', 'shop/convenience'], tiers: [['shop/bakery'], ['shop/supermarket', 'shop/convenience']], place: GAZ[0], price: false, bus: false });
    const a = answerExt(q!, 'en', data, 'where can I buy bread near Piata Unirii');
    expect(a.rows.map((r) => r.name)).toEqual(['Brutăria Unirii', 'Panemar (no name in OSM)', 'Lidl']);
    expect(a.title).toBe('3 bakeries and supermarkets near Piața Unirii: bakeries first, each by distance.');
    expect(a.notes.join(' ')).toContain('shop=bakery');
    expect(a.notes.join(' ')).toContain('shop=supermarket');
    expect(a.notes.join(' ')).toContain('not what is on its shelves');
    expect(a.sources.join(' ')).toContain('ODbL');
  });
  it('Romanian, with the local product words ("pot" is not a product)', () => {
    expect(productsIn('unde pot cumpara paine').products.map((h) => h.word)).toEqual(['paine']);
    expect(parseExt('unde pot cumpara pâine lângă Grigorescu', GAZ)).toMatchObject({ kind: 'buy', presets: ['shop/bakery', 'shop/supermarket', 'shop/convenience'], tiers: [['shop/bakery'], ['shop/supermarket', 'shop/convenience']], place: GAZ[2] });
  });
  it('a shop kind named wins over the product words', () => {
    expect(parseExt('where can I buy fish near Piata Unirii (Seafood Shop)', GAZ)).toMatchObject({ kind: 'buy', presets: ['shop/seafood'], place: GAZ[0] });
  });
  it('a word with several kinds is asked back, each kind a choice', () => {
    const q = parseExt('where can I buy fish near Piata Unirii', GAZ);
    expect(q).toMatchObject({ kind: 'which-kind', word: 'fish' });
    const a = answerExt(q!, 'en', data, 'where can I buy fish near Piata Unirii');
    expect(a.asks).toBe(true);
    expect(a.choices.map((c) => c.label).sort()).toEqual(['Pet Store', 'Seafood Shop']);
    expect(a.choices[0].question).toMatch(/^where can I buy fish near Piata Unirii \(/);
  });
  it('no place: asked back with the count in the place', () => {
    const a = answerExt(parseExt('where can I buy bread', GAZ)!, 'en', data, '');
    expect(a.asks).toBe(true);
    expect(a.title).toContain('Near where? 3 bakeries, supermarkets and convenience stores mapped');
  });
  it('a product the dictionary does not know falls through (the usual asked-back answer)', () => {
    expect(parseExt('where can I buy pineapple slices near Piata Unirii', GAZ)).toBe(null);
  });
  it('a distance limits the list', () => {
    const a = answerExt(parseExt('where can I buy bread within 200 m of Piata Unirii', GAZ)!, 'en', data, '');
    expect(a.rows).toHaveLength(1);
    expect(a.title).toBe('1 bakery within 200 m of Piața Unirii.');
  });
  it('the price: never ordered by it, always "price unknown" with the reason', () => {
    const q = parseExt('where can I buy the cheapest bread near Piata Unirii', GAZ)!;
    const a = answerExt(q, 'en', data, '');
    expect(a.notes.join(' ')).toContain('Price unknown');
    expect(a.notes.join(' ')).toContain('Monitorul Preturilor');
    expect(a.rows.map((r) => r.name)).toEqual(['Brutăria Unirii', 'Panemar (no name in OSM)', 'Lidl']); // by kind tier, then distance
    expect(answerExt(parseExt('unde cumpar paine ieftina langa Grigorescu', GAZ)!, 'ro', data, '').notes.join(' ')).toContain('Preț necunoscut');
  });
  it('"by bus": each shop\'s nearest stop and the lines shared with the start', () => {
    const a = answerExt(parseExt('where can I buy bread near Grigorescu, easy to reach by bus', GAZ)!, 'en', data, '');
    expect(a.rows[0].name).toBe('Panemar (no name in OSM)');
    expect(a.rows[1].extra).toContain('stop Memorandumului');
    expect(a.rows[1].extra).toContain('direct from the start: 24');
    expect(a.notes.join(' ')).toContain('No direction and no timetable');
  });
});

describe('the word groups', () => {
  it('the table holds exactly the four words decided', () => {
    expect(BUY_GROUPS).toEqual({
      alimente: [['shop/supermarket', 'shop/convenience']],
      groceries: [['shop/supermarket', 'shop/convenience']],
      paine: [['shop/bakery'], ['shop/supermarket', 'shop/convenience']],
      bread: [['shop/bakery'], ['shop/supermarket', 'shop/convenience']],
    });
  });
  it('"alimente" / "groceries": supermarkets and convenience stores together, by distance, never asked back', () => {
    for (const q of ['unde pot cumpara alimente langa Grigorescu', 'where can I buy groceries near Grigorescu']) {
      const p = parseExt(q, GAZ);
      expect(p).toMatchObject({ kind: 'buy', presets: ['shop/supermarket', 'shop/convenience'], place: GAZ[2] });
      expect(p).not.toHaveProperty('tiers');
    }
    const a = answerExt(parseExt('where can I buy groceries near Grigorescu', GAZ)!, 'en', data, '');
    expect(a.rows.map((r) => r.name)).toEqual(['Lidl']);
    expect(a.title).toBe('1 supermarket near Grigorescu, the nearest first.');
    expect(answerExt(parseExt('unde pot cumpara alimente langa Grigorescu', GAZ)!, 'ro', data, '').notes.join(' ')).toContain('shop=convenience');
  });
  it('"paine" near Grigorescu: the bakery first even though the supermarket is nearer', () => {
    const a = answerExt(parseExt('unde pot cumpara paine langa Grigorescu', GAZ)!, 'ro', data, '');
    expect(a.rows.map((r) => r.name)).toEqual(['Panemar (fără nume în OSM)', 'Brutăria Unirii', 'Lidl']);
    expect(a.title).toBe('3 brutării și supermarketuri lângă Grigorescu: întâi brutării, fiecare după distanță.');
  });
  it('a word not in the table keeps the dictionary\'s way (several kinds asked back)', () => {
    expect(parseExt('where can I buy fish near Piata Unirii', GAZ)).toMatchObject({ kind: 'which-kind' });
  });
  it('pickTiers: the first tier leads, a later tier keeps its share, at most n', () => {
    const h = (pid: string, m: number) => ({ pid, m });
    const hits = [...Array.from({ length: 12 }, (_, i) => h('shop/bakery', 100 + i)), h('shop/supermarket', 50), h('shop/convenience', 60)].sort((a, b) => a.m - b.m);
    const t = [['shop/bakery'], ['shop/supermarket', 'shop/convenience']];
    const got = pickTiers(hits, t, 10);
    expect(got).toHaveLength(10);
    expect(got.slice(0, 8).every((x) => x.pid === 'shop/bakery')).toBe(true);
    expect(got.slice(8).map((x) => x.pid)).toEqual(['shop/supermarket', 'shop/convenience']);
    expect(pickTiers(hits, undefined, 3).map((x) => x.m)).toEqual([50, 60, 100]);
  });
  it('mergeTiers keeps a kind at its earliest tier', () => {
    expect(mergeTiers([[['a'], ['b', 'c']], [['c', 'd']]])).toEqual([['a', 'c', 'd'], ['b']]);
  });
});

describe('by bus', () => {
  it('the lines that stop near both ends', () => {
    const q = parseExt('which bus goes from Piata Unirii to Grigorescu', GAZ, { stops: STOPS });
    expect(q).toMatchObject({ kind: 'bus-between', from: GAZ[0], to: GAZ[2] });
    const a = answerExt(q!, 'en', data, '');
    expect(a.rows.map((r) => r.name)).toEqual(['24']);
    expect(a.title).toBe('Lines that stop near both Piața Unirii and Grigorescu: 24.');
  });
  it('Romanian, and a stop name as an end', () => {
    const q = parseExt('ce autobuz merge de la Piata Unirii la Piata Marasti', GAZ, { stops: STOPS });
    expect(q).toMatchObject({ kind: 'bus-between', from: GAZ[0] });
    expect(answerExt(q!, 'ro', data, '').rows.map((r) => r.name)).toEqual(['35']);
  });
  it('no shared line: said, nothing invented', () => {
    const a = answerExt(parseExt('which bus from Grigorescu to Marasti', GAZ, { stops: STOPS })!, 'en', data, '');
    expect(a.rows).toEqual([]);
    expect(a.title).toContain('No single line');
  });
  it('an unknown end is asked back', () => {
    const a = answerExt(parseExt('which bus goes from Piata Unirii to Atlantis', GAZ, { stops: STOPS })!, 'en', data, '');
    expect(a.asks).toBe(true);
    expect(a.title).toContain('"atlantis"');
  });
  it('the nearest stops of a line', () => {
    const q = parseExt('nearest stop of line 35 to Piata Unirii', GAZ, { stops: STOPS });
    expect(q).toMatchObject({ kind: 'line-stop', line: '35', place: GAZ[0] });
    expect(answerExt(q!, 'en', data, '').rows.map((r) => r.name)).toEqual(['Memorandumului', 'Piața Mărăști']);
    expect(answerExt(parseExt('cea mai apropiata statie a liniei 101 de Grigorescu', GAZ, { stops: STOPS })!, 'ro', data, '').rows[0].name).toBe('Piața Mărăști');
  });
  it('a line the routes do not have is said, with the lines that exist', () => {
    const a = answerExt(parseExt('nearest stop of line 99 to Piata Unirii', GAZ, { stops: STOPS })!, 'en', data, '');
    expect(a.asks).toBe(true);
    expect(a.title).toContain('Line 99 is not in');
    expect(a.title).toContain('9, 24, 35, 101');
  });
});

describe('the source line of the extended search', () => {
  it('says the OSM data date when the file states it, "processed" with the run date when it does not, nothing otherwise', () => {
    expect(osmDateText({ osm_extracted: '2026-11-21', osm_data_date: '2026-10-08' }, 'en')).toBe('OpenStreetMap data of 8 Oct 2026');
    expect(osmDateText({ osm_extracted: '2026-11-21', osm_data_date: '2026-10-08' }, 'ro')).toBe('Date OpenStreetMap din 8 oct. 2026');
    expect(osmDateText({ osm_extracted: '2026-11-21' }, 'en')).toBe('processed 21 Nov 2026');
    expect(osmDateText({ osm_extracted: '' }, 'en')).toBe('');
    expect(osmDateText(null, 'ro')).toBe('');
  });
});
