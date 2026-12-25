// A circle per neighborhood = the share of the season's daytime hours in which the real wind blows from the nearest
// deposit, against 12.5 % for an even wind. The wind is measured (reanalysis); the smell is assumed; nobody measured
// it. ETHICS: the layer names the DEPOSIT as the source, never people or a settlement; no label of a settlement; the
// residents of a neighborhood appear only as the most exposed (core/smell-green.ts, WASTE_BANNED).
import type { LegendItem, OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';
import { HOW_LABEL, type WasteHypothesis } from '../../apps/viewer/src/core/smell-green.ts';

const DEPOSIT = '#D55E00';   // the deposit: an assumed source
const SHARE = '#56B4E9';     // the neighborhood's wind share, as in miros-verde
const WIND = '#0072B2';      // the measured wind (the rose): the darker blue of the same family (Okabe-Ito)

export type WasteSeason = 'winter' | 'spring' | 'summer' | 'autumn';
export const SEASONS: Record<WasteSeason, { ro: string; en: string; slug: string }> = {
  winter: { ro: 'iarna', en: 'winter', slug: 'iarna' }, spring: { ro: 'primăvara', en: 'spring', slug: 'primavara' },
  summer: { ro: 'vara', en: 'summer', slug: 'vara' }, autumn: { ro: 'toamna', en: 'autumn', slug: 'toamna' },
};

/** The deposit and the wind. `season` null = the season the wind brings it to the city most (the layer's `waste_downwind_pct`, which the
 *  pipeline writes for `waste_best_season`); a season = that season's share per neighborhood (`waste_<season>_pct`) and its rose. One module
 *  per season (the four seasons in one frame), as the park walk has one per hexagon size. */
export function wasteWind(season: WasteSeason | null, best: WasteSeason = 'winter', opts: { rose?: boolean; id?: string } = {}): OdModule {
  const id = opts.id ?? (season ? `miros-depozit-${SEASONS[season].slug}` : 'miros-depozit');
  const PCT = season ? `waste_${season}_pct` : 'waste_downwind_pct', RATIO = season ? `waste_${season}_ratio` : 'waste_ratio', ROSE = season ?? best;


  return {
  id,
  engine: 'g4-environment',
  title: season ? { ro: `Depozitul de deșeuri și vântul, ${SEASONS[season].ro}`, en: `The waste deposit and the wind, in ${SEASONS[season].en}` } : { ro: 'Depozitul de deseuri si vantul, ca ipoteza', en: 'The waste deposit and the wind, as a hypothesis' },
  question: { ro: 'Vantul e masurat, mirosul e presupus: cat din timp bate vantul dinspre depozit spre fiecare cartier?', en: 'The wind is measured, the smell is assumed: how often does the wind blow from the deposit towards each neighborhood?' },
  appliesTo: ['oras'],
  requires: ['smell-green'],
  credits: () => ['osm', 'open-meteo'],
  certainty: 'hypothetical',
  simulation: {
    ro: ['Nu exista masuratori de miros: nimic de aici nu e o concentratie, o intensitate sau o distanta la care ajunge un miros.', 'Sursa e depozitul de deseuri cartat in OpenStreetMap (cel inchis si cel temporar); statutul lor e cel din numele din OSM, de verificat. Centrul de management integrat e cartat, dar fara pana: nimic nu spune ca e o sursa.', 'Cercul unui cartier arata cat din orele de zi ale sezonului vantul real bate dinspre cel mai apropiat depozit (la cel mult 6 km), in +-22,5 grade; la vant uniform ar fi 12,5 %.'],
    en: ['There are no smell measurements: nothing here is a concentration, an intensity or a distance a smell travels.', 'The source is the waste deposit mapped in OpenStreetMap (the closed one and the temporary one); their status is what the OSM names say, still to be checked. The integrated waste center is mapped but has no plume: nothing says it is a source.', 'A neighborhood\'s circle shows how much of the season\'s daytime hours the real wind blows from its nearest deposit (within 6 km), within +-22.5 degrees; with an even wind it would be 12.5%.'],
  },
  limits: {
    ro: 'Vantul e reanaliza ERA5 (Open-Meteo, ~30 km) intr-un singur punct, aprilie-iunie 2025, orele 8-20; relieful canalizeaza altfel vantul. Plangerile locuitorilor sunt un semn, nu o validare; Garda de Mediu a dat si alta explicatie. Pe profilul public vantul poarta eticheta "necomercial" (Open-Meteo, nivel B). Harta vorbeste despre depozit; locuitorii apar doar ca cei mai expusi, estimati (GHS-POP).',
    en: 'The wind is the ERA5 reanalysis (Open-Meteo, ~30 km) at one point, April to June 2025, hours 8 to 20; the relief channels the wind differently. Residents\' complaints are a sign, not a validation; the Environmental Guard gave another explanation too. On the public profile the wind carries the label "non-commercial" (Open-Meteo, level B). The map speaks of the deposit; residents appear only as the most exposed, estimated (GHS-POP).',
  },
  layers: (t) => {
    // A theme may give the data its own tokens (themes/manga: darker line variants for thin lines on paper)
    const tok = (t.layers ?? {}) as { data?: Record<string, { fill?: string; line?: string }> };
    const wasteLine = tok.data?.waste?.line ?? DEPOSIT;
    const shareLine = tok.data?.district?.line ?? '#0072B2', SHARE_FILL = SHARE;
    const all: unknown[] = [
    // The smell as contour lines around the source, stretched by the wind (pipeline iso_features);
    // their shape is the measured wind's directions, their size a sketch, never a distance a smell travels
    { id: `${id}-izo-arie`, type: 'fill', source: 'smell-green', filter: ['all', ['==', ['get', 'kind'], 'iso'], ['==', ['get', 'of'], 'waste'], ['==', ['get', 'season'], ROSE]] as never,
      paint: { 'fill-color': DEPOSIT, 'fill-opacity': 0.045 } },
    { id: `${id}-izo`, type: 'line', source: 'smell-green', filter: ['all', ['==', ['get', 'kind'], 'iso'], ['==', ['get', 'of'], 'waste'], ['==', ['get', 'season'], ROSE]] as never,
      paint: { 'line-color': wasteLine, 'line-width': 1.1, 'line-opacity': ['-', 0.95, ['*', 0.17, ['get', 'k']]] as never } },
    // The wind rose (pipeline rose_features, kind 'rose') stays in the data; on the map the moving wind and the
    // contour lines carry it, and a symbol with no legend row is not drawn (the legend shows what is drawn, all of it)
    // 19:07: the wind rose at the source (pipeline rose_features): a wedge points where the wind comes FROM, its area
    // follows the share of daytime hours; the dashed ring is an even wind (the rose's scale)
    { id: `${id}-roza-egal`, type: 'line', source: 'smell-green', filter: ['all', ['==', ['get', 'kind'], 'rose-even'], ['==', ['get', 'of'], 'waste'], ['==', ['get', 'season'], ROSE]] as never,
      paint: { 'line-color': t.ui?.['text-primary'] ?? t.palette.ink, 'line-opacity': 0.7, 'line-width': 1.2, 'line-dasharray': [2, 2] } },
    { id: `${id}-roza`, type: 'fill', source: 'smell-green', filter: ['all', ['==', ['get', 'kind'], 'rose'], ['==', ['get', 'of'], 'waste'], ['==', ['get', 'season'], ROSE]] as never,
      paint: { 'fill-color': WIND, 'fill-opacity': 0.78, 'fill-outline-color': t.palette.bg } },
    // A circle per neighborhood, its area by the share, its outline in the data's line color; the favored ones (a
    // third above an even wind) carry their name and share beside the circle
    { id: `${id}-cartier`, type: 'circle', source: 'smell-green', filter: ['all', ['==', ['get', 'kind'], 'district'], ['!=', ['get', PCT], null]] as never,
      paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, ['max', 2, ['*', 1.6, ['sqrt', ['get', PCT]]]], 13, ['max', 3, ['*', 3.4, ['sqrt', ['get', PCT]]]]] as never,
        'circle-color': SHARE_FILL, 'circle-opacity': ['case', ['>=', ['coalesce', ['get', RATIO], 0], 4 / 3], 0.6, 0.25] as never, 'circle-stroke-color': shareLine, 'circle-stroke-width': ['case', ['>=', ['coalesce', ['get', RATIO], 0], 4 / 3], 2, 0.8] as never } },
    { id: `${id}-cartier-nume`, type: 'symbol', source: 'smell-green', filter: ['all', ['==', ['get', 'kind'], 'district'], ['>=', ['coalesce', ['get', RATIO], 0], 4 / 3]] as never,
      layout: { 'text-field': ['concat', ['get', 'name'], ' ', ['to-string', ['round', ['get', PCT]]], '%'] as never, 'text-font': t.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 18,
        'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 1.7, 'text-justify': 'auto', 'text-max-width': 12, 'text-allow-overlap': false, 'text-optional': false },
      // the label in ink (the circle carries the color): the line color read too pale at this size on the paper
      paint: { 'text-color': t.ui?.['text-primary'] ?? t.palette.ink, 'text-halo-color': t.palette.bg, 'text-halo-width': 1.6 } },
    { id, type: 'circle', source: 'smell-green', filter: ['==', ['get', 'kind'], 'waste'] as never,
      paint: { 'circle-radius': 7, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': wasteLine, 'circle-stroke-width': 2.4 } },
    { id: `${id}-nume`, type: 'symbol', source: 'smell-green', minzoom: 10, filter: ['==', ['get', 'kind'], 'waste'] as never,
      layout: { 'text-field': ['get', 'name'] as never, 'text-font': t.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 11, 'text-offset': [0, 1.3], 'text-anchor': 'top', 'text-max-width': 10, 'text-optional': true },
      paint: { 'text-color': t.ui?.['text-primary'] ?? t.palette.ink, 'text-halo-color': t.palette.bg, 'text-halo-width': 1.4 } },
    ];
    return (opts.rose === false ? all.filter((l) => !/-roza(-egal)?$/.test((l as { id: string }).id)) : all) as never;
  },
  legend: (): LegendItem[] => [
    { label: { ro: 'linii de contur în jurul depozitului, întinse de vânt (schiță: forma urmează direcțiile vântului măsurat, mărimea e schematică, nu o distanță la care ajunge un miros)', en: 'contour lines around the deposit, stretched by the wind (a sketch: the shape follows the measured wind\'s directions, the size is schematic, not a distance a smell travels)' }, color: DEPOSIT, kind: 'line' },
    { label: { ro: 'cerc = cât din orele de zi bate vântul dinspre depozit spre cartier (aria după procent); numele și procentul la cartierele cu cel puțin o treime peste un vânt uniform', en: 'circle = how much of the daytime the wind blows from the deposit towards the neighborhood (area follows the share); the name and the share on the neighborhoods at least a third above an even wind' }, color: SHARE, kind: 'point' },
    { label: { ro: `depozit de deseuri cartat in OSM (contur ${DEPOSIT}; ${HOW_LABEL.hypothesis.ro})`, en: `waste deposit mapped in OSM (outline; ${HOW_LABEL.hypothesis.en})` }, color: DEPOSIT, kind: 'point' },
  ],
  rows: (features) => {
    const byId = new Map<string, Row>();
    for (const f of features) {
      if (f.layer.id !== `od:${id}-cartier`) continue;
      const p = f.properties as unknown as WasteHypothesis & Record<string, number | null>;
      if (!byId.has(p.name)) byId.set(p.name, { id: p.name, name: p.name, dist_m: p.waste_dist_m, from_to: p.waste_from_to, share: p[PCT] ?? null, residents: p.residents });
    }
    return [...byId.values()];
  },
  listView: (rows) => ({
    caption: { ro: 'Cartierele din zona vizibila: cat din orele de zi bate vantul dinspre depozit (ipoteza, nu masuratoare); locuitorii sunt estimati', en: 'Neighborhoods in view: how much of the daytime the wind blows from the deposit (a hypothesis, not a measurement); residents are estimated' },
    columns: [
      { key: 'name', label: { ro: 'Cartier', en: 'Neighborhood' } },
      { key: 'dist_m', label: { ro: 'Distanta pana la depozit (m)', en: 'Distance to the deposit (m)' }, format: 'number' },
      { key: 'from_to', label: { ro: 'Directia depozitului', en: 'Direction of the deposit' } },
      { key: 'share', label: { ro: '% din orele de zi, vant dinspre depozit', en: '% of daytime hours, wind from the deposit' }, format: 'number' },
      { key: 'residents', label: { ro: 'Locuitori (estimat)', en: 'Residents (estimated)' }, format: 'number' },
    ],
    rows: [...rows].sort((a, b) => Number(b.share ?? -1) - Number(a.share ?? -1)),
  }),
  stats: (rows): Stat[] => [
    { label: { ro: 'Cartiere cu un depozit pe 6 km', en: 'Neighborhoods with a deposit within 6 km' }, value: rows.filter((r) => r.share != null).length },
    { label: { ro: 'Cartiere fara depozit pe 6 km (nimic spus)', en: 'Neighborhoods with no deposit within 6 km (nothing said)' }, value: rows.filter((r) => r.share == null).length },
  ],
  story: (s, p, lang) => lang === 'ro'
    ? `${p.name.ro}: ${s[0].value} cartiere cu un depozit pe 6 km, ipoteza dupa vantul real; ${s[1].value} fara depozit in raza, despre care harta nu spune nimic.`
    : `${p.name.en}: ${s[0].value} neighborhoods have a deposit within 6 km, a hypothesis after the real wind; ${s[1].value} have none in range, and the map says nothing about them.`,
  };
}
