// Where the OFFICIAL hazard maps put the water. The Romanian Waters Administration's (ANAR) flood hazard maps for the
// Somes (Floods Directive, cycle II), three extents: a flood with a probability of 1 in 10, 1 in 100 and 1 in 1000 per
// year, the deepest water of each scenario in four depth classes. A SCENARIO of the map, never a prediction, never an
// event with a date. Without the data the module is not offered: nothing is drawn.
import type { OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';

type Rp = 10 | 100 | 1000;
export const RPS: Rp[] = [1000, 100, 10];   // drawn widest first, so each smaller extent sits on the larger
export const SAY: Record<Rp, { ro: string; en: string }> = {
  10: { ro: '1 la 10 ani', en: '1 in 10 years' },
  100: { ro: '1 la 100 de ani', en: '1 in 100 years' },
  1000: { ro: '1 la 1000 de ani', en: '1 in 1000 years' },
};
const PROB: Record<Rp, string> = { 10: '0.1', 100: '0.01', 1000: '0.001' };
// One sequential ramp (a single blue hue, lightness ordered, so it holds for every colour vision): the more often it floods, the stronger.
export const COLOR = {
  light: { 10: '#08306b', 100: '#2171b5', 1000: '#9ecae1' },
  dark: { 10: '#deebf7', 100: '#6baed6', 1000: '#2b5f8f' },
} as const;
const EDGE = { light: '#08306b', dark: '#deebf7' } as const;
const DEPTH = [
  { ro: 'sub 0,5 m', en: 'under 0.5 m' }, { ro: '0,5 - 1 m', en: '0.5 to 1 m' }, { ro: '1 - 2 m', en: '1 to 2 m' }, { ro: 'peste 2 m', en: 'over 2 m' },
  { ro: 'adancime nedata', en: 'depth not given' },
];
export const VERIFY = 'https://harticiclul2.inundatii.ro/';
const LABEL = (rp: Rp) => ({ ro: `harta oficiala de hazard, scenariul unei inundatii cu probabilitatea ${PROB[rp]} pe an, nu o prognoza`, en: `official hazard map, scenario of a flood with probability ${PROB[rp]} per year, not a prediction` });
const num = (v: unknown) => (typeof v === 'number' ? v : null);

const inundatiiOficiale: OdModule = {
  id: 'inundatii-oficiale',
  engine: 'g3-terrain',
  certainty: 'foreseeable',
  title: { ro: 'Unde ajunge apa, pe harta oficiala', en: 'Where the water reaches, on the official map' },
  question: { ro: 'Unde ajunge apa Someșului într-o inundație de 1 la 10, 1 la 100 sau 1 la 1000 de ani, după hărțile oficiale?', en: 'Where does the Somes reach in a flood of 1 in 10, 1 in 100 or 1 in 1000 years, on the official maps?' },
  appliesTo: ['oras'],
  requires: ['flood-anar'],
  credits: () => ['anar-hazard', 'anar-depth', 'osm'],
  notice: {
    ro: 'Harta oficială de hazard a ANAR (Directiva Inundații, ciclul II): un SCENARIU cu probabilitate pe an, nu o prognoză și nu o inundație cu dată. Valurile și reflexiile sunt un aspect; extinderea și clasele de adâncime sunt harta oficială. Verifică sursa: harticiclul2.inundatii.ro.',
    en: 'The official ANAR hazard map (Floods Directive, cycle II): a SCENARIO with a probability per year, not a forecast and not a flood with a date. The waves and reflections are a look; the extent and the depth classes are the official map. Verify the source: harticiclul2.inundatii.ro.',
  },
  limits: {
    ro: 'Doar ce modeleaza harta oficiala: Somesul, cu cate afluenti are modelati ANAR (daca un afluent lipseste, nu stim, nu desenam nimic). Adancimea e cea maxima a scenariului, pixel de 2 m, nu un nivel la un moment dat. Extinderile sunt CC BY 4.0 (ANAR Open Data); clasele de adancime vin din serviciul WCS, tot CC BY 4.0. Nu arata apa din ploaie in strazi (canalizarea).',
    en: 'Only what the official map models: the Somes, and the tributaries ANAR modeled (if one is missing we do not know, so nothing is drawn). The depth is the scenario\'s maximum on a 2 m pixel, not a level at a moment. The extents are CC BY 4.0 (ANAR Open Data); the depth classes come from the WCS, also CC BY 4.0. It does not show rain water in the streets (sewers).',
  },
  layers: (t) => [
    ...RPS.map((rp) => ({ id: `inundatii-oficiale-${rp}`, type: 'fill' as const, source: 'flood-anar', 'source-layer': 'flood-anar', filter: ['==', ['get', 'rp'], rp] as never, paint: { 'fill-color': COLOR[t.mode][rp], 'fill-opacity': rp === 1000 ? 0.55 : 0.6 } })),
    // The rising transparent water, one per scenario, invisible until a step's fx.officialFlood.rise
    // (map/official-flood.ts sets its opacity and its height on the clip's clock); the height of the official class.
    ...RPS.map((rp) => ({ id: `inundatii-oficiale-urcare-${rp}`, type: 'fill-extrusion' as const, source: 'flood-anar', 'source-layer': 'flood-anar', filter: ['==', ['get', 'rp'], rp] as never, paint: { 'fill-extrusion-color': COLOR[t.mode][rp], 'fill-extrusion-opacity': 0, 'fill-extrusion-height': 0, 'fill-extrusion-base': 0, 'fill-extrusion-vertical-gradient': false } })),
    ...RPS.map((rp) => ({ id: `inundatii-oficiale-margine-${rp}`, type: 'line' as const, source: 'flood-anar', 'source-layer': 'flood-anar', filter: ['==', ['get', 'rp'], rp] as never, paint: { 'line-color': EDGE[t.mode], 'line-width': rp === 10 ? 0.9 : 0.5, 'line-opacity': 0.55 } })),
  ],
  legend: (t) => [...RPS].reverse().map((rp) => ({ label: SAY[rp], color: COLOR[t.mode][rp], kind: 'fill' as const, layers: [`inundatii-oficiale-${rp}`] })),
  rows: (features) => {
    const out = new Map<string, Row>();
    for (const f of features) {
      if (!f.layer.id.startsWith('od:inundatii-oficiale-') || f.layer.id.includes('margine')) continue;
      const p = f.properties as Record<string, string | number | null>;
      const id = `${p.rp}-${p.band}`;
      if (!out.has(id)) out.set(id, { id, rp: num(p.rp), band: num(p.band), from_m: num(p.depth_from_m), to_m: num(p.depth_to_m), layer: String(p.layer ?? '') });
    }
    return [...out.values()];
  },
  listView: (rows, lang) => ({
    caption: {
      ro: 'Scenariile hartii oficiale in vedere, cu adancimea maxima pe clase (harta oficiala de hazard ANAR, nu o prognoza)',
      en: 'The official map\'s scenarios in view, with the maximum depth by class (ANAR official hazard map, not a prediction)',
    },
    columns: [
      { key: 'scenario', label: { ro: 'Scenariul', en: 'Scenario' } },
      { key: 'depth', label: { ro: 'Adancimea maxima', en: 'Maximum depth' } },
      { key: 'label', label: { ro: 'Ce este', en: 'What it is' } },
      { key: 'source', label: { ro: 'Strat sursa (de verificat)', en: 'Source layer (verify)' } },
    ],
    rows: [...rows].sort((a, b) => Number(a.rp) - Number(b.rp) || Number(a.band) - Number(b.band)).map((r) => ({
      id: r.id, scenario: SAY[Number(r.rp) as Rp]?.[lang ?? 'en'] ?? String(r.rp), depth: DEPTH[Number(r.band)]?.[lang ?? 'en'] ?? '',
      label: LABEL(Number(r.rp) as Rp)[lang ?? 'en'], source: `${r.layer} (${VERIFY})`,
    })),
  }),
  stats: (rows): Stat[] => {
    const seen = new Set(rows.map((r) => Number(r.rp)));
    const deepest = Math.max(-1, ...rows.filter((r) => Number(r.band) < 4).map((r) => Number(r.band)));
    return [
      { label: { ro: 'Scenarii oficiale in vedere', en: 'Official scenarios in view' }, value: rows.length ? seen.size : null },
      { label: { ro: 'Cea mai adanca clasa in vedere (m)', en: 'Deepest class in view (m)' }, value: deepest < 0 ? null : DEPTH[deepest].en },
    ];
  },
  headline: (total) => {
    const v = total.stats?.f100_buildings;
    return typeof v === 'number' ? { label: { ro: 'clădiri în extinderea "1 la 100 de ani" (harta oficială, scenariu, nu prognoză)', en: 'buildings in the "1 in 100 years" extent (official map, scenario, not a prediction)' }, value: v } : null;
  },
  story: (s, p, lang) => (s[0].value === null ? '' : lang === 'ro'
    ? `${p.name.ro}, harta oficiala de hazard la inundatii (ANAR): in vedere, ${s[0].value} scenarii (1 la 10, 1 la 100, 1 la 1000 de ani). Un scenariu cu probabilitate pe an, nu o prognoza.`
    : `${p.name.en}, the official flood hazard map (ANAR): ${s[0].value} scenarios in view (1 in 10, 1 in 100, 1 in 1000 years). A scenario with a probability per year, not a prediction.`),
};

export default inundatiiOficiale;
