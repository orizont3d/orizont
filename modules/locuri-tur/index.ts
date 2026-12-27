// 3-5 named places per tour zone from OpenStreetMap only (caves, castles, waterfalls, viewpoints, reserves,
// huts...), as small monochrome pins with their name, only on the zone the camera is on (fx.trailZone); quiet, so
// they never compete with the trails' colors.
import type { OdModule } from '../../apps/viewer/src/core/module.ts';

const locuri: OdModule = {
  id: 'locuri-tur',
  engine: 'g5-people',
  title: { ro: 'Ce poți vizita în zonă', en: 'What you can visit in the zone' },
  question: { ro: 'Ce e de văzut lângă trasee?', en: 'What is there to see near the trails?' },
  appliesTo: ['oras', 'zona'],
  requires: ['tour-sights'],
  credits: () => ['osm'],
  layers: (t) => {
    const z = (t.fx as { trailZone?: string } | undefined)?.trailZone ?? '';
    // The zone's first two places only, strict collisions. 15:31: from afar one place per zone of the tour
    // (its first), not icons scattered everywhere.
    const f = z ? ['all', ['==', ['get', 'zone'], z], ['<=', ['coalesce', ['get', 'rank'], 99], 2]] : ['<=', ['coalesce', ['get', 'rank'], 99], 1];
    return [
      // One symbol, the place's own pictogram, with its name.
      { id: 'locuri-tur-nume', type: 'symbol', source: 'tour-sights', filter: f,
        layout: { // 15:58 (the cartography check): at most 6 pictogram kinds in the clip; a place of another kind is its name alone.
          'icon-image': ['case', ['in', ['get', 'kind'], ['literal', ['climb', 'camp', 'cave', 'castle', 'viewpoint', 'ski']]], ['concat', 'act-', ['get', 'kind']], ''] as never, 'icon-size': 1, 'icon-padding': 4, 'icon-allow-overlap': false, 'text-field': ['get', 'name'], 'text-size': ['interpolate', ['linear'], ['zoom'], 10, 22, 11, 15] as never, 'text-offset': [0, 1.4], 'text-font': ['Inter Regular'], 'text-anchor': 'top', 'text-optional': true, 'text-allow-overlap': false, 'text-padding': 6, 'symbol-sort-key': ['get', 'rank'] },
        paint: { 'text-color': '#13202a', 'text-halo-color': '#ffffff', 'text-halo-width': 1.8 } },
    ] as never;
  },
  legend: () => [{ label: { ro: 'loc de vizitat (OSM)', en: 'place to visit (OSM)' }, color: '#13202a', kind: 'point' as const }],
  rows: () => [],
  listView: () => ({ caption: { ro: 'Locuri de vizitat', en: 'Places to visit' }, columns: [], rows: [] }),
  stats: () => [],
  story: (_s, p, lang) => (lang === 'ro' ? `${p.name.ro}: ce e de văzut.` : `${p.name.en}: what to see.`),
};

export default locuri;
