// Every building rising in its recorded
// year, 1250 to 2025, in the demo's five eras; the undated stay grey at full height, never given a year. Drawn by the
// reveal layer in its 'timewalk' style (three/reveal-layer.ts, fx.reveal.style); this module only gives the clock and
// the legend, no flat polygons of its own.
import type { OdModule } from '../../apps/viewer/src/core/module.ts';
import { buildingRows, buildingStats, buildingsCredit, withLabels } from '../_shared/buildings.ts';

// tw-0-done src/main.js ERA, the same stops and colours
const ERAS = [
  { from: 0, color: '#8e3b2c', ro: 'înainte de 1500', en: 'before 1500' },
  { from: 1500, color: '#b5643c', ro: '1500-1699', en: '1500 to 1699' },
  { from: 1700, color: '#c99a4d', ro: '1700-1849', en: '1700 to 1849' },
  { from: 1850, color: '#d9c29b', ro: '1850-1944', en: '1850 to 1944' },
  { from: 1945, color: '#e8e1d3', ro: '1945 și după', en: '1945 and later' },
];

const cladiriTimewalk: OdModule = {
  id: 'cladiri-timewalk',
  engine: 'g5-people',
  group: 'cladiri',
  title: { ro: 'Clădirile în anul lor (TimeWalk)', en: 'Buildings in their year (TimeWalk)' },
  question: { ro: 'Câte clădiri au anul pe hartă?', en: 'How many buildings have their year on the map?' },
  appliesTo: ['oras', 'comuna', 'zona'],
  requires: ['buildings'],
  epochs: { field: 'year', values: [1400, 1500, 1700, 1850, 1900, 1945, 2025], label: { ro: 'Anul', en: 'Year' }, eras: ERAS.map((e) => e.from) },
  credits: buildingsCredit,
  // an invisible fill, so the buildings' tiles load when this module stands alone (the reveal layer reads them)
  layers: () => [{ id: 'cladiri-timewalk', type: 'fill', source: 'buildings', 'source-layer': 'buildings', minzoom: 12, paint: { 'fill-opacity': 0 } }],
  legend: () => [
    ...ERAS.map((e) => ({ label: { ro: e.ro, en: e.en }, color: e.color })),
    { label: { ro: 'construită în ultimii 15 ani', en: 'built in the last 15 years' }, color: '#f2b630' },
    { label: { ro: 'an necunoscut (nu e ghicit)', en: 'year unknown (never guessed)' }, color: '#8d949a' },
  ],
  rows: buildingRows,
  // The accessible list (the inspector needs one): the buildings in view that have a year, oldest first.
  listView: (rows, lang) => ({
    caption: { ro: 'Clădirile cu an din zona vizibilă, cele mai vechi întâi', en: 'The buildings with a year in view, oldest first' },
    columns: [
      { key: 'label', label: { ro: 'Clădire', en: 'Building' } },
      { key: 'year', label: { ro: 'An', en: 'Year' }, format: 'year' },
      { key: 'h', label: { ro: 'Înălțime', en: 'Height' }, format: 'm' },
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

export default cladiriTimewalk;
