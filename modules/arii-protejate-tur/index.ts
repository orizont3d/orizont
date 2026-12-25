// National / natural parks and nature reserves mapped in OpenStreetMap (no Natura 2000), as tourist maps draw
// them: a thin green line and a soft green band inside it; the area's name in Cormorant Italic only where the
// step names it (fx.protectedNames).
import type { OdModule } from '../../apps/viewer/src/core/module.ts';

const arii: OdModule = {
  id: 'arii-protejate-tur',
  engine: 'g3-terrain',
  title: { ro: 'Arii protejate (OSM)', en: 'Protected areas (OSM)' },
  question: { ro: 'Ce e protejat în jur?', en: 'What is protected around?' },
  appliesTo: ['oras', 'zona'],
  requires: ['protected-areas'],
  // the official outline of the step's reserve (MMAP) is in protected-areas.geojson in place of the CDDA one
  credits: () => ['eea-cdda', 'mmap-arii'],
  layers: (t) => {
    const names = (t.fx as { protectedNames?: string[] } | undefined)?.protectedNames ?? [];
    // 17:25: the step's named area drawn clearly (a fuller inner band, a 1.2 px line) and named as its designation
    // reads (fx.protectedLabel), once
    const lab0 = (t.fx as { protectedLabel?: { en: string; ro: string } } | undefined)?.protectedLabel;
    const lab = lab0 ? (typeof location !== 'undefined' && new URLSearchParams(location.search).get('lang') === 'ro' ? lab0.ro : lab0.en) : undefined, hot = ['in', ['get', 'name'], ['literal', names]];
    return [
      ...(names.length ? [
        { id: 'arii-linie-pas', type: 'line', source: 'protected-areas', filter: hot, paint: { 'line-color': '#3f7d3a', 'line-width': 1 } },
      ] : []),
      // 19:11: the line only, no inner band
      { id: 'arii-linie', type: 'line', source: 'protected-areas', paint: { 'line-color': '#3f7d3a', 'line-width': 1 } },
      { id: 'arii-nume', type: 'symbol', source: 'protected-areas', filter: ['in', ['get', 'name'], ['literal', names]],
        layout: { 'text-field': (lab ?? ['get', 'name']) as never, 'symbol-placement': lab ? 'line' : 'point', 'text-font': ['Cormorant SemiBold Italic'], 'text-size': 22, 'text-allow-overlap': false, 'text-padding': 6 },
        paint: { 'text-color': '#2f5e2b', 'text-halo-color': '#fbf6ea', 'text-halo-width': 1.6 } },
    ] as never;
  },
  legend: () => [{ label: { ro: 'arie protejată', en: 'protected area' }, color: '#3f7d3a', kind: 'line' as const }],
  rows: () => [],
  listView: () => ({ caption: { ro: 'Arii protejate', en: 'Protected areas' }, columns: [], rows: [] }),
  stats: () => [],
  story: (_s, p, lang) => (lang === 'ro' ? `${p.name.ro}: ariile protejate.` : `${p.name.en}: the protected areas.`),
};

export default arii;
