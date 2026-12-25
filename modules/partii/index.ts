// The ski runs and lifts around Cluj-Napoca from OpenStreetMap (Băișoara, Buscat, Feleacu), on the relief: runs
// white on a dark casing (never a ski difficulty color, which would read as a trail's mark), lifts a thin dark
// line with dots. OSM only; nothing about snow or opening.
import type { OdModule } from '../../apps/viewer/src/core/module.ts';

const partii: OdModule = {
  id: 'partii',
  engine: 'g5-people',
  title: { ro: 'Pârtiile de schi (OSM)', en: 'Ski runs (OSM)' },
  question: { ro: 'Unde se schiază în jurul Clujului?', en: 'Where do people ski around Cluj-Napoca?' },
  appliesTo: ['oras', 'zona'],
  requires: ['ski'],
  credits: () => ['osm'],
  layers: () => [
    { id: 'partii-casing', type: 'line', source: 'ski', filter: ['==', ['get', 'kind'], 'piste'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#3d4650', 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 2.5, 15, 8] as never } },
    { id: 'partii', type: 'line', source: 'ski', filter: ['==', ['get', 'kind'], 'piste'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 1.2, 15, 5] as never } },
    { id: 'partii-instalatii', type: 'line', source: 'ski', filter: ['==', ['get', 'kind'], 'lift'], paint: { 'line-color': '#13202a', 'line-width': 1.4, 'line-dasharray': [0.5, 2] } },
  ] as never,
  legend: () => [
    { label: { ro: 'pârtie (OSM)', en: 'ski run (OSM)' }, color: '#ffffff', kind: 'line' as const },
    { label: { ro: 'instalație de transport pe cablu', en: 'ski lift' }, color: '#13202a', kind: 'dashed' as const },
  ],
  rows: () => [],
  listView: () => ({ caption: { ro: 'Pârtii', en: 'Ski runs' }, columns: [], rows: [] }),
  stats: () => [],
  story: (_s, p, lang) => (lang === 'ro' ? `${p.name.ro}: pârtiile din jur.` : `${p.name.en}: the ski runs around.`),
};

export default partii;
