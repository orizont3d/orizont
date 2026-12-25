import type { OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';

const PERIODS: { id: string; color: string; ro: string; en: string }[] = [
  { id: 'holocene', color: '#fef2e0', ro: 'Holocen (aluviuni de azi)', en: 'Holocene (today\'s alluvium)' },
  { id: 'quaternary', color: '#f9f97f', ro: 'Cuaternar (terase, depozite fluviatile)', en: 'Quaternary (terraces, river deposits)' },
  { id: 'pliocene', color: '#ffff99', ro: 'Pliocen', en: 'Pliocene' },
  { id: 'miocene', color: '#ffff00', ro: 'Miocen (inclusiv Sarmatian)', en: 'Miocene (Sarmatian included)' },
  { id: 'oligocene', color: '#fec07a', ro: 'Oligocen', en: 'Oligocene' },
  { id: 'eocene', color: '#fdb46c', ro: 'Eocen', en: 'Eocene' },
  { id: 'paleocene', color: '#fda75f', ro: 'Paleocen', en: 'Paleocene' },
  { id: 'cretaceous-upper', color: '#a6d84a', ro: 'Cretacic superior', en: 'Upper Cretaceous' },
  { id: 'cretaceous', color: '#7fc64e', ro: 'Cretacic', en: 'Cretaceous' },
  { id: 'jurassic', color: '#34b2c9', ro: 'Jurasic', en: 'Jurassic' },
  { id: 'triassic', color: '#812b92', ro: 'Triasic', en: 'Triassic' },
  { id: 'precambrian', color: '#f74370', ro: 'Precambrian (sisturi cristaline)', en: 'Precambrian (crystalline schists)' },
  { id: 'igneous', color: '#c1272d', ro: 'Roci magmatice (andezite)', en: 'Igneous rocks (andesites)' },
  { id: 'salt', color: '#9ed7e7', ro: 'Sare la zi', en: 'Salt at the surface' },
];
const NAME = Object.fromEntries(PERIODS.map((p) => [p.id, p]));

const geologie: OdModule = {
  id: 'geologie',
  engine: 'g3-terrain',
  title: { ro: 'Geologia, ce e sub oras', en: 'Geology, what lies under the city' },
  question: { ro: 'Pe ce roci stă orașul și cât de vechi sunt?', en: 'What rocks does the city stand on, and how old are they?' },
  appliesTo: ['oras', 'comuna', 'zona'],
  requires: ['geology'],
  credits: (place) => [place.sources.geology?.credit ?? 'igr-geology'],
  terrain: 1.3,
  limits: {
    ro: 'Harta e la 1:1.000.000 (1978): o schiță, limitele unităților au sute de metri incertitudine. Pentru o parcelă sau o fundație contează harta 1:50.000 și forajele, nu aceasta.',
    en: 'The map is at 1:1,000,000 (1978): a sketch, the units\' limits are uncertain by hundreds of meters. For a plot or a foundation the 1:50,000 map and boreholes count, not this one.',
  },
  layers: () => [
    { id: 'geologie', type: 'fill', source: 'geology', 'source-layer': 'geology', paint: { 'fill-color': ['get', 'color'] as never, 'fill-opacity': 0.62 } },
    { id: 'geologie-limite', type: 'line', source: 'geology', 'source-layer': 'geology', paint: { 'line-color': '#5c4a3a', 'line-width': 0.6, 'line-opacity': 0.6 } },
    {
      id: 'geologie-simbol', type: 'symbol', source: 'geology', 'source-layer': 'geology', minzoom: 11,
      layout: { 'text-field': ['get', 'label'] as never, 'text-font': ['Noto Sans Italic'], 'text-size': 12, 'symbol-placement': 'point' },
      paint: { 'text-color': '#3a2a1e', 'text-halo-color': '#ffffff', 'text-halo-width': 1.2 },
    },
  ],
  legend: () => PERIODS.map((p) => ({ label: { ro: p.ro, en: p.en }, color: p.color, kind: 'fill' as const })),
  rows: (features) => {
    const byUnit = new Map<string, Row>();
    for (const f of features) {
      if (f.layer.id !== 'od:geologie') continue;
      const p = f.properties as Record<string, string>;
      if (!byUnit.has(p.unit)) byUnit.set(p.unit, { id: p.unit, unit: p.unit, label: p.label ?? '', period: p.period, note: p.note ?? '' });
    }
    return [...byUnit.values()];
  },
  listView: (rows, lang) => ({
    caption: { ro: 'Unitatile geologice din zona vizibila', en: 'Geological units in view' },
    columns: [{ key: 'unit', label: { ro: 'Unitatea', en: 'Unit' } }, { key: 'label', label: { ro: 'Simbol', en: 'Symbol' } }, { key: 'age', label: { ro: 'Varsta', en: 'Age' } }],
    rows: rows.map((r) => ({ id: String(r.id), unit: r.unit, label: r.label, age: NAME[String(r.period)]?.[lang] ?? '-' })),
  }),
  stats: (rows): Stat[] => [
    { label: { ro: 'Unitati geologice in zona', en: 'Geological units in view' }, value: rows.length },
    { label: { ro: 'Varste diferite', en: 'Different ages' }, value: new Set(rows.map((r) => r.period)).size },
  ],
  story: (s, p, lang) => (lang === 'ro' ? `${p.name.ro}: ${s[0].value} unitati geologice in zona vizibila, de ${s[1].value} varste.` : `${p.name.en}: ${s[0].value} geological units in view, of ${s[1].value} ages.`),
};

export default geologie;
