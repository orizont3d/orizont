// The cut across the gorge at its deepest for its width (data/section-chei, LAKI II 0.5 m LiDAR via Mapterhorn), drawn
// as a section line: thick, dark, dash-dot, its ends with short bars and arrows the way it is seen, lettered A and A'
// (the chart's axis carries the same letters, ui/clip-profile.ts).
import type { OdModule } from '../../apps/viewer/src/core/module.ts';

const INK = '#13202a';
const sectiune: OdModule = {
  id: 'sectiune-chei',
  engine: 'g3-terrain',
  title: { ro: 'Linia profilului A-A′', en: 'The profile line A-A′' },
  question: { ro: 'Pe unde e tăiat profilul cheilor?', en: 'Where is the gorge\'s profile cut?' },
  appliesTo: ['oras', 'zona'],
  requires: ['section-chei-line'],
  credits: () => ['laki'],
  layers: () => [
    { id: 'sectiune-chei-halo', type: 'line', source: 'section-chei-line', filter: ['==', ['get', 'kind'], 'line'], paint: { 'line-color': '#ffffff', 'line-width': 9, 'line-opacity': 0.85 } },
    { id: 'sectiune-chei', type: 'line', source: 'section-chei-line', filter: ['==', ['get', 'kind'], 'line'], paint: { 'line-color': INK, 'line-width': 5, 'line-dasharray': [5, 1.4, 1, 1.4] } },
    { id: 'sectiune-chei-capete', type: 'line', source: 'section-chei-line', filter: ['in', ['get', 'kind'], ['literal', ['tick', 'arrow']]], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': INK, 'line-width': 4 } },
    { id: 'sectiune-chei-litere', type: 'symbol', source: 'section-chei-line', filter: ['==', ['get', 'kind'], 'end'],
      layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-size': 26, 'text-allow-overlap': true },
      paint: { 'text-color': '#2b2420', 'text-halo-color': '#fbf6ea', 'text-halo-width': 2.4 } },
  ] as never,
  legend: () => [{ label: { ro: 'linia secțiunii A-A\'', en: 'the section line A-A\'' }, color: INK, kind: 'dashed' as const }],
  rows: () => [],
  listView: () => ({ caption: { ro: 'Secțiunea', en: 'The section' }, columns: [], rows: [] }),
  stats: () => [],
  story: (_s, _p, lang) => (lang === 'ro' ? 'Linia A-A′ arată pe unde e tăiat profilul cheilor din grafic.' : 'The line A-A′ shows where the gorge\'s profile in the chart is cut.'),
};

export default sectiune;
