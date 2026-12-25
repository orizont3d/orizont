// It shows MAPPING, not new parks: an object can exist untagged before, and OSM is not complete. Objects whose history
// could not be read carry year 2999 and stay hidden while the years run.
import type { LegendItem, OdModule } from '../../apps/viewer/src/core/module.ts';
import { KIT_GREEN } from '../../apps/viewer/src/core/kit-colors.ts';

const YEARS = Array.from({ length: 19 }, (_, i) => 2008 + i);
const m: OdModule = {
  id: 'osm-verde-ani',
  engine: 'g1-data',
  title: { ro: 'Spatii verzi cartate in OSM, pe ani', en: 'Green areas mapped in OSM, by year' },
  question: { ro: 'Cand au aparut spatiile verzi pe harta OpenStreetMap?', en: 'When did the green areas appear on the OpenStreetMap map?' },
  appliesTo: ['oras'],
  requires: ['green'],
  epochs: { field: 'year', values: YEARS, label: { ro: 'Spații verzi cartate până la sfârșitul anului', en: 'Green areas mapped by the end of the year' } },
  credits: () => ['osm'],
  certainty: 'likely',
  limits: {
    ro: 'Anul primei versiuni cu eticheta verde (parc, grădină publică, teren de sport și de agrement), din istoricul OpenStreetMap al fiecărui obiect; arată cartarea, nu parcuri noi, iar OSM nu e complet.',
    en: 'The year of the first version with a green tag (park, public garden, sports and leisure ground), from each object\'s OpenStreetMap history; it shows mapping, not new parks, and OSM is not complete.',
  },
  // the counter's carrier only (the master year clock reads its epochs): the polygons are the module `osm-verde`, lit as the unit chart's dots land on them
  helper: true,
  layers: () => [],
  legend: (): LegendItem[] => [{ label: { ro: 'Cartat în OpenStreetMap până în anul arătat', en: 'Mapped in OpenStreetMap by the year shown' }, color: KIT_GREEN, kind: 'fill' }],
  rows: () => [],
  listView: () => ({ caption: { ro: 'Spatii verzi cartate', en: 'Mapped green areas' }, columns: [], rows: [] }),
  stats: () => [],
  story: (_s, p, lang) => (lang === 'ro' ? `${p.name.ro}: spatiile verzi cartate in OpenStreetMap, pe ani.` : `${p.name.en}: the green areas mapped in OpenStreetMap, by year.`),
};
export default m;
