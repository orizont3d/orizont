// "the money on the map, Cluj-Napoca and its neighbors". Every UAT that shares a border with Cluj-Napoca (graf-uat,
// ANCPI polygons, CC BY 4.0) colored by what its town hall spent on budget code 67.05.03 (parks, public gardens, green
// zones, sports and leisure grounds), per resident a year, 2022 to 2025 averaged over the years with data
// (pipeline/sources/budget_transparenta.py run_neighbors); a circle on each UAT for the total, in million lei a year.
// A UAT with no line on the code in any year is drawn light gray: "no spending reported on this code", never a 0. The
// classes are natural breaks set on round numbers by the pipeline; the legend reads them from the manifest.
import type { LegendItem, OdModule, Row } from '../../apps/viewer/src/core/module.ts';
import { KIT_GREEN_DARK, KIT_OTHER_DARK, KIT_RAMP } from '../../apps/viewer/src/core/kit-colors.ts';
import { budgetRadiusExpr } from '../../apps/viewer/src/core/budget-radius.ts';

export const NO_DATA = '#d5d8dd';

const m: OdModule = {
  id: 'bani-vecini',
  engine: 'g5-people',
  title: { ro: 'Banii pe parcuri, Cluj-Napoca și vecinii', en: 'Parks spending, Cluj-Napoca and its neighbors' },
  question: { ro: 'Cât cheltuie pe parcuri și zone verzi primăriile din jurul Clujului, pe locuitor?', en: 'How much do the town halls around Cluj-Napoca spend on parks and green areas, per resident?' },
  appliesTo: ['oras'],
  requires: ['budget-neighbors', 'budget-neighbors-points'],
  credits: () => ['transparenta', 'uat-borders'],
  certainty: 'likely',
  limits: {
    ro: 'Execuția bugetară (plăți efectuate) pe codul 67.05.03, media 2022-2025 pe anii cu date; populația de la recensământul din 2021. Codul include și lucrările de capital, deci un singur an poate urca media. Gri: nicio cheltuială raportată pe acest cod (alte coduri pot acoperi parcuri).',
    en: 'Budget execution (payments made) on code 67.05.03, the 2022 to 2025 average over the years with data; population of the 2021 census. The code includes capital works, so a single year can lift the average. Gray: no spending reported on this code (other codes may cover parks).',
  },
  layers: (t) => [
    { id: 'bani-vecini-fill', type: 'fill', source: 'budget-neighbors',
      paint: { 'fill-color': ['match', ['coalesce', ['get', 'cls'], -1], 0, KIT_RAMP[0], 1, KIT_RAMP[1], 2, KIT_RAMP[2], 3, KIT_RAMP[3], NO_DATA] as never, 'fill-opacity': 0.85 } },
    // two outline layers: a dash pattern cannot follow a feature's property, so the gray UATs (no spending reported) get their own dashed line
    { id: 'bani-vecini-contur', type: 'line', source: 'budget-neighbors', filter: ['!', ['get', 'no_data']] as never,
      paint: { 'line-color': KIT_GREEN_DARK, 'line-width': ['case', ['get', 'is_place'], 2, 1.2] as never } },
    { id: 'bani-vecini-contur-gol', type: 'line', source: 'budget-neighbors', filter: ['get', 'no_data'] as never,
      paint: { 'line-color': KIT_OTHER_DARK, 'line-width': 1.2, 'line-dasharray': [2, 2] } },
    // An opaque white fill and a near-black edge
    { id: 'bani-vecini-cerc', type: 'circle', source: 'budget-neighbors-points', filter: ['!', ['get', 'no_data']] as never,
      layout: { 'circle-sort-key': ['-', 0, ['get', 'mean_lei_m']] as never },
      paint: { 'circle-radius': budgetRadiusExpr() as never, 'circle-color': '#ffffff', 'circle-opacity': 0.92, 'circle-stroke-color': '#14181c', 'circle-stroke-width': 2 } },
    // One label per UAT, the name in bold and under it the lei per resident a year (with the years of
    // spending, of four, where some are missing; "(0/4)" where none), below the circle; dark text on a white halo (over 4.5:1 on every class)
    { id: 'bani-vecini-nume', type: 'symbol', source: 'budget-neighbors-points',
      layout: {
        'text-field': ['format', ['get', 'name'], { 'font-scale': 1.0, 'text-font': ['literal', ['Noto Sans Bold']] }, '\n', {}, ['get', 'value_line'], { 'font-scale': 0.85 }] as never,
        'text-font': t.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 15, 'text-variable-anchor': ['top'] as never,
        'text-radial-offset': ['+', 0.5, ['/', ['coalesce', budgetRadiusExpr(), 0], 15]] as never,
        'text-allow-overlap': true, 'text-ignore-placement': true, 'text-justify': 'center',
      },
      paint: { 'text-color': '#14181c', 'text-halo-color': '#ffffff', 'text-halo-width': 2, 'text-halo-blur': 0.3 } },
  ],
  // the labels name the manifest's breaks (core/step-legend.ts fills {layer.key}); the swatches are the layer's own colors
  legend: (): LegendItem[] => [
    { label: { ro: '{budget_neighbors.b3} lei sau mai mult', en: '{budget_neighbors.b3} lei or more' }, color: KIT_RAMP[3], kind: 'fill' },
    { label: { ro: 'de la {budget_neighbors.b2} la {budget_neighbors.b3} lei', en: '{budget_neighbors.b2} to {budget_neighbors.b3} lei' }, color: KIT_RAMP[2], kind: 'fill' },
    { label: { ro: 'de la {budget_neighbors.b1} la {budget_neighbors.b2} lei', en: '{budget_neighbors.b1} to {budget_neighbors.b2} lei' }, color: KIT_RAMP[1], kind: 'fill' },
    { label: { ro: 'sub {budget_neighbors.b1} lei', en: 'under {budget_neighbors.b1} lei' }, color: KIT_RAMP[0], kind: 'fill' },
    { label: { ro: 'nicio cheltuiala raportata pe acest cod', en: 'no spending reported on this code' }, color: NO_DATA, kind: 'fill' },
  ],
  rows: (features) => {
    const seen = new Map<string, Row>();
    for (const f of features) {
      if (f.layer.id !== 'od:bani-vecini-fill') continue;
      const p = f.properties as Record<string, string | number | null>;
      if (!seen.has(String(p.siruta))) seen.set(String(p.siruta), { id: String(p.siruta), name: p.name ?? null, mean_per_resident: p.mean_per_resident ?? null, mean_lei: p.mean_lei ?? null, years_with_data: p.years_with_data ?? null, capital_pct: p.capital_pct ?? null, population: p.population ?? null });
    }
    return [...seen.values()];
  },
  listView: (rows) => ({
    caption: { ro: 'Cheltuielile pe parcuri ale UAT-urilor din zona vizibila', en: 'Parks spending of the UATs in view' },
    columns: [
      { key: 'name', label: { ro: 'UAT', en: 'UAT' } },
      { key: 'mean_per_resident', label: { ro: 'Lei pe locuitor pe an', en: 'Lei per resident a year' }, format: 'number' },
      { key: 'mean_lei', label: { ro: 'Lei pe an', en: 'Lei a year' }, format: 'number' },
      { key: 'years_with_data', label: { ro: 'Ani cu date (din 4)', en: 'Years with data (of 4)' }, format: 'number' },
      { key: 'capital_pct', label: { ro: 'Lucrari de capital, %', en: 'Capital works, %' }, format: 'number' },
      { key: 'population', label: { ro: 'Populatia (2021)', en: 'Population (2021)' }, format: 'number' },
    ],
    rows: [...rows].sort((a, b) => Number(b.mean_per_resident ?? -1) - Number(a.mean_per_resident ?? -1)),
  }),
  stats: () => [],
  story: (_s, p, lang) => (lang === 'ro' ? `${p.name.ro} și vecinii: cheltuielile pe parcuri și zone verzi, pe locuitor.` : `${p.name.en} and its neighbors: spending on parks and green areas, per resident.`),
};

export default m;
