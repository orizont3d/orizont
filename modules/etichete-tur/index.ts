// The only place names on the map, chosen per step (fx.labels: an explicit list of names), in the tourist map's
// type: villages and towns in Cormorant SC, the main river in Cormorant Italic blue, a landmark peak with its height
// in Inter. OSM names (tour-labels.geojson: place=city|town|village, natural=peak with ele, the big rivers); no
// collisions.
import type { OdModule } from '../../apps/viewer/src/core/module.ts';

const HALO = '#fbf6ea';
const etichete: OdModule = {
  id: 'etichete-tur',
  engine: 'g1-data',
  title: { ro: 'Reperele de pe hartă', en: 'The map\'s landmarks' },
  question: { ro: 'Unde suntem?', en: 'Where are we?' },
  // the place names only, no key of their own: a helper layer never takes the legend panel
  helper: true,
  appliesTo: ['oras', 'zona'],
  requires: ['tour-labels'],
  credits: () => ['osm'],
  layers: (t) => {
    const names = (t.fx as { labels?: string[] } | undefined)?.labels ?? [];
    const on = ['in', ['get', 'name'], ['literal', names]];
    return [
      { id: 'etichete-tur-rau', type: 'symbol', source: 'tour-labels', filter: ['all', on, ['==', ['get', 'kind'], 'river']],
        layout: { 'symbol-placement': 'line', 'symbol-spacing': 600, 'text-field': ['get', 'name'], 'text-font': ['Cormorant SemiBold Italic'], 'text-size': 18, 'text-letter-spacing': 0.08, 'text-max-angle': 25, 'text-allow-overlap': false, 'text-padding': 6, 'symbol-sort-key': 3 },
        paint: { 'text-color': (t.fx as { riverInk?: string } | undefined)?.riverInk ?? '#2f6f9f', 'text-halo-color': HALO, 'text-halo-width': 1.6 } },
      { id: 'etichete-tur-varf', type: 'symbol', source: 'tour-labels', filter: ['all', on, ['==', ['get', 'kind'], 'peak']],
        // Three sizes by height, a small triangle and the height, #1b243e.
        layout: { 'text-field': ['concat', '▲ ', ['get', 'name'], ' ', ['to-string', ['round', ['to-number', ['get', 'ele'], 0]]], ' m'], 'text-font': ['Inter Regular'],
          'text-size': ['step', ['to-number', ['get', 'ele'], 0], 11, 900, 12.5, 1300, 14] as never, 'text-allow-overlap': false, 'text-padding': 6, 'symbol-sort-key': 4 },
        paint: { 'text-color': '#7a4e2d', 'text-halo-color': HALO, 'text-halo-width': 1.8 } },
      { id: 'etichete-tur-sat', type: 'symbol', source: 'tour-labels', filter: ['all', on, ['in', ['get', 'kind'], ['literal', ['village', 'town', 'city']]]],
        // 15:57: places in warm black: the city in Cormorant SC 32, towns Inter 22, villages Inter 19.
        layout: { 'text-field': ['get', 'name'], 'text-font': ['match', ['get', 'kind'], 'city', ['literal', ['Cormorant SC SemiBold']], ['literal', ['Inter Regular']]] as never,
          'text-size': ['match', ['get', 'kind'], 'city', 32, 'town', 22, 19] as never, 'text-letter-spacing': ['match', ['get', 'kind'], 'city', 0.12, 0.02] as never, 'text-allow-overlap': false, 'text-padding': 6, 'symbol-sort-key': 2 },
        paint: { 'text-color': '#2b2420', 'text-halo-color': HALO, 'text-halo-width': 2 } },
    ] as never;
  },
  legend: () => [],
  rows: () => [],
  listView: () => ({ caption: { ro: 'Repere', en: 'Landmarks' }, columns: [], rows: [] }),
  stats: () => [],
  story: (_s, p, lang) => (lang === 'ro' ? `${p.name.ro}: reperele.` : `${p.name.en}: the landmarks.`),
};

export default etichete;
