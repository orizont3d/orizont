// The tourist map's signs over the trails (theme `teren-turistic`): the mark of each trail as it is painted on the
// ground (HG 77/2003: band, cross, triangle, dot in red, yellow or blue on a pale square) repeated along its line and
// kept upright; the trail starts as small discs; the peaks of the zone in a small italic with their altitude; the
// zone's name in spaced capitals and small capitals. The images come from app/src/map/turistic (ensureTuristicImages),
// the fonts from public/fonts (the map's transformRequest). Marks and altitudes are the data's own (OSM osmc:symbol,
// OSM ele); a trail without a tagged mark gets no sign, a peak without an altitude only its name.
import type { OdModule } from '../../apps/viewer/src/core/module.ts';

const INK = '#4a3f35', CREAM = '#fbf6ea';
const zoneOf = (t: { fx?: unknown }) => ((t.fx as { trailZone?: string } | undefined)?.trailZone ?? '');
const inZone = (z: string) => ['in', `"${z}"`, ['to-string', ['coalesce', ['get', 'zones'], ['literal', []]]]];

const semneTur: OdModule = {
  id: 'semne-tur',
  engine: 'g5-people',
  title: { ro: 'Marcajele traseelor', en: 'The trail marks' },
  question: { ro: 'Ce marcaj are fiecare traseu?', en: 'Which mark does each trail carry?' },
  appliesTo: ['oras', 'zona'],
  requires: ['hiking'],
  optional: ['activities', 'tour-sights', 'tour-zones-outline'],
  credits: () => ['osm'],
  limits: {
    ro: 'Marcajul e cel etichetat în OpenStreetMap (osmc:symbol); unde lipsește, traseul nu primește semn. Altitudinea vârfurilor e eticheta ele din OSM.',
    en: 'The mark is the one tagged in OpenStreetMap (osmc:symbol); where it is missing the trail gets no sign. A peak\'s altitude is the OSM ele tag.',
  },
  layers: (t) => {
    const z = zoneOf(t);
    const marked = ['all', ['in', ['coalesce', ['get', 'mark_shape'], ''], ['literal', ['band', 'cross', 'triangle', 'dot']]], ['in', ['coalesce', ['get', 'mark_color'], ''], ['literal', ['red', 'blue', 'yellow']]]];
    const sight = (kind: string) => (z ? ['all', ['==', ['get', 'kind'], kind], ['==', ['get', 'zone'], z]] : ['==', ['get', 'kind'], kind]);
    return [
      { id: 'semne-tur-start', type: 'circle', source: 'activities', minzoom: 11, filter: ['==', ['get', 'kind'], 'hike'],
        paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 2.6, 14, 4], 'circle-color': CREAM, 'circle-stroke-color': INK, 'circle-stroke-width': 1.4, 'circle-pitch-alignment': 'viewport' } },
      { id: 'semne-tur-scut', type: 'symbol', source: 'hiking', minzoom: 13, filter: z ? ['all', marked, inZone(z)] : marked,
        layout: { 'symbol-placement': 'line', 'symbol-spacing': 160, 'icon-image': ['concat', 'semn-', ['get', 'mark_shape'], '-', ['get', 'mark_color']],
          'icon-size': ['interpolate', ['linear'], ['zoom'], 11, 0.6, 13, 0.7, 15, 0.9], 'icon-rotation-alignment': 'viewport', 'icon-pitch-alignment': 'viewport',
          'icon-allow-overlap': false, 'icon-padding': 2 } },
      { id: 'semne-tur-varf', type: 'symbol', source: 'tour-sights', filter: sight('peak'),
        layout: { 'icon-image': 'semn-varf', 'icon-size': 0.8, 'icon-allow-overlap': true,
          'text-field': ['format', ['get', 'name'], {}, ['case', ['==', ['typeof', ['get', 'ele']], 'number'], ['concat', '\n', ['to-string', ['round', ['get', 'ele']]], ' m'], ''], { 'font-scale': 0.85 }],
          'text-font': ['Cormorant SemiBold Italic'], 'text-size': 15, 'text-line-height': 1.0, 'text-anchor': 'top', 'text-offset': [0, 0.5], 'text-optional': true, 'text-padding': 4 },
        paint: { 'text-color': INK, 'text-halo-color': '#f4efe4', 'text-halo-width': 1.4 } },
    ] as never;
  },
  legend: () => [
    { label: { ro: 'marcajul traseului (OSM)', en: 'the trail\'s mark (OSM)' }, color: '#e5322d', kind: 'point' as const },
    { label: { ro: 'început de traseu', en: 'trailhead' }, color: INK, kind: 'point' as const },
  ],
  rows: () => [],
  listView: () => ({ caption: { ro: 'Marcajele traseelor', en: 'The trail marks' }, columns: [], rows: [] }),
  stats: () => [],
  story: (_s, p, lang) => (lang === 'ro' ? `${p.name.ro}: marcajele traseelor.` : `${p.name.en}: the trail marks.`),
};

export default semneTur;
