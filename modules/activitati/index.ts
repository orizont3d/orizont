// One pictogram per place of activity, from the data only: white on a neutral disc (map/activity-icons.ts draws
// them from Lucide, ISC), small, under the trails' colors.
import type { OdModule } from '../../apps/viewer/src/core/module.ts';

export const ACTIVITY_KINDS = ['hike', 'climb', 'cave', 'castle', 'viewpoint', 'hut', 'camp', 'waterfall', 'reserve', 'peak', 'spring', 'museum', 'monument', 'paraglide', 'ski', 'lake', 'bike', 'ferrata'] as const;

const activitati: OdModule = {
  id: 'activitati',
  engine: 'g5-people',
  title: { ro: 'Ce poți face în jur', en: 'What you can do around' },
  question: { ro: 'Unde poți merge pe jos, cățăra, vizita?', en: 'Where can you hike, climb, visit?' },
  appliesTo: ['oras', 'zona'],
  requires: ['activities'],
  credits: () => ['osm'],
  // Smaller from afar; the trail starts only close in, so the trails stay visible. At most 6 kinds of
  // pictogram on a frame, the step's own (fx.iconKinds).
  layers: (t) => { const ks = (t.fx as { iconKinds?: string[] } | undefined)?.iconKinds; const only = ks ? ['in', ['get', 'kind'], ['literal', ks]] : true;
    // 15:46: names only on the step's chosen places (fx.iconNames), the rest pictograms alone.
    const names = (t.fx as { iconNames?: string[] } | undefined)?.iconNames ?? [];
    return [{ id: 'activitati', type: 'symbol', source: 'activities', minzoom: 11, filter: ['all', ['!=', ['get', 'kind'], 'hike'], only], paint: { 'text-color': '#4a3f35', 'text-halo-color': '#fbf6ea', 'text-halo-width': 2 },
    layout: { 'icon-image': ['concat', 'act-', ['get', 'kind']], 'icon-size': 1,
      'text-field': ['case', ['in', ['get', 'name'], ['literal', names]], ['get', 'name'], ''] as never, 'text-font': ['Inter Regular'], 'text-size': 15, 'text-offset': [0, 1.4], 'text-anchor': 'top', 'text-optional': true, 'text-padding': 4,
      'icon-allow-overlap': false, 'icon-ignore-placement': false, 'icon-padding': 4, 'symbol-sort-key': ['match', ['get', 'kind'], 'castle', 0, 'cave', 1, 'waterfall', 1, 'viewpoint', 2, 'climb', 3, 5] as never } },
    { id: 'activitati-trasee', type: 'symbol', source: 'activities', minzoom: 11, filter: ks && !ks.includes('hike') ? false : ['==', ['get', 'kind'], 'hike'],   // hikes not asked for: never drawn (a valid false; ['==', 1, 0] is read as a legacy filter and refused)
      layout: { 'icon-image': 'act-hike', 'icon-size': 0.9, 'icon-allow-overlap': false, 'icon-padding': 4 } }] as never; },
  legend: () => [{ label: { ro: 'activitate (pictogramă)', en: 'activity (pictogram)' }, color: '#3d4650', kind: 'point' as const }],
  rows: () => [],
  listView: () => ({ caption: { ro: 'Activități', en: 'Activities' }, columns: [], rows: [] }),
  stats: () => [],
  story: (_s, p, lang) => (lang === 'ro' ? `${p.name.ro}: ce poți face în jur.` : `${p.name.en}: what you can do around.`),
};

export default activitati;
