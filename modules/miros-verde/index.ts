// What is measured (the woods mapped, the wind of each hour) and what is assumed (that they smell, and that the wind
// carries it). Green = on the map (a record), warm = what the map does not hold; the dashed outline says "hypothesis"
// (the miros layer's own rule for scenario, historic and illustrative). No concentration, no distance a smell travels.
import type { LegendItem, OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';
import { HOW_LABEL, type DistrictHypothesis } from '../../apps/viewer/src/core/smell-green.ts';

const WOOD = '#009E73';      // on the map: a mapped wood
export const GAP = '#E69F00';       // not on the map: nothing recorded
const WIND = '#56B4E9';      // the neighbourhood's wind share

const mirosVerde: OdModule = {
  id: 'miros-verde',
  engine: 'g4-environment',
  title: { ro: 'Pădurile și mirosul, ca ipoteză', en: 'Woods and smell, as a hypothesis' },
  question: { ro: 'Ce știm despre mirosul pădurilor din jurul orașului, și ce doar presupunem?', en: 'What do we know about the smell of the woods around the city, and what do we only assume?' },
  appliesTo: ['oras'],
  requires: ['smell-green'],
  credits: () => ['osm', 'open-meteo'],
  certainty: 'hypothetical',
  simulation: {
    ro: ['Nu exista masuratori de miros in Cluj-Napoca: nimic de aici nu e o concentratie, o intensitate sau o distanta la care ajunge un miros.', 'Pădurile sunt cele cartate în OpenStreetMap (Hoia și Făget, găsite după numele din OSM); ca miros, e doar o presupunere.', 'Cercul unui cartier arată cât din orele de zi ale sezonului vântul real bate dinspre cea mai apropiată pădure (la cel mult 3 km), în +-22,5 grade; la vânt uniform ar fi 12,5 %.'],
    en: ['There are no smell measurements in Cluj-Napoca: nothing here is a concentration, an intensity or a distance a smell travels.', 'The woods are those mapped in OpenStreetMap (Hoia and Faget, found by their OSM names); that they smell is only an assumption.', 'A neighborhood\'s circle shows how much of the season\'s daytime hours the real wind blows from its nearest wood (within 3 km), within +-22.5 degrees; with an even wind it would be 12.5%.'],
  },
  limits: {
    ro: 'Vântul e reanaliza ERA5 (Open-Meteo, grila de ~30 km) într-un singur punct, aprilie-iunie 2025, orele 8-20, fără orele cu vânt sub 2 km/h; relieful canalizează altfel vântul la Hoia și în vale. Zonele "nimic înregistrat" sunt celule de 250 m fără nicio sursă de miros din date și fără pădure pe 500 m: lipsa din date, nu lipsa mirosului. Pe profilul public vântul poartă eticheta "necomercial" (Open-Meteo, nivel B).',
    en: 'The wind is the ERA5 reanalysis (Open-Meteo, a ~30 km grid) at one point, April to June 2025, hours 8 to 20, hours under 2 km/h left out; the relief channels the wind differently at Hoia and in the valley. The "nothing recorded" areas are 250 m cells with no smell source in the data and no wood within 500 m: absence in the data, not absence of smell. On the public profile the wind carries the label "non-commercial" (Open-Meteo, level B).',
  },
  layers: (t) => {
    // A theme may give the data its own tokens (themes/manga: darker line variants for thin lines on paper, a hatch for "no data")
    const tok = (t.layers ?? {}) as { data?: Record<string, { fill?: string; line?: string }>; patterns?: { noData?: string } };
    const woodLine = tok.data?.woods?.line ?? WOOD;
    // the favored neighborhoods in the wind share's blue (not the woods' green: an area in green would read as a wood)
    const shareLine = tok.data?.district?.line ?? '#0072B2', SHARE_FILL = WIND;
    return [
    // OSM maps one wood as several polygons side by side, and an outline on each shows their shared borders. The fill
    // has no antialias outline of its own; the gaps step drops the contour.
    { id: 'miros-verde-padure', type: 'fill', source: 'smell-green', filter: ['==', ['get', 'kind'], 'wood'] as never, paint: { 'fill-color': WOOD, 'fill-opacity': 0.34, 'fill-antialias': false } },
    { id: 'miros-verde-contur', type: 'line', source: 'smell-green', filter: ['==', ['get', 'kind'], 'wood'] as never, paint: { 'line-color': woodLine, 'line-width': 1.4, 'line-dasharray': [2, 2] } },
    // The smell as contour lines around the source, stretched by the wind (pipeline iso_features);
    // their shape is the measured wind's directions, their size a sketch, never a distance a smell travels
    { id: 'miros-verde-izo-arie', type: 'fill', source: 'smell-green', filter: ['all', ['==', ['get', 'kind'], 'iso'], ['==', ['get', 'of'], 'wood'], ['==', ['get', 'season'], 'flowers']] as never,
      paint: { 'fill-color': WOOD, 'fill-opacity': 0.045 } },
    { id: 'miros-verde-izo', type: 'line', source: 'smell-green', filter: ['all', ['==', ['get', 'kind'], 'iso'], ['==', ['get', 'of'], 'wood'], ['==', ['get', 'season'], 'flowers']] as never,
      paint: { 'line-color': woodLine, 'line-width': 1.1, 'line-opacity': ['-', 0.95, ['*', 0.17, ['get', 'k']]] as never } },
    // 19:07: the wind rose at the source (pipeline rose_features): a wedge points where the wind comes FROM, its area
    // follows the share of daytime hours; the dashed ring is an even wind (the rose's scale)
    { id: 'miros-verde-roza-egal', type: 'line', source: 'smell-green', filter: ['all', ['==', ['get', 'kind'], 'rose-even'], ['==', ['get', 'of'], 'wood'], ['==', ['get', 'season'], 'flowers']] as never,
      paint: { 'line-color': t.ui?.['text-primary'] ?? t.palette.ink, 'line-opacity': 0.7, 'line-width': 1.2, 'line-dasharray': [2, 2] } },
    { id: 'miros-verde-roza', type: 'fill', source: 'smell-green', filter: ['all', ['==', ['get', 'kind'], 'rose'], ['==', ['get', 'of'], 'wood'], ['==', ['get', 'season'], 'flowers']] as never,
      paint: { 'fill-color': '#0072B2', 'fill-opacity': 0.78, 'fill-outline-color': t.palette.bg } },
    // A circle per neighborhood, its area by the share, its outline in the data's line color; the favored ones (a
    // third above an even wind) carry their name and share beside the circle
    { id: 'miros-verde-cartier', type: 'circle', source: 'smell-green', filter: ['all', ['==', ['get', 'kind'], 'district'], ['!=', ['get', 'downwind_pct'], null]] as never,
      paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, ['max', 2, ['*', 1.6, ['sqrt', ['get', 'downwind_pct']]]], 13, ['max', 3, ['*', 3.4, ['sqrt', ['get', 'downwind_pct']]]]] as never,
        'circle-color': SHARE_FILL, 'circle-opacity': ['case', ['>=', ['coalesce', ['get', 'ratio'], 0], 4 / 3], 0.6, 0.25] as never, 'circle-stroke-color': shareLine, 'circle-stroke-width': ['case', ['>=', ['coalesce', ['get', 'ratio'], 0], 4 / 3], 2, 0.8] as never } },
    { id: 'miros-verde-cartier-nume', type: 'symbol', source: 'smell-green', filter: ['all', ['==', ['get', 'kind'], 'district'], ['>=', ['coalesce', ['get', 'ratio'], 0], 4 / 3]] as never,
      layout: { 'text-field': ['concat', ['get', 'name'], ' ', ['to-string', ['round', ['get', 'downwind_pct']]], '%'] as never, 'text-font': t.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 18,
        'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 1.7, 'text-justify': 'auto', 'text-max-width': 12, 'text-allow-overlap': false, 'text-optional': false },
      // the label in ink (the circle carries the color): the line color read too pale at this size on the paper
      paint: { 'text-color': t.ui?.['text-primary'] ?? t.palette.ink, 'text-halo-color': t.palette.bg, 'text-halo-width': 1.6 } },
    { id: 'miros-verde-nume', type: 'symbol', source: 'smell-green', minzoom: 11, filter: ['all', ['==', ['get', 'kind'], 'wood'], ['!=', ['get', 'name'], null]] as never,
      layout: { 'text-field': ['get', 'name'] as never, 'text-font': t.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 11, 'text-optional': true, 'text-max-width': 8, 'text-padding': 160, 'symbol-avoid-edges': true },
      paint: { 'text-color': woodLine, 'text-halo-color': t.palette.bg, 'text-halo-width': 1.4 } },
    ];
  },
  legend: (): LegendItem[] => [
    { label: { ro: `padure cartata in OSM (verde, contur punctat: ${HOW_LABEL.hypothesis.ro})`, en: `wood mapped in OSM (green, dashed outline: ${HOW_LABEL.hypothesis.en})` }, color: WOOD, kind: 'fill' },
    { label: { ro: 'cerc = cât din orele de zi vântul bate dinspre cea mai apropiată pădure (aria după procent; vânt uniform = 12,5 %)', en: 'circle = how much of the daytime hours the wind blows from the nearest wood (area follows the share; an even wind = 12.5%)' }, color: WIND, kind: 'point' },
  ],
  rows: (features) => {
    const byId = new Map<string, Row>();
    for (const f of features) {
      if (f.layer.id !== 'od:miros-verde-cartier') continue;
      const p = f.properties as unknown as DistrictHypothesis;
      if (!byId.has(p.name)) byId.set(p.name, { id: p.name, name: p.name, wood: p.wood, dist_m: p.dist_m, from_to: p.from_to, downwind_pct: p.downwind_pct, ratio: p.ratio });
    }
    return [...byId.values()];
  },
  listView: (rows) => ({
    caption: { ro: 'Cartierele din zona vizibilă: cea mai apropiată pădure și cât din orele de zi bate vântul dinspre ea (ipoteză, nu măsurătoare)', en: 'Neighborhoods in view: the nearest wood and how much of the daytime the wind blows from it (a hypothesis, not a measurement)' },
    columns: [
      { key: 'name', label: { ro: 'Cartier', en: 'Neighborhood' } },
      { key: 'wood', label: { ro: 'Cea mai apropiata padure', en: 'Nearest wood' } },
      { key: 'dist_m', label: { ro: 'Distanta (m)', en: 'Distance (m)' }, format: 'number' },
      { key: 'from_to', label: { ro: 'Directia padurii', en: 'Direction of the wood' } },
      { key: 'downwind_pct', label: { ro: '% din orele de zi, vant dinspre padure', en: '% of daytime hours, wind from the wood' }, format: 'number' },
    ],
    rows: [...rows].sort((a, b) => Number(b.downwind_pct ?? -1) - Number(a.downwind_pct ?? -1)),
  }),
  stats: (rows): Stat[] => [
    { label: { ro: 'Cartiere cu o padure pe 3 km', en: 'Neighborhoods with a wood within 3 km' }, value: rows.filter((r) => r.downwind_pct != null).length },
    { label: { ro: 'Cartiere fără pădure pe 3 km (nimic spus)', en: 'Neighborhoods with no wood within 3 km (nothing said)' }, value: rows.filter((r) => r.downwind_pct == null).length },
  ],
  story: (s, p, lang) => lang === 'ro'
    ? `${p.name.ro}: ${s[0].value} cartiere cu o pădure pe 3 km, ipoteză după vântul real; ${s[1].value} fără pădure în rază, despre care harta nu spune nimic.`
    : `${p.name.en}: ${s[0].value} neighbourhoods have a wood within 3 km, a hypothesis after the real wind; ${s[1].value} have none in range, and the map says nothing about them.`,
};

export default mirosVerde;
