// Only the protected areas that reach into the city (in_place_ha > 0 in the MMAP layer), a thin translucent outline
// under the hexagons, and one clear label each (bold, white halo, on the part inside the city: pipeline step
// protected-labels). The county's other areas are not drawn on this step.
import type { LegendItem, OdModule } from '../../apps/viewer/src/core/module.ts';

const LINE = '#2b9666';
const IN_PLACE = ['>', ['coalesce', ['get', 'in_place_ha'], 0], 0];

const m: OdModule = {
  id: 'arii-in-oras',
  engine: 'g3-terrain',
  title: { ro: 'Ariile protejate care intră în oraș', en: 'The protected areas that reach into the city' },
  question: { ro: 'Ce arii protejate intră în oraș?', en: 'Which protected areas reach into the city?' },
  appliesTo: ['oras'],
  requires: ['protected', 'protected-labels'],
  credits: () => ['mmap-arii'],
  certainty: 'likely',
  layers: () => [
    { id: 'arii-in-oras-contur', type: 'line', source: 'protected', filter: IN_PLACE as never, paint: { 'line-color': LINE, 'line-width': 1.6, 'line-opacity': 0.75, 'line-dasharray': [3, 1.5] } },
    { id: 'arii-in-oras-nume', type: 'symbol', source: 'protected-labels',
      layout: { 'text-field': ['get', 'label'] as never, 'text-font': ['Noto Sans Bold'], 'text-size': 14, 'text-max-width': 12,
        // The names avoid each other (four positions around the point), and the base map's labels give way to them
        'text-variable-anchor': ['top', 'bottom', 'left', 'right'], 'text-radial-offset': 0.5, 'text-allow-overlap': false, 'text-ignore-placement': false, 'symbol-sort-key': ['-', 0, ['get', 'in_place_ha']] as never },
      paint: { 'text-color': '#1f5a35', 'text-halo-color': '#ffffff', 'text-halo-width': 2 } },
  ],
  legend: (): LegendItem[] => [{ label: { ro: 'Arie protejata care intra in Cluj-Napoca', en: 'Protected area reaching into Cluj-Napoca' }, color: LINE, kind: 'dashed' }],
  rows: () => [],
  listView: () => ({ caption: { ro: 'Ariile protejate din oraș', en: 'Protected areas in the city' }, columns: [], rows: [] }),
  stats: () => [],
  story: (_s, p, lang) => (lang === 'ro' ? `${p.name.ro}: ariile protejate care intră în oraș.` : `${p.name.en}: the protected areas that reach into the city.`),
};
export default m;
