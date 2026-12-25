// On the steps where the two UATs are the subject (the money, the synthesis) the boundary is a little more visible: a second dotted line over the
// discreet one (the two together are about 75 %). Same line, same color.
import type { LegendItem, OdModule } from '../../apps/viewer/src/core/module.ts';
import { UAT_BORDER } from '../../apps/viewer/src/core/kit-layers.ts';
import { KIT_GREEN_DARK } from '../../apps/viewer/src/core/kit-colors.ts';

const m: OdModule = {
  id: 'limite-uat-tema',
  engine: 'g5-people',
  title: { ro: 'Limitele UAT, accentuate', en: 'UAT boundaries, emphasised' },
  question: { ro: 'Unde sunt limitele celor doua UAT?', en: 'Where are the boundaries of the two UATs?' },
  helper: true,
  appliesTo: ['oras'],
  requires: ['green', 'green-boundaries', 'uat-shared-border'],   // BOTH sources: a layer on a source the module does not require is never added
  credits: () => ['osm', 'uat-borders'],
  certainty: 'likely',
  layers: () => [{ id: 'limite-uat-granita-halo', type: 'line', source: 'uat-shared-border', paint: { 'line-color': '#ffffff', 'line-width': UAT_BORDER.width * 2.6 + 3, 'line-opacity': 0 } }, { id: 'limite-uat-granita', type: 'line', source: 'uat-shared-border', paint: { 'line-color': KIT_GREEN_DARK, 'line-width': UAT_BORDER.width * 2.6, 'line-opacity': 0 } }, { id: 'limite-uat-tema-linie', type: 'line', source: 'green-boundaries', paint: { 'line-color': UAT_BORDER.color, 'line-width': UAT_BORDER.width, 'line-dasharray': [3, 2], 'line-opacity': UAT_BORDER.subjectExtra } }],
  legend: (): LegendItem[] => [],
  rows: () => [],
  listView: () => ({ caption: { ro: 'Limitele UAT', en: 'UAT boundaries' }, columns: [], rows: [] }),
  stats: () => [],
  story: (_s, p, lang) => (lang === 'ro' ? `${p.name.ro}: limitele UAT.` : `${p.name.en}: the UAT boundaries.`),
};
export default m;
