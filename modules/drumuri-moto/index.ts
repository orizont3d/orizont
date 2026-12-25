// The drivable roads that link the zones (OSM highway=primary..unclassified), dark on a white casing so they never
// read as a trail's mark; the surface from `surface` only (paved solid, unpaved dashed, unknown dotted gray: never
// assumed paved); the curviest roads (curvature after roadcurvature.com, Adam Franco's public method, a heuristic)
// wider with a soft halo.
import type { OdModule } from '../../apps/viewer/src/core/module.ts';

// The second level after the trails: warm ink 3 px on a cream casing, unpaved dotted, the curvy DN / DJ with a
// translucent gold halo (Michelin / Kurviger style; green is the woods here). The curviest by the method are narrow
// communal roads; the halo marks only the paved DN / DJ roads (primary, secondary, tertiary) a rider would look for.
const RIDE = ['all', ['>=', ['get', 'curvy'], 1], ['==', ['get', 'surface_class'], 'paved'], ['in', ['get', 'highway'], ['literal', ['primary', 'secondary', 'tertiary']]]];
const drumuri: OdModule = {
  id: 'drumuri-moto',
  engine: 'g5-people',
  title: { ro: 'Drumurile de condus', en: 'The roads to ride' },
  question: { ro: 'Pe ce drumuri ajungi la trasee, și care sunt cele mai curbate?', en: 'Which roads reach the trails, and which are the curviest?' },
  appliesTo: ['oras', 'zona'],
  requires: ['moto-roads'],
  credits: () => ['osm'],
  limits: {
    ro: 'Drumurile și suprafața lor din OpenStreetMap; unde suprafața nu e etichetată, e necunoscută, nu asfalt. Curbura e o euristică după metoda publică roadcurvature.com (Adam Franco).',
    en: 'Roads and their surface from OpenStreetMap; where the surface is not tagged it is unknown, not asphalt. The curvature is a heuristic after roadcurvature.com\'s public method (Adam Franco).',
  },
  // The road the text is about in cyan (fx.highlightRoad = its ref), over the others.
  layers: (t) => {
    const hr = (t.fx as { highlightRoad?: string } | undefined)?.highlightRoad ?? '';
    // 15:41: the riders' roads only once the camera is on a zone (zoom 11+), by the frame's zoom, not the step.
    // 15:38: no communal roads (DC refs, unclassified) on the map: the DN / DJ only.
    const MAJOR = ['all', ['in', ['get', 'highway'], ['literal', ['primary', 'secondary', 'tertiary', 'trunk', 'motorway']]], ['!', ['in', 'DC', ['coalesce', ['get', 'ref'], '']]]];
    return [
    { id: 'drumuri-moto-halo', type: 'line', source: 'moto-roads', minzoom: 11, filter: RIDE,
      paint: { 'line-color': '#c08a3e', 'line-width': 5, 'line-blur': 1, 'line-opacity': 0.22 } }, // 16:08: ochre, clear of the yellow mark
    { id: 'drumuri-moto-casing', type: 'line', source: 'moto-roads', minzoom: 11, filter: MAJOR, layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#fbf6ea', 'line-width': 3.7, 'line-opacity': 0.85 } },
    { id: 'drumuri-moto', type: 'line', source: 'moto-roads', minzoom: 11, filter: ['all', MAJOR, ['==', ['get', 'surface_class'], 'paved']], layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#4a3f35', 'line-width': 2.2, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 11, 0, 11.3, 0.85] as never } },
    { id: 'drumuri-moto-neasfaltat', type: 'line', source: 'moto-roads', minzoom: 11, filter: ['all', MAJOR, ['==', ['get', 'surface_class'], 'unpaved']],
      paint: { 'line-color': '#4a3f35', 'line-width': 1.8, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 11, 0, 11.3, 0.85] as never, 'line-dasharray': [3, 1.5] } },
    { id: 'drumuri-moto-necunoscut', type: 'line', source: 'moto-roads', minzoom: 11, filter: ['all', MAJOR, ['==', ['get', 'surface_class'], 'unknown']],
      paint: { 'line-color': '#4a3f35', 'line-width': 2.2, 'line-opacity': 0.55 } },
    ...(hr ? [
      { id: 'drumuri-moto-subiect-halo', type: 'line', source: 'moto-roads', minzoom: 11, filter: ['==', ['get', 'ref'], hr], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fbf6ea', 'line-width': 8 } },
      { id: 'drumuri-moto-subiect', type: 'line', source: 'moto-roads', minzoom: 11, filter: ['==', ['get', 'ref'], hr], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#00b8d9', 'line-width': 4.5 } },
    ] : []),
  ] as never;
  },
  legend: () => [
    { label: { ro: 'drum asfaltat (OSM)', en: 'paved road (OSM)' }, color: '#2b2f33', kind: 'line' as const },
    { label: { ro: 'drum neasfaltat', en: 'unpaved road' }, color: '#2b2f33', kind: 'dashed' as const },
    { label: { ro: 'suprafață necunoscută', en: 'surface unknown' }, color: '#6b7682', kind: 'dashed' as const },
  ],
  rows: () => [],
  listView: () => ({ caption: { ro: 'Drumurile de condus', en: 'The roads to ride' }, columns: [], rows: [] }),
  stats: () => [],
  story: (_s, p, lang) => (lang === 'ro' ? `${p.name.ro}: drumurile de condus.` : `${p.name.en}: the roads to ride.`),
};

export default drumuri;
