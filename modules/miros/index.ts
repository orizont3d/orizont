import type { LegendItem, OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';
import type { Lang } from '../../apps/viewer/src/core/types.ts';
import { PROFILE } from '../../apps/viewer/src/core/profile.ts';

const FAMILIES: Record<string, { ro: string; en: string; color: string }> = {
  flowers: { ro: 'flori (primavara, inceput de vara)', en: 'flowers (spring, early summer)', color: '#CC79A7' },
  bread: { ro: 'paine, cuptoare', en: 'bread, ovens', color: '#E69F00' },
  malt: { ro: 'malț (fabrica de bere, până în 2010)', en: 'malt (the brewery, until 2010)', color: '#0072B2' },
  waste: { ro: 'gunoi (scenariu)', en: 'waste (scenario)', color: '#D55E00' },
};
const colour = ['match', ['get', 'family'], ...Object.entries(FAMILIES).flatMap(([k, v]) => [k, v.color]), '#8a8f98'];
// The commercial build keeps only the level A observations and shows the illustrative linden; the public one the
// other way round (the 4 linden observations are non-commercial).
const profileFilter = PROFILE === 'commercial' ? ['all', ['!=', ['get', 'tier'], 'B']] : ['all', ['!=', ['coalesce', ['get', 'profile'], ''], 'commercial']];

const miros: OdModule = {
  id: 'miros',
  engine: 'g4-environment',
  title: { ro: 'Mirosurile orasului', en: 'The smells of the city' },
  question: { ro: 'Unde miroase orașul și până unde îl duce vântul?', en: 'Where does the city smell, and how far does the wind carry it?' },
  appliesTo: ['oras'],
  requires: ['smells'],
  credits: () => ['gbif-a', 'osm'],
  certainty: 'likely',
  // What the model leaves out, what it starts from, how far it is from a measurement.
  simulation: {
    ro: ['Nu include relieful, clădirile, ploaia și chimia mirosului: inelele se întind doar după vânt.', 'Pornește de la sursele din date (GBIF, OpenStreetMap, fabrica istorică, depozitele) și de la vântul real al orei; raza primului inel și intensitatea (1-5) sunt estimate pe familie.', 'Nu există măsurători de miros cu care să o comparăm; la Pata Rât plângerile locuitorilor sunt singurul semn, nu o validare.'],
    en: ['It leaves out the terrain, the buildings, rain and the chemistry of smell: the rings stretch only with the wind.', 'It starts from the sources in the data (GBIF, OpenStreetMap, the historic brewery, the landfills) and the hour\'s real wind; the first ring\'s radius and the intensity (1-5) are estimated per family.', 'There are no smell measurements to compare it with; at Pata Rat the residents\' complaints are the only sign, not a validation.'],
  },
  limits: {
    ro: 'Inelele sunt un model după vântul real al orei, nu mirosuri măsurate; numărul de inele e intensitatea (1-5), o estimare. Florile sunt observații GBIF, cu lunile de înflorire generale ale speciei, nu observate la Cluj; datele publice păstrează doar înregistrările CC0 și CC BY. Teiul de pe profilul comercial e ilustrativ (aleile parcurilor mari). Fabrica Ursus e istorică (producția mutată în 2010). Pata Rât e un scenariu, cu plângerile citate, fără acuzații.',
    en: 'The rings are a model after the hour\'s real wind, not measured smells; the number of rings is the intensity (1-5), an estimate. The flowers are GBIF observations, with the species\' general flowering months, not observed in Cluj; the public data keeps only the records under CC0 or CC BY. The linden on the commercial profile is illustrative (the paths of the large parks). The Ursus brewery is historic (production moved in 2010). Pata Rat is a scenario, the complaints quoted, no accusation.',
  },
  layers: (t) => [
    { id: 'miros-alee', type: 'line', source: 'smells', filter: ['all', ['==', ['geometry-type'], 'LineString'], profileFilter] as never,
      paint: { 'line-color': FAMILIES.flowers.color, 'line-width': 1.4, 'line-opacity': 0.7, 'line-dasharray': [2, 2] } },
    { id: 'miros', type: 'circle', source: 'smells', filter: ['all', ['==', ['geometry-type'], 'Point'], profileFilter] as never,
      paint: {
        'circle-color': ['case', ['==', ['get', 'how'], 'historic'], 'rgba(0,0,0,0)', colour] as never,
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, ['+', 1.5, ['*', 0.6, ['get', 'intensity']]], 16, ['+', 3, ['*', 1.4, ['get', 'intensity']]]] as never,
        // The former brewery a ghost: an outline only, dotted by the rings around it.
        'circle-stroke-color': ['case', ['==', ['get', 'how'], 'historic'], FAMILIES.malt.color, t.mode === 'dark' ? t.palette.bg : (t.ui?.['text-primary'] ?? t.palette.ink)] as never,
        'circle-stroke-width': ['case', ['==', ['get', 'how'], 'historic'], 2.2, 1] as never,
      } },
    { id: 'miros-nume', type: 'symbol', source: 'smells', minzoom: 13, filter: ['all', ['==', ['geometry-type'], 'Point'], ['>=', ['get', 'intensity'], 4], profileFilter] as never,
      layout: { 'text-field': ['get', 'name_ro'] as never, 'text-font': t.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 11, 'text-offset': [0, 1.2], 'text-anchor': 'top', 'text-max-width': 10, 'text-optional': true },
      paint: { 'text-color': t.ui?.['text-primary'] ?? t.palette.ink, 'text-halo-color': t.palette.bg, 'text-halo-width': 1.4 } },
  ],
  legend: (t): LegendItem[] => [
    ...Object.values(FAMILIES).map((f) => ({ label: { ro: f.ro, en: f.en }, color: f.color, kind: 'point' as const })),
    { label: { ro: 'inele: unde îl duce vântul (modelat după vânt, nu măsurat); 1-5 inele = intensitatea', en: 'rings: where the wind carries it (modeled after the wind, not measured); 1-5 rings = intensity' }, color: t.ui?.['text-primary'] ?? t.palette.ink, kind: 'line' as const },
    { label: { ro: 'punctat: scenariu, istoric sau ilustrativ', en: 'dashed: a scenario, historic or illustrative' }, color: t.ui?.['text-secondary'] ?? t.palette.ink, kind: 'line' as const },
  ],
  rows: (features) => {
    const byId = new Map<string, Row>();
    for (const f of features) {
      if (f.layer.id !== 'od:miros') continue;
      const p = f.properties as Record<string, string | number | null>;
      if (!byId.has(String(p.id))) byId.set(String(p.id), { id: String(p.id), family: p.family ?? null, name: p.name_ro ?? null, name_en: p.name_en ?? null, intensity: p.intensity ?? null, how: p.how ?? null });
    }
    return [...byId.values()];
  },
  listView: (rows, lang: Lang) => ({
    caption: { ro: 'Sursele de miros din zona vizibila', en: 'Sources of smell in view' },
    columns: [{ key: 'label', label: { ro: 'Sursa', en: 'Source' } }, { key: 'familyLabel', label: { ro: 'Familia', en: 'Family' } }, { key: 'intensity', label: { ro: 'Intensitate (1-5)', en: 'Intensity (1-5)' } }, { key: 'how', label: { ro: 'Cum stim', en: 'How we know' } }],
    rows: rows.map((r) => ({ ...r, label: lang === 'ro' ? r.name : r.name_en, familyLabel: FAMILIES[String(r.family)]?.[lang] ?? String(r.family ?? '') }))
      .sort((a, b) => Number((b as Row).intensity) - Number((a as Row).intensity)),
  }),
  stats: (rows): Stat[] => [
    { label: { ro: 'Surse in zona vizibila', en: 'Sources in view' }, value: rows.length },
    ...Object.entries(FAMILIES).map(([k, f]) => ({ label: { ro: f.ro, en: f.en }, value: rows.filter((r) => r.family === k).length })),
  ],
  distribution: (rows, _t, lang) => Object.entries(FAMILIES).map(([k, f]) => ({ label: f[lang], value: rows.filter((r) => r.family === k).length, color: f.color })).filter((d) => d.value > 0),
  story: (s, p, lang) => (lang === 'ro' ? `${p.name.ro}: ${s[0].value} surse de miros in zona vizibila.` : `${p.name.en}: ${s[0].value} sources of smell in view.`),
};

export default miros;
