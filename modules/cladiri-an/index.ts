import type { OdModule } from '../../apps/viewer/src/core/module.ts';
import { NO_DATA, buildingRows, buildingStats, buildingsCredit, withLabels } from '../_shared/buildings.ts';

const ERAS = [
  { from: 0, ro: 'inainte de 1900', en: 'before 1900' },
  { from: 1900, ro: '1900-1944', en: '1900-1944' },
  { from: 1945, ro: '1945-1989', en: '1945-1989' },
  { from: 1990, ro: 'dupa 1990', en: 'after 1990' },
];

const cladiriAn: OdModule = {
  id: 'cladiri-an',
  engine: 'g5-people',
  group: 'cladiri',
  title: { ro: 'Cladirile dupa an', en: 'Buildings by year' },
  question: { ro: 'Când a fost construit orașul?', en: 'When was the city built?' },
  appliesTo: ['oras', 'comuna', 'zona'],
  requires: ['buildings'],
  epochs: { field: 'year', values: [1850, 1900, 1930, 1950, 1970, 1990, 2010, 2026], label: { ro: 'Construite pana in', en: 'Built by' }, eras: ERAS.map((e) => e.from) },
  subunit: { metric: 'year_median', label: { ro: 'anul median', en: 'median year' } },
  credits: buildingsCredit,
  layers: (t) => [{
    id: 'cladiri-an',
    type: 'fill',
    source: 'buildings',
    'source-layer': 'buildings',
    minzoom: 12,
    paint: {
      'fill-color': ['case', ['==', ['get', 'year'], null], NO_DATA[t.mode],
        ['step', ['get', 'year'], t.palette.ramp[0], ...ERAS.slice(1).flatMap((e, i) => [e.from, t.palette.ramp[i + 1]])]],
      'fill-opacity': ['case', ['==', ['get', 'year'], null], 0.6, 0.95],
      'fill-outline-color': t.mode === 'dark' ? '#0b0e18' : t.palette.bg,
    },
  }],
  legend: (t) => [
    ...ERAS.map((e, i) => ({ label: { ro: e.ro, en: e.en }, color: t.palette.ramp[i] })),
    { label: { ro: 'an necunoscut', en: 'unknown year' }, color: NO_DATA[t.mode] },
    // In the growth by year, a building without a year takes its 100 m cell's GHSL epoch, striped.
    { label: { ro: 'în creșterea pe ani, cu dungi: epoca zonei construite după GHSL (celula de 100 m), nu anul clădirii', en: 'in the growth by year, striped: the built-up area\'s epoch by GHSL (100 m cell), not the building\'s year' }, color: NO_DATA[t.mode] },
  ],
  rows: buildingRows,
  listView: (rows, lang) => ({
    caption: { ro: 'Cele mai vechi 50 de clădiri din zona vizibilă', en: 'The 50 oldest buildings in view' },
    columns: [
      { key: 'label', label: { ro: 'Cladire', en: 'Building' } },
      { key: 'year', label: { ro: 'An', en: 'Year' }, format: 'year' },
      { key: 'h', label: { ro: 'Inaltime', en: 'Height' }, format: 'm' },
    ],
    rows: withLabels(rows.filter((r) => r.year !== null).sort((a, b) => Number(a.year) - Number(b.year)).slice(0, 50), lang),
  }),
  stats: buildingStats,
  story: (s, p, lang) => {
    const n = s[0].value, known = s[4].value, oldest = s[5].value;
    return lang === 'ro'
      ? `${p.name.ro}: ${n} clădiri în zona vizibilă; ${known}% au anul construcției în date${oldest ? `, cea mai veche din ${oldest}` : ''}.`
      : `${p.name.en}: ${n} buildings in view; ${known}% have a construction year in the data${oldest ? `, the oldest from ${oldest}` : ''}.`;
  },
};

export default cladiriAn;
