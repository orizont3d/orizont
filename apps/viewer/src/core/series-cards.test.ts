// The series templates: the three formats, their safe zones, and the cards' numbers taken from the manifests.
import { describe, expect, it } from 'vitest';
import type { Manifest } from '@orizont3d/data/manifest';
import { frameRect, parseCards, parseFormat, safeInsets, type CardContext } from './series-cards';
import { cardsFor, placeFacts } from './series-cards-build';
import type { Story } from './stories';

const story = (over: Partial<Story> = {}): Story => ({
  id: '01-copacii-cluj', day: 1, challenge: 'Points', place: 'cluj-napoca',
  title: { ro: 'Copacii', en: 'Trees' }, objective: { ro: 'Gaseste copacii', en: 'Find the trees' },
  theme: 'noapte', modules: ['copaci'], steps: [{ cam: [0, 0, 1, 0, 0], duration: 1, text: { ro: '', en: '' } }], ...over,
});
const manifest = (count: number, extra: Partial<Manifest[string]> = {}): Manifest => ({
  trees: { source: 'OpenStreetMap', license: 'ODbL-1.0', extracted: '2026-10-09', count, stats: { per_km2: 12.5 }, ...extra },
});
const ctx = (over: Partial<CardContext> = {}): CardContext => ({
  lang: 'en',
  layerOf: (id) => (id === 'copaci' ? 'trees' : undefined),
  moduleTitle: () => ({ ro: 'Copacii', en: 'Trees' }),
  placeName: (id) => ({ 'cluj-napoca': 'Cluj-Napoca', manhattan: 'Manhattan' }[id] ?? id),
  manifests: { 'cluj-napoca': manifest(31250), manhattan: manifest(683788) },
  stories: [],
  ...over,
});

describe('parseFormat / parseCards', () => {
  it('reads the three formats and nothing else', () => {
    expect(parseFormat('16x9')).toBe('16x9');
    expect(parseFormat('4x5')).toBe('4x5');
    expect(parseFormat('1x1')).toBe('1x1');
    expect(parseFormat('9x16')).toBe('9x16');
    expect(parseFormat('16x10')).toBeNull();
    expect(parseFormat(null)).toBeNull();
  });
  it('reads a list of cards, keeps the known ones in order, without repeats; "all" is every card', () => {
    expect(parseCards('number,title,number,nope')).toEqual(['number', 'title']);
    expect(parseCards('all')).toEqual(['title', 'number', 'compare', 'fact', 'panel', 'cartouche', 'clock', 'hook', 'credit', 'stamp', 'conclusion', 'legend']);
    expect(parseCards('')).toEqual([]);
    expect(parseCards(null)).toEqual([]);
  });
});

describe('frameRect', () => {
  it('is the largest centred rectangle of the format inside the view', () => {
    expect(frameRect(1600, 900, '16x9')).toEqual({ x: 0, y: 0, w: 1600, h: 900 });
    expect(frameRect(1600, 900, '1x1')).toEqual({ x: 350, y: 0, w: 900, h: 900 });
    expect(frameRect(1600, 900, '4x5')).toEqual({ x: 440, y: 0, w: 720, h: 900 });
    expect(frameRect(800, 1600, '16x9')).toEqual({ x: 0, y: 575, w: 800, h: 450 });
  });
});

describe('safeInsets', () => {
  it('keeps every format\'s cards off the edges, the 4:5 more at the bottom (the feed\'s buttons)', () => {
    for (const f of ['16x9', '4x5', '1x1', '9x16'] as const) {
      const s = safeInsets(f);
      for (const v of [s.top, s.right, s.bottom, s.left]) { expect(v).toBeGreaterThan(0); expect(v).toBeLessThanOrEqual(0.25); }
    }
    expect(safeInsets('4x5').bottom).toBeGreaterThan(safeInsets('4x5').top);
  });
  it('the platforms\' zones kept free: 9:16 the bottom 25% and the right 14%, 4:5 the bottom 14%, the clean 16:9 its bottom 20%', () => {
    expect(safeInsets('9x16')).toMatchObject({ bottom: 0.25, right: 0.14 });
    expect(safeInsets('4x5').bottom).toBe(0.14);
    expect(safeInsets('16x9', true).bottom).toBe(0.2);
    expect(safeInsets('16x9').bottom).toBe(0.07);
    expect(safeInsets('9x16', true)).toEqual(safeInsets('9x16'));
  });
});

describe('cardsFor', () => {
  it('builds the title card from the story and the place', () => {
    const c = cardsFor(story(), ctx());
    expect(c.title).toEqual({ day: 1, challenge: 'Points', title: 'Trees', place: 'Cluj-Napoca' });
  });
  it('the real sky\'s source joins the credits only when it is on and the place has a snapshot', () => {
    const clouds = { source: 'Open-Meteo', license: 'CC BY 4.0, free API for non-commercial use', extracted: '2026-10-20T10:36:00Z', count: 2592, stats: {} };
    const base = ctx();
    const withSnap = { ...base, manifests: { ...base.manifests, 'cluj-napoca': { ...base.manifests['cluj-napoca']!, clouds } } };
    expect(cardsFor(story(), { ...withSnap, realClouds: true }).sources.map((s) => s.layer)).toEqual(['Trees', 'Sky and weather']);
    expect(cardsFor(story(), { ...withSnap, realClouds: true }).sources[1]).toMatchObject({ source: 'Open-Meteo', extracted: '2026-10-20' });
    expect(cardsFor(story(), withSnap).sources.map((s) => s.layer)).toEqual(['Trees']);
    expect(cardsFor(story(), { ...base, realClouds: true }).sources.map((s) => s.layer)).toEqual(['Trees']);
  });
  it('the date line of an OSM layer is its data date, not the run date', () => {
    const own = ctx({ manifests: { 'cluj-napoca': manifest(31250, { osm_data_date: '2026-10-08' }), manhattan: manifest(1) } });
    expect(cardsFor(story(), own).sources[0].extracted).toBe('OpenStreetMap data of 2026-10-08');
    expect(cardsFor(story(), own).source).toBe('OpenStreetMap (ODbL-1.0), OpenStreetMap data of 2026-10-08');
    expect(cardsFor(story(), ctx()).source).toBe('OpenStreetMap (ODbL-1.0), processed 2026-10-09');
  });
  it('lists every layer\'s source once, builds the cartouche fields and the hook (M7)', () => {
    const c = cardsFor(story(), ctx({ drawnBy: 'MapTheClouds' }));
    expect(c.sources).toEqual([{ layer: 'Trees', source: 'OpenStreetMap', license: 'ODbL-1.0', extracted: 'processed 2026-10-09' }]);   // An OSM layer without osm_data_date says "processed"
    expect(c.cartouche).toEqual({ title: 'Trees', place: 'Cluj-Napoca', projection: 'Web Mercator (EPSG:3857)', drawnBy: 'MapTheClouds', facts: {}, notes: [] });
    expect(cardsFor(story(), ctx()).cartouche.drawnBy).toBe('');
    expect(c.hook).toBe(story().objective.en);
    expect(cardsFor(story({ card: { hook: { ro: 'Carlig', en: 'Hook' } } }), ctx()).hook).toBe('Hook');
  });
  it('the big number is the main layer\'s city-wide count, labelled by its module, by default', () => {
    expect(cardsFor(story(), ctx()).number).toEqual({ value: '31,250', label: 'Trees' });
    expect(cardsFor(story(), ctx({ lang: 'ro' })).number).toEqual({ value: '31\u202f250', label: 'Copacii' });
  });
  it('a story can name its own number and label', () => {
    const s = story({ card: { number: { value: '{trees.per_km2}', label: { ro: 'copaci pe km2', en: 'trees per km2' } } } });
    expect(cardsFor(s, ctx()).number).toEqual({ value: '12.5', label: 'trees per km2' });
  });
  it('null over wrong: no manifest, a missing stat or a zero count gives no number card', () => {
    expect(cardsFor(story(), ctx({ manifests: {} })).number).toBeNull();
    expect(cardsFor(story({ card: { number: { value: '{trees.nope}', label: { ro: '', en: 'x' } } } }), ctx()).number).toBeNull();
    expect(cardsFor(story(), ctx({ manifests: { 'cluj-napoca': manifest(0) } })).number).toBeNull();
  });
  it('the comparison is the same day in the other city, with the same number', () => {
    const other = story({ id: '01-copacii-manhattan', place: 'manhattan' });
    const c = cardsFor(story(), ctx({ stories: [story(), other] }));
    expect(c.compare).toEqual({ label: 'Trees', a: { place: 'Cluj-Napoca', value: '31,250' }, b: { place: 'Manhattan', value: '683,788' } });
  });
  it('when the two cities count from different sources, each number carries its source', () => {
    const other = story({ id: '01-copacii-manhattan', place: 'manhattan' });
    const nyc = { trees: { source: 'NYC Street Tree Census', license: 'NYC Open Data', extracted: '2026-10-09', count: 683788, stats: {} } };
    const c = cardsFor(story(), ctx({ stories: [story(), other], manifests: { 'cluj-napoca': manifest(31250), manhattan: nyc } }));
    expect(c.compare).toEqual({ label: 'Trees', a: { place: 'Cluj-Napoca', value: '31,250', source: 'OpenStreetMap' }, b: { place: 'Manhattan', value: '683,788', source: 'NYC Street Tree Census' } });
  });
  it('no comparison without a twin day, or when the twin has no number', () => {
    expect(cardsFor(story(), ctx({ stories: [story()] })).compare).toBeNull();
    const other = story({ id: '01-copacii-manhattan', place: 'manhattan' });
    expect(cardsFor(story(), ctx({ stories: [story(), other], manifests: { 'cluj-napoca': manifest(5) } })).compare).toBeNull();
  });
  it('the fact card: the objective, the first real series of the layer, and the source line', () => {
    const series = { id: 'h', kind: 'hours' as const, label: { ro: 'Pe ore', en: 'By hour' }, x: [0, 1], values: [1, 2] };
    const c = cardsFor(story(), ctx({ manifests: { 'cluj-napoca': manifest(3, { series: [series] }) } }));
    expect(c.fact).toEqual({ text: 'Find the trees', series });
    expect(c.source).toBe('OpenStreetMap (ODbL-1.0), processed 2026-10-09');
  });
  it('a story can pick the series and the text of its fact card; an unknown series is left out', () => {
    const a = { id: 'a', kind: 'years' as const, label: { ro: '', en: 'A' }, x: [2000], values: [1] };
    const b = { id: 'b', kind: 'years' as const, label: { ro: '', en: 'B' }, x: [2000], values: [2] };
    const m = { 'cluj-napoca': manifest(3, { series: [a, b] }) };
    const s = story({ card: { fact: { text: { ro: '', en: 'Planted since 2000' }, series: 'trees.b' } } });
    expect(cardsFor(s, ctx({ manifests: m })).fact).toEqual({ text: 'Planted since 2000', series: b });
    expect(cardsFor(story({ card: { fact: { series: 'trees.zzz' } } }), ctx({ manifests: m })).fact).toEqual({ text: 'Find the trees', series: null });
  });
  it('no source line without a manifest entry', () => {
    expect(cardsFor(story(), ctx({ manifests: {} })).source).toBeNull();
  });
});

describe('the place\'s card in the cartouche', () => {
  const e = (source: string, stats: Record<string, unknown>) => ({ source, license: '', extracted: '2026-10-27T00:00:00Z', count: 1, stats });
  it('says the area, the population and the centre\'s height, each with its source', () => {
    const m = { facts: e('x', { area_km2: 174.9, centre_m: 348 }), boundary: e('OpenStreetMap relation 3277038', {}), census: e('INS, RPL 2021 rezultate definitive', { population: 286598, year: 2021 }) } as unknown as Manifest;
    expect(placeFacts(m, 'en')).toEqual({ area: '174.9 km2 (OpenStreetMap)', population: '286,598 (INS 2021)', elevation: '~348 m at the centre (terrain model, ~30 m)' });
  });
  it('leaves out what the manifest lacks', () => {
    expect(placeFacts({ facts: e('x', { area_km2: 59.1, centre_m: null }) } as unknown as Manifest, 'en')).toEqual({ area: '59.1 km2' });
    expect(placeFacts(null, 'ro')).toEqual({});
  });
});

describe('the layer legend in the frame', () => {
  it('takes the first layer with a legend, up to seven items, in the language', () => {
    const items = Array.from({ length: 9 }, (_, i) => ({ label: { ro: `${i * 50}+ m`, en: `${i * 50}+ m` }, color: '#000000' }));
    const c = cardsFor(story(), ctx({ legendOf: (id) => (id === 'copaci' ? items : undefined) }));
    expect(c.legend?.items).toHaveLength(7);
    expect(c.legend?.items[1]).toEqual({ label: '50+ m', color: '#000000', kind: undefined });
    expect(cardsFor(story(), ctx()).legend).toBeNull();
  });
});

describe('the cartouche notes on people', () => {
  it('carries each layer\'s short line once', () => {
    const c = cardsFor(story(), ctx({ noteOf: (id) => (id === 'copaci' ? { ro: 'nota', en: 'a note' } : undefined) }));
    expect(c.cartouche.notes).toEqual(['a note']);
  });
});


describe('the same count on two dates', () => {
  const stock = { id: 'mapped_by_year', kind: 'years' as const, form: 'stock' as const, label: { ro: 'Copaci', en: 'Trees' }, x: [2025, 2026], values: [5000, 5541] };
  const twin = { ...story(), id: '01-copacii-manhattan', place: 'manhattan' };
  const withChart = story({ steps: [{ cam: [0, 0, 1, 0, 0], duration: 1, text: { ro: '', en: '' }, chart: 'trees.mapped_by_year' }] });
  const c = (s: Story, lang: 'ro' | 'en' = 'en') => cardsFor(s, ctx({ lang, stories: [s, twin], manifests: { 'cluj-napoca': manifest(5881, { series: [stock] }), manhattan: manifest(683788, { extracted: '2026-10-20' }) } }));
  it('where the clip charts the count through the years, the number and the comparison say the day theirs was read', () => {
    expect(c(withChart).number).toEqual({ value: '5,881', label: 'Trees · processed 9 Oct 2026' });
    expect(c(withChart).compare?.a.source).toBe('processed 9 Oct 2026');
    expect(c(withChart).compare?.b.source).toBe('processed 20 Oct 2026');
    expect(c(withChart, 'ro').number?.label).toBe('Copacii · procesat 9 oct. 2026');
  });
  it('without such a chart, the cards as before', () => {
    expect(c(story()).number).toEqual({ value: '5,881', label: 'Trees' });
    expect(c(story()).compare?.a.source).toBeUndefined();
  });
});
