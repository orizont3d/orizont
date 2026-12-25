// The protected natural areas around the place (MMAP, the national official set, CC BY 4.0): national reserves and
// monuments filled, Natura 2000 sites outlined (habitats dashed green, birds dashed blue), named with their codes.
// The built hectares in or near them are in the manifest (pipeline/sources/protected_mmap.py).
import type { LegendItem, OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';
import type { Lang } from '../../apps/viewer/src/core/types.ts';

const KINDS: Record<string, { ro: string; en: string; color: string }> = {
  national: { ro: 'Rezervatie sau monument al naturii', en: 'Nature reserve or monument', color: '#2b9666' },
  sci: { ro: 'Natura 2000, habitate (SCI / SAC)', en: 'Natura 2000, habitats (SCI / SAC)', color: '#56c08a' },
  spa: { ro: 'Natura 2000, pasari (SPA)', en: 'Natura 2000, birds (SPA)', color: '#4c8fe0' },
};
const kindLabel = (k: unknown, lang: Lang) => KINDS[String(k)]?.[lang] ?? String(k ?? '');

const arii: OdModule = {
  id: 'arii-protejate',
  engine: 'g3-terrain',
  title: { ro: 'Arii naturale protejate', en: 'Protected natural areas' },
  question: { ro: 'Ce natură e protejată în oraș și în jurul lui?', en: 'What nature is protected in and around the city?' },
  appliesTo: ['oras', 'comuna', 'zona'],
  requires: ['protected'],
  credits: () => ['mmap-arii'],
  limits: {
    ro: 'Setul national al Ministerului Mediului (2025), simplificat la ~10 m: contururile sunt orientative, nu cadastrale. OSM nu e folosit (are doar 9 obiecte in zona).',
    en: 'The Ministry of Environment\'s national set (2025), simplified to ~10 m: the outlines are indicative, not cadastral. OSM is not used (it has only 9 objects here).',
  },
  layers: (t) => [
    { id: 'arii-protejate', type: 'fill', source: 'protected', filter: ['==', ['get', 'kind'], 'national'], paint: { 'fill-color': KINDS.national.color, 'fill-opacity': 0.28 } },
    { id: 'arii-protejate-n2k', type: 'line', source: 'protected', filter: ['!=', ['get', 'kind'], 'national'], paint: { 'line-color': ['match', ['get', 'kind'], 'spa', KINDS.spa.color, KINDS.sci.color] as never, 'line-width': 2, 'line-dasharray': [3, 2] } },
    { id: 'arii-protejate-contur', type: 'line', source: 'protected', filter: ['==', ['get', 'kind'], 'national'], paint: { 'line-color': KINDS.national.color, 'line-width': 1.5 } },
    { id: 'arii-protejate-nume', type: 'symbol', source: 'protected', minzoom: 10.5,
      layout: { 'text-field': ['concat', ['get', 'name'], '\n', ['get', 'code']] as never, 'text-font': t.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 11, 'text-max-width': 12, 'symbol-placement': 'point', 'text-optional': true },
      paint: { 'text-color': t.ui?.['text-primary'] ?? t.palette.ink, 'text-halo-color': t.palette.bg, 'text-halo-width': 1.4 } },
  ],
  legend: (): LegendItem[] => [
    { label: { ro: KINDS.national.ro, en: KINDS.national.en }, color: KINDS.national.color, kind: 'fill' },
    { label: { ro: KINDS.sci.ro, en: KINDS.sci.en }, color: KINDS.sci.color, kind: 'dashed' },
    { label: { ro: KINDS.spa.ro, en: KINDS.spa.en }, color: KINDS.spa.color, kind: 'dashed' },
  ],
  rows: (features) => {
    const by = new Map<string, Row>();
    for (const f of features) {
      if (!f.layer.id.startsWith('od:arii-protejate') || f.layer.id.endsWith('-nume')) continue;
      const p = f.properties as Record<string, string | number | null>;
      if (!by.has(String(p.code))) by.set(String(p.code), { id: String(p.code), code: p.code ?? null, name: p.name ?? null, kind: p.kind ?? null, ha: p.ha ?? null, in_place_ha: p.in_place_ha ?? null });
    }
    return [...by.values()];
  },
  listView: (rows, lang) => ({
    caption: { ro: 'Ariile protejate din zona vizibila', en: 'Protected areas in view' },
    columns: [
      { key: 'name', label: { ro: 'Nume', en: 'Name' } }, { key: 'code', label: { ro: 'Cod', en: 'Code' } }, { key: 'kindLabel', label: { ro: 'Tip', en: 'Kind' } },
      { key: 'ha', label: { ro: 'ha in total', en: 'ha in all' }, format: 'number' }, { key: 'in_place_ha', label: { ro: 'ha in oras', en: 'ha in the city' }, format: 'number' },
    ],
    rows: rows.map<Row>((r) => ({ ...r, kindLabel: kindLabel(r.kind, lang) })).sort((a, b) => Number(b.in_place_ha ?? 0) - Number(a.in_place_ha ?? 0) || String(a.name).localeCompare(String(b.name))),
  }),
  stats: (rows): Stat[] => [
    { label: { ro: 'Arii in zona vizibila', en: 'Areas in view' }, value: rows.length },
    { label: { ro: 'Din care intra in oras', en: 'Of which enter the city' }, value: rows.filter((r) => Number(r.in_place_ha ?? 0) > 0).length },
  ],
  story: (s, p, lang) => lang === 'ro'
    ? `${p.name.ro}: ${s[0].value} arii protejate în zona vizibilă, ${s[1].value} intră în oraș.`
    : `${p.name.en}: ${s[0].value} protected areas in view, ${s[1].value} enter the city.`,
};

export default arii;
