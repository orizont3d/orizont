// The stream through Cheile Aiudului named "Inzel" along its line, in the tourist map's water style. Name from
// local knowledge; OSM has "Inze" (ways w/541159820-22 in rivers-context.geojson), whose own label the base map no
// longer draws on the tourist theme. Not said on screen nor in the sources.
import type { OdModule } from '../../apps/viewer/src/core/module.ts';

const IDS = ['w/541159820', 'w/541159821', 'w/541159822'];
const inzel: OdModule = {
  id: 'nume-inzel',
  engine: 'g1-data',
  title: { ro: 'Pârâul Inzel', en: 'The Inzel stream' },
  question: { ro: 'Cum se numește pârâul din chei?', en: 'What is the gorge\'s stream called?' },
  // one stream's name, no key of its own: a helper layer never takes the legend panel
  helper: true,
  appliesTo: ['oras', 'zona'],
  requires: ['rivers'],
  credits: () => ['osm'],
  layers: () => [{ id: 'nume-inzel', type: 'symbol', source: 'rivers', filter: ['in', ['get', 'id'], ['literal', IDS]],
    layout: { 'symbol-placement': 'line', 'symbol-spacing': 4000, 'text-field': 'Inzel', 'text-font': ['Cormorant SemiBold Italic'], 'text-size': 19, 'text-letter-spacing': 0.06, 'text-max-angle': 30 },
    paint: { 'text-color': '#2f6f9f', 'text-halo-color': '#fbf6ea', 'text-halo-width': 2 } }] as never,
  legend: () => [],
  rows: () => [],
  listView: () => ({ caption: { ro: 'Pârâu', en: 'Stream' }, columns: [], rows: [] }),
  stats: () => [],
  story: (_s, _p, lang) => (lang === 'ro' ? 'Pârâul Inzel.' : 'The Inzel stream.'),
};
export default inzel;
