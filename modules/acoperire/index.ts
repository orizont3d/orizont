import type { OdModule, Stat } from '@orizont3d/viewer/core/module.ts';

const CLASSES: [string, string, string][] = [
  ['#006400', 'Copaci', 'Tree cover'], ['#ffbb22', 'Arbusti', 'Shrubland'], ['#ffff4c', 'Pajisti', 'Grassland'],
  ['#f096ff', 'Teren arabil', 'Cropland'], ['#fa0000', 'Construit', 'Built-up'], ['#b4b4b4', 'Teren gol', 'Bare / sparse vegetation'],
  ['#0064c8', 'Apa permanentă', 'Permanent water'], ['#0096a0', 'Zone umede', 'Herbaceous wetland'],
];

const acoperire: OdModule = {
  id: 'acoperire',
  engine: 'g3-terrain',
  title: { ro: 'Ce acoperă pământul', en: 'What covers the ground' },
  question: { ro: 'Cât e pădure, câmp, pajiște și cât e construit, văzut din satelit?', en: 'How much is forest, field, meadow and how much is built, seen from the satellites?' },
  appliesTo: ['oras', 'comuna', 'zona'],
  requires: ['landcover'],
  credits: (place) => [place.sources.landcover?.credit ?? 'esa-worldcover'],
  limits: {
    ro: 'Clasificare automată din satelit la 10 m, anul 2021: o curte mică sau un șir de copaci pe stradă se pierd, iar un acoperiș verde poate ieși "pajiște". Acuratețea globală declarată de ESA e ~77 %.',
    en: 'An automatic classification from the satellites at 10 m, year 2021: a small yard or a row of street trees are lost, and a green roof can come out as "grassland". ESA states ~77 % overall accuracy.',
  },
  layers: () => [{ id: 'acoperire', type: 'raster', source: 'landcover', paint: { 'raster-opacity': 0.75, 'raster-resampling': 'nearest', 'raster-fade-duration': 0 } }],
  legend: () => CLASSES.map(([color, ro, en]) => ({ label: { ro, en }, color, kind: 'fill' as const })),
  rows: () => [],
  listView: () => ({ caption: { ro: 'Un raster fără obiecte: ponderea fiecărei clase e în graficul de sub strat (și ca tabel)', en: 'A raster without objects: each class\'s share is in the chart under the layer (and as a table)' }, columns: [], rows: [] }),
  stats: (): Stat[] => [{ label: { ro: 'Rezoluția la sol', en: 'Ground resolution' }, value: 10, unit: 'm' }, { label: { ro: 'Anul', en: 'Year' }, value: 2021 }],
  story: (_s, p, lang) => (lang === 'ro' ? `${p.name.ro} văzut de sateliți: ce acoperă pământul, la 10 m (ESA WorldCover 2021).` : `${p.name.en} seen by the satellites: what covers the ground, at 10 m (ESA WorldCover 2021).`),
};

export default acoperire;
