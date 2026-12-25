// Minutes on foot FROM THE ROAD (paved car roads, parkings, the zones' mapped stops) to the tour's places, on the OSM
// walking network with slope (Tobler's hiking function, directional, Copernicus GLO-30 every <= 50 m), up to 60 min,
// in four teal bands as areas clipped to the tour zones + 2 km; the access point each place's walk starts from (an ink
// dot) and five places named with their minutes. Data: scratchpad iso_road.py.
import type { OdModule } from '../../apps/viewer/src/core/module.ts';

// Areas, not lines; a teal ramp (clear of the blue mark, the waters, the green areas, Via Mariae)
export const ISO = ['#0f5e66', '#2f7d84', '#6fa9ab', '#b5d3d2'];
const BANDS = [{ en: '0-15 min', ro: '0-15 min' }, { en: '15-30 min', ro: '15-30 min' }, { en: '30-45 min', ro: '30-45 min' }, { en: '45-60 min', ro: '45-60 min' }];

const izocrone: OdModule = {
  id: 'izocrone-mers',
  engine: 'g5-people',
  title: { ro: 'Cât de departe de drum', en: 'How far from the road' },
  question: { ro: 'Cât de departe e fiecare loc de drum?', en: 'How far is each place from the road?' },
  appliesTo: ['oras', 'zona'],
  requires: ['walk-iso-areas', 'walk-iso-places'],
  credits: () => ['osm'],
  limits: {
    ro: 'Timpul pe jos de la cel mai apropiat drum asfaltat, parcare sau stație, pe rețeaua pietonală din OpenStreetMap; la urcare mai încet (funcția de drumeție a lui Tobler, înălțimile din Copernicus GLO-30, un model de suprafață); până la o oră, doar în zonele turului.',
    en: "Walking times from the nearest paved road, parking or stop, on the OpenStreetMap walking network; uphill slower (Tobler's hiking function, heights from Copernicus GLO-30, a surface model); up to an hour, in the tour's zones only.",
  },
  // The walking network's segments of each band buffered 90 m and dissolved (pipeline iso_areas): far bands under near.
  layers: () => [
    ...[3, 2, 1, 0].map((b) => ({ id: `izocrone-arie-${b}`, type: 'fill', source: 'walk-iso-areas', filter: ['==', ['get', 'band'], b],
      paint: { 'fill-color': ISO[b], 'fill-opacity': [0.35, 0.28, 0.22, 0.16][b], 'fill-antialias': false } })),
    // where the walk from a place meets a paved road: a small ink dot (computed with the areas, the same graph)
    { id: 'izocrone-drum', type: 'circle', source: 'walk-iso-places', filter: ['all', ['==', ['get', 'access'], true], ['!=', ['get', 'for'], 'Avenul din Tăul Morii']], layout: {},
      paint: { 'circle-radius': 2.6, 'circle-color': '#2b2420', 'circle-stroke-color': '#fbf6ea', 'circle-stroke-width': 1 } },
    // (the places' minutes: on the clip's canvas, over the trails, before the towns: 17:30)
  ] as never,
  legend: () => BANDS.map((b, i) => ({ label: { ro: `${b.ro} pe jos de la drum`, en: `${b.en} on foot from the road` }, color: ISO[i], kind: 'fill' as const })),
  rows: () => [],
  listView: () => ({ caption: { ro: 'Benzile de mers pe jos', en: 'The walking bands' }, columns: [], rows: [] }),
  stats: () => [],
  story: (_s, _p, lang) => (lang === 'ro' ? 'Cât de departe e fiecare loc de drum, pe jos.' : 'How far each place is from the road, on foot.'),
};

export default izocrone;
