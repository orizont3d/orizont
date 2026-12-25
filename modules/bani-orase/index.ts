// "a comparison on the map of Romania with the other big cities". Romania's 20 largest municipalities by the API's
// population (2021 census; the list chosen by the pipeline, not typed) and Bucharest (its city hall and six sectors
// summed, one city) on budget code 67.05.03 (parks, public gardens, green zones, sports and leisure grounds), 2022 to
// 2025 averaged over the years with data (pipeline/sources/budget_transparenta.py run_cities): a circle per city whose
// AREA is the yearly amount (core/budget-radius.ts, the neighbors' own scale, so Cluj-Napoca's circle keeps its size
// from the neighbors' map), colored by the lei per resident a year in the neighbors' classes (the breaks read from the
// manifest). Under 25 lei a year the city most likely reports its parks on another code or through a company: gray,
// never "spends nothing". Florești (the neighbors' step) stays as a small reference point. "Where it went" empties the
// fills (core/circle-empty.ts).
import type { LegendItem, OdModule, Row } from '../../apps/viewer/src/core/module.ts';
import { KIT_GREEN_DARK, KIT_OTHER_DARK, KIT_RAMP } from '../../apps/viewer/src/core/kit-colors.ts';
import { perResidentRadiusExpr } from '../../apps/viewer/src/core/budget-radius.ts';

export const LOW_CODE = '#c9ccd1';
const INK = '#14181c';
const lang = (): 'en' | 'ro' => (typeof document !== 'undefined' && document.documentElement.lang === 'ro' ? 'ro' : 'en');
/** The fill of a city's circle: the gray class first, then the neighbors' ramp by class. */
/** The outline: Cluj-Napoca near black, the gray class dark gray, the rest the kit's dark green; `warm` mixes each toward the warm accent
 *  by `k` (0..1, "Where it went": what is not on the map). */
export function mixHex(a: string, b: string, k: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), x = p(a), y = p(b);
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * Math.max(0, Math.min(1, k))).toString(16).padStart(2, '0')).join('')}`;
}
export const strokeExpr = (warm: { color: string; k: number } | null = null) => { const c = (base: string) => (warm ? mixHex(base, warm.color, warm.k) : base); return ['case', ['get', 'is_place'], c(INK), ['get', 'gray'], c(KIT_OTHER_DARK), c(KIT_GREEN_DARK)]; };
export const fillExpr = () => ['case', ['get', 'gray'], LOW_CODE, ['match', ['coalesce', ['get', 'cls'], -1], 0, KIT_RAMP[0], 1, KIT_RAMP[1], 2, KIT_RAMP[2], 3, KIT_RAMP[3], LOW_CODE]];

const m: OdModule = {
  id: 'bani-orase',
  engine: 'g5-people',
  title: { ro: 'Banii pe parcuri, marile orașe ale României', en: "Parks spending, Romania's largest cities" },
  question: { ro: 'Cât raportează marile orașe că cheltuie pe parcuri și zone verzi, pe locuitor?', en: "How much do Romania's largest cities report spending on parks and green areas, per resident?" },
  appliesTo: ['oras'],
  requires: ['budget-cities'],
  credits: () => ['transparenta', 'uat-borders'],
  certainty: 'likely',
  limits: {
    ro: 'Execuția bugetară (plăți efectuate) pe codul 67.05.03, media 2022-2025 pe anii cu date; populația de la recensământul din 2021. Doar acest cod: orașele care întrețin parcurile prin societăți ale primăriei sau prin alte instituții raportează aici mai puțin. Bucureștiul este primăria municipiului plus cele șase sectoare. Orașele: Bucureștiul și cele mai mari 20 de municipii după populație (recensământul din 2021).',
    en: 'Budget execution (payments made) on code 67.05.03, the 2022 to 2025 average over the years with data; population of the 2021 census. This code only: cities that maintain parks through municipal companies or other bodies report less here. Bucharest is the city hall plus its six sectors. The cities: Bucharest and the 20 largest municipalities by population (2021 census).',
  },
  layers: (t) => [
    // the largest circles drawn first, the small ones on top; the fill empties on "Where it went" (map/circle-empty.ts), the outline stays
    { id: 'bani-orase-cerc', type: 'circle', source: 'budget-cities', filter: ['all', ['!', ['get', 'reference']], ['!=', ['get', 'mean_lei_m'], null]] as never,
      layout: { 'circle-sort-key': ['-', 0, ['get', 'mean_per_resident']] as never },
      paint: { 'circle-radius': perResidentRadiusExpr() as never, 'circle-color': fillExpr() as never, 'circle-opacity': 0.9,
        'circle-stroke-color': strokeExpr() as never,
        'circle-stroke-width': ['case', ['get', 'is_place'], 3, 1.4] as never } },
    // Florești, the neighbors' reference: a small white dot with a dark edge, its label to the west (it sits inside Cluj-Napoca's circle)
    { id: 'bani-orase-reper', type: 'circle', source: 'budget-cities', filter: ['get', 'reference'] as never,
      paint: { 'circle-radius': 4, 'circle-color': '#ffffff', 'circle-stroke-color': INK, 'circle-stroke-width': 1.5 } },
    { id: 'bani-orase-reper-nume', type: 'symbol', source: 'budget-cities', filter: ['get', 'reference'] as never,
      layout: { 'text-field': ['concat', ['get', 'name'], ' ', ['to-string', ['round', ['get', 'mean_per_resident']]]] as never,
        'text-font': t.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 13, 'text-anchor': 'right', 'text-offset': [-0.6, 0],
        'text-allow-overlap': true, 'text-ignore-placement': true },
      paint: { 'text-color': INK, 'text-halo-color': '#ffffff', 'text-halo-width': 2, 'text-halo-blur': 0.3 } },
    // the labels: the top three, Cluj-Napoca and Timișoara (the pipeline's `labeled`), the name in bold and the lei per resident a year under it
    { id: 'bani-orase-nume', type: 'symbol', source: 'budget-cities', filter: ['all', ['get', 'labeled'], ['!', ['get', 'reference']]] as never,
      layout: {
        'text-field': ['format', ['coalesce', ['get', lang() === 'ro' ? 'label_ro' : 'label_en'], ['get', lang() === 'ro' ? 'name' : 'name_en']], { 'font-scale': 1.0, 'text-font': ['literal', ['Noto Sans Bold']] }, '\n', {}, ['get', 'value_line'], { 'font-scale': 0.85 }] as never,
        'text-font': t.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 15, 'text-variable-anchor': ['top'] as never,
        'text-radial-offset': ['+', 0.5, ['/', ['coalesce', perResidentRadiusExpr(), 0], 15]] as never,
        'text-allow-overlap': true, 'text-ignore-placement': true, 'text-justify': 'center',
      },
      paint: { 'text-color': INK, 'text-halo-color': '#ffffff', 'text-halo-width': 2, 'text-halo-blur': 0.3 } },
  ],
  // the class labels name the manifest's breaks (the neighbors' own, core/step-legend.ts fills {layer.key}); the swatches are the layer's colors
  legend: (): LegendItem[] => [
    { label: { ro: '{budget_cities.b3} lei sau mai mult', en: '{budget_cities.b3} lei or more' }, color: KIT_RAMP[3], kind: 'point' },
    { label: { ro: 'de la {budget_cities.b2} la {budget_cities.b3} lei', en: '{budget_cities.b2} to {budget_cities.b3} lei' }, color: KIT_RAMP[2], kind: 'point' },
    { label: { ro: 'de la {budget_cities.b1} la {budget_cities.b2} lei', en: '{budget_cities.b1} to {budget_cities.b2} lei' }, color: KIT_RAMP[1], kind: 'point' },
    { label: { ro: 'sub {budget_cities.gray_below} lei: probabil raportat pe alt cod', en: 'under {budget_cities.gray_below} lei: probably reported on another code' }, color: LOW_CODE, kind: 'point' },
  ],
  rows: (features) => {
    const seen = new Map<string, Row>();
    for (const f of features) {
      if (f.layer.id !== 'od:bani-orase-cerc') continue;
      const p = f.properties as Record<string, string | number | null>;
      if (!seen.has(String(p.siruta))) seen.set(String(p.siruta), { id: String(p.siruta), name: p.name ?? null, name_en: p.name_en ?? null, rank: p.rank ?? null, mean_per_resident: p.mean_per_resident ?? null, mean_lei: p.mean_lei ?? null, years_with_data: p.years_with_data ?? null, population: p.population ?? null });
    }
    return [...seen.values()];
  },
  listView: (rows, lang) => ({
    caption: { ro: 'Cheltuielile pe parcuri ale marilor orașe din zona vizibilă', en: 'Parks spending of the largest cities in view' },
    columns: [
      { key: 'rank', label: { ro: 'Locul', en: 'Rank' }, format: 'number' },
      { key: 'label', label: { ro: 'Orașul', en: 'City' } },
      { key: 'mean_per_resident', label: { ro: 'Lei pe locuitor pe an', en: 'Lei per resident a year' }, format: 'number' },
      { key: 'mean_lei', label: { ro: 'Lei pe an', en: 'Lei a year' }, format: 'number' },
      { key: 'years_with_data', label: { ro: 'Ani cu date (din 4)', en: 'Years with data (of 4)' }, format: 'number' },
      { key: 'population', label: { ro: 'Populația (2021)', en: 'Population (2021)' }, format: 'number' },
    ],
    rows: [...rows].map((r) => ({ ...r, label: lang === 'ro' ? r.name : r.name_en })).sort((a, b) => Number((a as { rank?: unknown }).rank ?? 99) - Number((b as { rank?: unknown }).rank ?? 99)),
  }),
  stats: () => [],
  story: (_s, _p, lang) => (lang === 'ro' ? 'Marile orașe ale României: cheltuielile pe parcuri și zone verzi, pe locuitor.' : "Romania's largest cities: spending on parks and green areas, per resident."),
};

export default m;
