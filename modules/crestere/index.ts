import type { OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';

const EPOCHS = [1975, 1980, 1985, 1990, 1995, 2000, 2005, 2010, 2015, 2020];
// Sequential by age, so "old -> new" reads without a long legend: before 2000 cold and dim, after 2000 the accent's
// terracotta, brighter as it is newer. Two muted variants and the vivid one of the pass before; `fx.hectareRise.ramp`
// picks one ('a' by default). Neighbouring epochs stay apart for the three colour vision deficiencies
// (tests/palette-vision.test.ts).
export const RAMPS = {
  a: { light: ['#c8c9cf', '#b3b6c2', '#9da1b4', '#8a8cab', '#83759b', '#94627f', '#b2483a', '#c4573f', '#d26b4a', '#dd855c'],
       dark: ['#2b3342', '#333e55', '#3e4a68', '#4e5479', '#686589', '#8a6f8c', '#ad4436', '#c4523b', '#d36345', '#e07a52'] },
  b: { light: ['#c9c8c6', '#b5b5b8', '#a0a2ab', '#8c8ea3', '#837996', '#916577', '#a24c3c', '#b65d43', '#c7734f', '#d48c62'],
       dark: ['#2a3038', '#333b48', '#3d485b', '#4a536f', '#666882', '#a07c88', '#93473a', '#ab5940', '#bf6e4a', '#d08758'] },
  vivid: { light: ['#c3c8d4', '#a9b0c6', '#9097b8', '#7c7aa6', '#8a5f98', '#9e3f70', '#c23a2a', '#da5230', '#ee6e38', '#fa8f4c'],
           dark: ['#26324a', '#2f3e63', '#3c4c80', '#5a5a9a', '#8a6eaa', '#b5568a', '#d23a2c', '#ec4f32', '#fd6e3e', '#ff9256'] },
};
// Three classes, before 1975 / 1975-2000 / after 2000, the rings' colours.
const CLASS_COLOURS = { dark: ['#3e4a68', '#8a6f8c', '#c4523b'], light: ['#9da1b4', '#94627f', '#b2483a'] };
const byClass = (c: string[]) => [c[0], c[1], c[1], c[1], c[1], c[1], c[2], c[2], c[2], c[2]];
(RAMPS as Record<string, { light: string[]; dark: string[] }>).classes = { light: byClass(CLASS_COLOURS.light), dark: byClass(CLASS_COLOURS.dark) };
export type RampName = keyof typeof RAMPS | 'classes';
/** The ramp a look asks for (`fx.hectareRise.ramp`), 'a' by default. */
export const rampOf = (name: unknown) => (RAMPS as Record<string, { light: string[]; dark: string[] }>)[typeof name === 'string' && name in RAMPS ? name : 'a'];
export const RAMP = RAMPS.a;
const themeRamp = (t: { mode: 'light' | 'dark'; fx?: unknown }) => rampOf((t.fx as { hectareRise?: { ramp?: string } } | undefined)?.hectareRise?.ramp)[t.mode];
const label = (epoch: number, lang: 'ro' | 'en') =>
  epoch === 1975 ? (lang === 'ro' ? 'inainte de 1975' : 'before 1975') : `${epoch - 5}-${epoch}`;

const crestere: OdModule = {
  id: 'crestere',
  engine: 'g5-people',
  title: { ro: 'Cresterea orasului', en: 'How the city grew' },
  question: { ro: 'Când s-a construit fiecare bucată de oraș?', en: 'When was each patch of the city built?' },
  appliesTo: ['oras', 'comuna', 'zona'],
  requires: ['growth'],
  // The growth's own credit (the global file's on the map's copy of a place without one), ghsl as before
  credits: (place) => [place.sources.growth?.credit ?? 'ghsl'],
  // A counter over these epochs names their ranges, never a year.
  epochs: { field: 'epoch', values: EPOCHS, label: { ro: 'Construit pana in', en: 'Built by' }, note: { ro: 'epoca primei construiri, celulă de 1 ha, nu anul clădirii', en: "epoch of first built-up, 1 ha cell, not the building's year" } },
  // N14: how much more was built in each neighbourhood between the two census years (GHSL 2010 -> 2020 stands
  // for 2011 -> 2021); built-up area, not people: the census figures per neighbourhood are not open data. Each
  // neighbourhood's built-up hectares in 1975 and in 2020, one line each (GHSL).
  slope: { from: 'built_1975_ha', to: 'built_2020_ha', moments: ['1975', '2020'], label: { ro: 'Hectare construite pe cartiere, 1975 și 2020', en: 'Built-up hectares by neighborhood, 1975 and 2020' }, unit: 'ha' },
  subunit: { metric: 'growth_2010_2020_pct', label: { ro: 'Construit in plus 2010-2020', en: 'Built-up growth 2010-2020' }, unit: '%', signed: true },
  // The planet tier of a point with no place of its own is a RASTER PMTiles (one colour per epoch, 100 m cells shown
  // at the tile pixel, ~150 m at the equator); a place's own cut stays vector. The map draws the layer that fits the
  // source (map/style-layers.ts).
  layers: (t) => [{
    id: 'crestere', type: 'fill', source: 'growth', 'source-layer': 'growth',
    // Under the streets (map/style-layers.ts layerBefore), so a step that brings the cells in never dims them.
    metadata: { 'od:under-roads': true },
    paint: {
      'fill-color': ['step', ['get', 'epoch'], themeRamp(t)[0], ...EPOCHS.slice(1).flatMap((e, i) => [e, themeRamp(t)[i + 1]])] as never,
      'fill-opacity': ['interpolate', ['linear'], ['zoom'], 10, 0.85, 15, 0.55] as never,
      'fill-outline-color': 'rgba(0,0,0,0)',
    },
  }, {
    // What is new since the step before, hatched in the theme's ink over its colour (applyEpoch filters it).
    id: 'crestere-nou', type: 'fill', source: 'growth', 'source-layer': 'growth', filter: ['==', ['get', 'epoch'], -1] as never,
    metadata: { 'od:under-roads': true },
    paint: { 'fill-pattern': `hatch:${(t.ui?.['text-primary'] ?? t.palette.ink).replace('#', '').slice(0, 6)}` as never, 'fill-opacity': 0.75 },
  }, {
    id: 'crestere-raster', type: 'raster', source: 'growth', metadata: { 'od:under-roads': true },
    paint: { 'raster-opacity': 0.85, 'raster-resampling': 'nearest', 'raster-fade-duration': 0 },
  }],
  legend: (t) => [...EPOCHS.map((e, i) => ({ label: { ro: label(e, 'ro'), en: label(e, 'en') }, color: themeRamp(t)[i] })),
    { label: { ro: 'hasurat: nou fata de pasul de dinainte', en: 'hatched: new since the step before' }, color: t.ui?.['text-primary'] ?? t.palette.ink }],
  rows: (features) => {
    const byId = new Map<string, Row>();
    for (const f of features) {
      const p = f.properties as Record<string, number | string>;
      if (!byId.has(String(p.id))) byId.set(String(p.id), { id: String(p.id), epoch: Number(p.epoch), ha: Number(p.ha) });
    }
    return [...byId.values()];
  },
  listView: (rows, lang) => {
    const count = new Map<number, number>();
    for (const r of rows) count.set(Number(r.epoch), (count.get(Number(r.epoch)) ?? 0) + Number(r.ha));
    const total = [...count.values()].reduce((a, b) => a + b, 0) || 1;
    return {
      caption: { ro: 'Suprafata construita din zona vizibila, pe epoci', en: 'Built-up area in view, by epoch' },
      columns: [
        { key: 'label', label: { ro: 'Epoca', en: 'Epoch' } },
        { key: 'ha', label: { ro: 'Hectare', en: 'Hectares' }, format: 'number' },
        { key: 'pct', label: { ro: '%', en: '%' }, format: 'number' },
      ],
      rows: EPOCHS.filter((e) => count.has(e)).map((e) => ({ id: String(e), label: label(e, lang), ha: Math.round(count.get(e)!), pct: Math.round((100 * count.get(e)!) / total) })),
    };
  },
  stats: (rows): Stat[] => {
    const ha = (f: (r: Row) => boolean) => rows.filter(f).reduce((a, r) => a + Number(r.ha), 0);
    const n = ha(() => true) || 1;
    const before = ha((r) => Number(r.epoch) === 1975);
    const after2000 = ha((r) => Number(r.epoch) > 2000);
    return [
      { label: { ro: 'Suprafata construita in zona vizibila', en: 'Built-up area in view' }, value: Math.round(n), unit: 'ha' },
      { label: { ro: 'Construit înainte de 1975', en: 'Built before 1975' }, value: Math.round((100 * before) / n), unit: '%' },
      { label: { ro: 'Construit dupa 2000', en: 'Built after 2000' }, value: Math.round((100 * after2000) / n), unit: '%' },
    ];
  },
  distribution: (rows, t, lang) => EPOCHS.map((e, i) => ({ label: label(e, lang), value: rows.filter((r) => Number(r.epoch) === e).reduce((a, r) => a + Number(r.ha), 0), color: themeRamp(t)[i] })).filter((d) => d.value > 0),
  gradient: (t) => ({ colors: themeRamp(t), ticks: ['<1975', '1990', '2005', '2020'] }),
  story: (s, p, lang) => lang === 'ro'
    ? `${p.name.ro}: ${s[0].value} ha construite în zona vizibilă; ${s[1].value}% înainte de 1975, ${s[2].value}% după 2000.`
    : `${p.name.en}: ${s[0].value} ha built in view; ${s[1].value}% before 1975, ${s[2].value}% after 2000.`,
};

export default crestere;
