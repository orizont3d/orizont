// The census against the model: the 2021 census on Eurostat's 1 km grid beside the GHS-POP model the global maps use,
// each cell coloured by the model's gap (blue where the model has too few people, red where it has too many, grey
// where fewer than 100 people were counted). The inspector's charts come from the manifest: the gap on every cell of
// at least 100 people (diverging bars) and, where the place has it, the official population 2011 and 2021 (a slope).
// Pipeline: pipeline/sources/census_grid.py.
import type { LegendItem, OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';

import { NONE, OVER, UNDER } from '../../apps/viewer/src/core/gap-colours.ts';
export { NONE, OVER, UNDER };

const recensamant: OdModule = {
  id: 'recensamant',
  engine: 'g1-data',
  title: { ro: 'Recensamant fata de model', en: 'Census against the model' },
  question: { ro: 'Unde gresesc hartile globale de populatie?', en: 'Where do the global population maps go wrong?' },
  appliesTo: ['oras', 'comuna', 'zona'],
  requires: ['census-grid'],
  credits: () => ['eurostat-census', 'ghsl-pop'],
  limits: {
    ro: 'Recensământul 2021 pe grila de 1 km a Eurostat (măsurat) și modelul GHS-POP 2025 (estimat) adunat pe aceleași celule. Două momente diferite (2021, 2025) și o grilă grosieră: diferența arată unde modelul pierde un cartier nou sau pune oameni unde nu sunt, nu o eroare exactă pe stradă.',
    en: 'The 2021 census on Eurostat\'s 1 km grid (measured) and the GHS-POP 2025 model (estimated) summed on the same cells. Two moments (2021, 2025) and a coarse grid: the gap shows where the model misses a new neighborhood or puts people where there are none, not an exact error by street.',
  },
  layers: (t) => [
    { id: 'recensamant', type: 'fill', source: 'census-grid',
      paint: { 'fill-color': ['case', ['any', ['==', ['get', 'gap_pct'], null], ['<', ['coalesce', ['get', 'census'], 0], 100]], NONE, ['interpolate', ['linear'], ['get', 'gap_pct'], -80, UNDER, 0, t.palette.bg, 80, OVER]] as never, 'fill-opacity': 0.6 } },
    { id: 'recensamant-contur', type: 'line', source: 'census-grid', paint: { 'line-color': t.ui?.['border-strong'] ?? t.palette.ink, 'line-width': 0.6, 'line-opacity': 0.6 } },
  ],
  legend: (): LegendItem[] => [
    { label: { ro: 'modelul pune prea putini oameni', en: 'the model puts too few people' }, color: UNDER, kind: 'fill' },
    { label: { ro: 'modelul pune prea multi oameni', en: 'the model puts too many people' }, color: OVER, kind: 'fill' },
    { label: { ro: 'sub 100 de locuitori la recensământ', en: 'under 100 people at the census' }, color: NONE, kind: 'fill' },
  ],
  rows: (features) => {
    const by = new Map<string, Row>();
    for (const f of features) {
      if (!f.layer.id.startsWith('od:recensamant')) continue;
      const p = f.properties as Record<string, string | number | null>;
      by.set(String(p.id), { id: String(p.id), census: p.census ?? null, model: p.model ?? null, gap_pct: p.gap_pct ?? null });
    }
    return [...by.values()];
  },
  listView: (rows) => ({
    caption: { ro: 'Celulele de 1 km din zona vizibila', en: 'The 1 km cells in view' },
    columns: [
      { key: 'census', label: { ro: 'Recensamant 2021', en: 'Census 2021' }, format: 'number' },
      { key: 'model', label: { ro: 'Model GHS-POP', en: 'GHS-POP model' }, format: 'number' },
      { key: 'gap_pct', label: { ro: 'Diferenta (%)', en: 'Gap (%)' }, format: 'number' },
    ],
    rows: [...rows].sort((a, b) => Number(b.census ?? 0) - Number(a.census ?? 0)),
  }),
  stats: (rows): Stat[] => {
    const census = rows.reduce((s, r) => s + Number(r.census ?? 0), 0), model = rows.reduce((s, r) => s + Number(r.model ?? 0), 0);
    return [
      { label: { ro: 'Oameni la recensamant, in zona vizibila', en: 'People at the census, in view' }, value: census },
      { label: { ro: 'Oameni după model, pe aceleași celule', en: 'People by the model, on the same cells' }, value: Math.round(model) },
    ];
  },
  story: (s, p, lang) => lang === 'ro'
    ? `${p.name.ro}, in zona vizibila: recensamantul numara ${Number(s[0].value).toLocaleString('ro-RO')} de oameni, modelul ${Number(s[1].value).toLocaleString('ro-RO')}.`
    : `${p.name.en}, in view: the census counts ${Number(s[0].value).toLocaleString('en-US')} people, the model ${Number(s[1].value).toLocaleString('en-US')}.`,
};

export default recensamant;
