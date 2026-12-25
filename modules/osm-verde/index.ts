// The polygons of the green areas mapped in OpenStreetMap in Cluj-Napoca, which the unit chart's dots fly to and turn
// into (core/green-dots.ts; map/green-dots.ts lights each polygon as its dot lands, by the `rank` the pipeline wrote
// on it). The year counter's carrier is `osm-verde-ani` (epochs). It shows MAPPING, not new parks: an object can exist
// untagged before, and OSM is not complete.
import type { LegendItem, OdModule } from '../../apps/viewer/src/core/module.ts';
import { KIT_GREEN, KIT_GREEN_DARK } from '../../apps/viewer/src/core/kit-colors.ts';

const m: OdModule = {
  id: 'osm-verde',
  engine: 'g3-terrain',
  title: { ro: 'Spatii verzi cartate in OSM', en: 'Green areas mapped in OSM' },
  question: { ro: 'Unde sunt spatiile verzi cartate in OpenStreetMap?', en: 'Where are the green areas mapped in OpenStreetMap?' },
  appliesTo: ['oras'],
  requires: ['green'],
  credits: () => ['osm'],
  certainty: 'likely',
  limits: {
    ro: 'Parcuri, grădini publice, terenuri de sport și de agrement din OpenStreetMap; arată cartarea, nu parcuri noi, iar OSM nu e complet.',
    en: 'Parks, public gardens, sports and leisure grounds from OpenStreetMap; it shows mapping, not new parks, and OSM is not complete.',
  },
  layers: () => [
    { id: 'osm-verde-fill', type: 'fill', source: 'green', filter: ['==', ['get', 'uat'], 'cluj-napoca'] as never, paint: { 'fill-color': KIT_GREEN, 'fill-opacity': 0.75 } },
    { id: 'osm-verde-contur', type: 'line', source: 'green', filter: ['==', ['get', 'uat'], 'cluj-napoca'] as never, paint: { 'line-color': KIT_GREEN_DARK, 'line-width': 0.8 } },
  ],
  legend: (): LegendItem[] => [{ label: { ro: 'Cartat in OpenStreetMap', en: 'Mapped in OpenStreetMap' }, color: KIT_GREEN, kind: 'fill' }],
  rows: () => [],
  listView: () => ({ caption: { ro: 'Spatii verzi cartate', en: 'Mapped green areas' }, columns: [], rows: [] }),
  stats: () => [],
  story: (_s, p, lang) => (lang === 'ro' ? `${p.name.ro}: spatiile verzi cartate in OpenStreetMap.` : `${p.name.en}: the green areas mapped in OpenStreetMap.`),
};
export default m;
