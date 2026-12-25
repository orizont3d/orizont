// The boundaries of the two UATs of the day (Cluj-Napoca and Florești), discreet, on every step of the clip (the story's
// `clip.everyStep`, core/stories.ts). The same dotted line and the same small names for both; the kit's values (core/kit-layers.ts UAT_BORDER). Lines and fills are draped
// on the 3D terrain by the map, so they are not buried under it.
import type { LegendItem, OdModule } from '../../apps/viewer/src/core/module.ts';
import { UAT_BORDER } from '../../apps/viewer/src/core/kit-layers.ts';

const m: OdModule & { uats: string[] } = {
  id: 'limite-uat',
  engine: 'g5-people',
  uats: ['cluj-napoca', 'floresti'],
  title: { ro: 'Limitele UAT', en: 'UAT boundaries' },
  question: { ro: 'Unde sunt limitele celor doua UAT?', en: 'Where are the boundaries of the two UATs?' },
  helper: true,
  appliesTo: ['oras'],
  requires: ['green', 'green-boundaries', 'budget-neighbors-points'],   // BOTH sources: a layer on a source the module does not require is never added
  credits: () => ['osm'],
  certainty: 'likely',
  layers: (t) => [
    { id: 'limite-uat-linie', type: 'line', source: 'green-boundaries', paint: { 'line-color': UAT_BORDER.color, 'line-width': UAT_BORDER.width, 'line-dasharray': [3, 2], 'line-opacity': UAT_BORDER.opacity } },
    // 22:40 ("sa se vada si borderul Clujului"): the city's own border, solid and darker over the dashed line
    { id: 'limite-uat-oras', type: 'line', source: 'green-boundaries', filter: ['==', ['get', 'uat'], 'cluj-napoca'] as never, layout: { 'line-join': 'round' }, paint: { 'line-color': '#3d4247', 'line-width': 2.2, 'line-opacity': 0.85 } },
    // The names from ONE point per UAT (budget-neighbors-points), not the polygons (a label on every tile piece)
    { id: 'limite-uat-nume', type: 'symbol', source: 'budget-neighbors-points', filter: ['in', ['get', 'name'], ['literal', ['Cluj-Napoca', 'Florești']]] as never,
      layout: { 'text-field': ['get', 'name'] as never, 'text-font': t.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': UAT_BORDER.label.size, 'text-letter-spacing': 0.04, 'symbol-placement': 'point', 'text-allow-overlap': true, 'text-ignore-placement': true },
      paint: { 'text-color': UAT_BORDER.label.color, 'text-opacity': UAT_BORDER.label.opacity, 'text-halo-color': t.palette.bg, 'text-halo-width': 1 } },
  ],
  legend: (): LegendItem[] => [{ label: { ro: 'Limita UAT', en: 'UAT boundary' }, color: UAT_BORDER.color, kind: 'dashed' }],
  rows: () => [],
  listView: () => ({ caption: { ro: 'Limitele UAT', en: 'UAT boundaries' }, columns: [], rows: [] }),
  stats: () => [],
  story: (_s, p, lang) => (lang === 'ro' ? `${p.name.ro}: limitele UAT.` : `${p.name.en}: the UAT boundaries.`),
};
export default m;
