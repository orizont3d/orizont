// The streets of the headline figure, with no tree shade at noon (the canopy model and ESA WorldCover at most 5 %
// along the street, at least 90 % direct noon sun; `low` from pipeline/sources/missing_trees.py), in the dark red of
// the bar; every other named street neutral. The same data, scores and limits as `copaci-lipsa`; only the drawing
// differs.
import type { OdModule } from '../../apps/viewer/src/core/module.ts';
import base from '../copaci-lipsa/index.ts';

const HOT = '#7f0000', REST = { light: '#6e665a', dark: '#8a8794' };   // The neutral at 3.7:1 on the chart card and the map

const copaciLipsaUmbra: OdModule = {
  ...base,
  id: 'copaci-lipsa-umbra',
  title: { ro: 'Străzi fără umbră de copac la amiază (estimat)', en: 'Streets with no tree shade at noon (estimated)' },
  layers: (t) => [
    {
      id: 'copaci-lipsa-umbra', type: 'line', source: 'missing-trees', 'source-layer': 'segments', minzoom: 11,
      layout: { 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': ['get', 'low'] },
      paint: {
        'line-color': ['match', ['get', 'low'], 1, HOT, REST[t.mode]] as never,
        'line-width': ['interpolate', ['linear'], ['zoom'], 11, ['match', ['get', 'low'], 1, 1.6, 0.6], 16, ['match', ['get', 'low'], 1, 5, 1.5]] as never,
        'line-opacity': ['match', ['get', 'low'], 1, 1, 0.7] as never,
      },
    },
  ],
  legend: (t) => [
    { label: { ro: 'fără umbră de copac la amiază', en: 'no tree shade at noon' }, color: HOT, kind: 'line' as const, layers: ['copaci-lipsa-umbra'] },
    { label: { ro: 'cu ceva umbră de copac', en: 'some tree shade' }, color: REST[t.mode], kind: 'line' as const, layers: ['copaci-lipsa-umbra'] },
  ],
};

export default copaciLipsaUmbra;
