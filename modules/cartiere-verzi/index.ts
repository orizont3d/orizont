// The borders of the neighborhoods OpenStreetMap maps as polygons (place=suburb / quarter / neighbourhood), as fine,
// discreet lines under the UAT border's weight, in the kit's style. The circles (area = hectares of green areas mapped
// in the neighborhood) are the clip overlay's (core/green-districts.ts), not a layer. A neighborhood OSM maps only as
// a point has no border here.
import type { LegendItem, OdModule } from '../../apps/viewer/src/core/module.ts';
import { UAT_BORDER } from '../../apps/viewer/src/core/kit-layers.ts';

const m: OdModule = {
  id: 'cartiere-verzi',
  engine: 'g5-people',
  title: { ro: 'Limitele cartierelor din OSM', en: 'Neighborhood borders from OSM' },
  question: { ro: 'Ce cartiere are harta OpenStreetMap, ca poligoane?', en: 'Which neighborhoods does the OpenStreetMap map have, as polygons?' },
  appliesTo: ['oras'],
  requires: ['green-districts'],
  credits: () => ['osm'],
  certainty: 'likely',
  limits: {
    ro: 'Limitele cartierelor așa cum sunt cartate în OpenStreetMap (22 de poligoane); șapte locuri sunt în OSM doar ca puncte și nu au limită aici.',
    en: 'Neighborhood borders as OpenStreetMap maps them (22 polygons); seven places are only points in OSM and have no border here.',
  },
  layers: () => [{ id: 'cartiere-limite', type: 'line', source: 'green-districts', paint: { 'line-color': UAT_BORDER.color, 'line-width': UAT_BORDER.width * 0.6, 'line-opacity': 0.55 } }],
  legend: (): LegendItem[] => [{ label: { ro: 'Limita cartierului (OpenStreetMap)', en: 'Neighborhood border (OpenStreetMap)' }, color: UAT_BORDER.color, kind: 'line' }],
  rows: () => [],
  listView: () => ({ caption: { ro: 'Cartiere', en: 'Neighborhoods' }, columns: [], rows: [] }),
  stats: () => [],
  story: (_s, p, lang) => (lang === 'ro' ? `${p.name.ro}: limitele cartierelor din OpenStreetMap.` : `${p.name.en}: the neighborhood borders from OpenStreetMap.`),
};
export default m;
