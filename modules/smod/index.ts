// The degree of urbanisation as the model draws it: the JRC GHS-SMOD 2025 1 km cells over the place, each in its
// class (30 urban centre, 23 / 22 / 21 urban cluster, 13 / 12 / 11 rural) and drawn by its three-way group, with
// the place's outline. The residents on each cell are the place's GHS-POP 2025 residents counted in it, so the
// shares of the manifest's `smod` entry (urban_cluster_pct ...) come from these very cells (the pipeline refuses to
// write them otherwise). A model, not Eurostat's official list. Pipeline: pipeline/sources/smod_ghsl.py.
import type { LegendItem, OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';

/** The groups' colours on the warm terrain (#efe3c8), measured in modules/smod/smod.test.ts: the cluster's
 *  terracotta and the centre's plum >= 3:1 at their fill opacity; the rural fill light, its outline >= 3:1; cluster and
 *  rural apart for the three colour vision deficiencies (orange against a cool blue-grey). */
export const COLOURS = {
  centre: '#4b2a66', centreLine: '#2e1840',
  cluster: '#a8471f', clusterLine: '#7d3313',
  rural: '#cddbe0', ruralLine: '#5b7f8c',
  water: '#b8d4e6',
};
export const OPACITY = { urban: 0.85, rural: 0.8 };

export const CLASS_NAMES: Record<number, { ro: string; en: string }> = {
  30: { ro: 'centru urban', en: 'urban center' },
  23: { ro: 'cluster urban dens', en: 'dense urban cluster' },
  22: { ro: 'cluster urban semidens', en: 'semi-dense urban cluster' },
  21: { ro: 'zona suburbana sau periurbana', en: 'suburban or peri-urban' },
  13: { ro: 'sat (cluster rural)', en: 'rural cluster' },
  12: { ro: 'rural, densitate mica', en: 'low density rural' },
  11: { ro: 'rural, densitate foarte mica', en: 'very low density rural' },
  10: { ro: 'apa', en: 'water' },
};
const GROUP_NAMES: Record<string, { ro: string; en: string }> = {
  centre: { ro: 'centru urban', en: 'urban center' },
  cluster: { ro: 'cluster urban', en: 'urban cluster' },
  rural: { ro: 'rural', en: 'rural' },
  water: { ro: 'apa', en: 'water' },
};
// The pipeline writes the groups as urban_centre / urban_cluster / rural / water.
const GROUP_OF: Record<string, string> = { urban_centre: 'centre', urban_cluster: 'cluster', rural: 'rural', water: 'water' };
const byGroup = (centre: string, cluster: string, rural: string, water: string) =>
  ['match', ['get', 'group'], 'urban_centre', centre, 'urban_cluster', cluster, 'rural', rural, water] as never;
const CELLS = ['!=', ['get', 'kind'], 'outline'] as never;

const smod: OdModule = {
  id: 'smod',
  engine: 'g5-people',
  title: { ro: 'Gradul de urbanizare (model)', en: 'Degree of urbanisation (model)' },
  question: { ro: 'Cât de urban e locul, după modelul european?', en: 'How urban is the place, by the European model?' },
  appliesTo: ['oras', 'comuna', 'zona'],
  requires: ['smod'],
  credits: () => ['degurba-model'],
  certainty: 'likely',
  notice: {
    ro: 'Un model (JRC GHS-SMOD 2025, metoda DEGURBA pe celule de 1 km), nu lista oficială Eurostat și nu statutul legal de comună sau oraș.',
    en: "A model (JRC GHS-SMOD 2025, the DEGURBA method on 1 km cells), not Eurostat's official list and not the legal status of commune or town.",
  },
  limits: {
    ro: 'Clasele vin din populatia modelata (GHS-POP 2025, 100 m): fiecare locuitor modelat al comunei ia clasa kilometrului patrat in care cade. Un model pe un model; celulele de 1 km trec peste hotarul comunei.',
    en: 'The classes come from the modeled population (GHS-POP 2025, 100 m): each modeled resident of the commune takes the class of the square kilometer it falls in. A model of a model; the 1 km cells straddle the commune\'s boundary.',
  },
  layers: (t) => [
    { id: 'smod', type: 'fill', source: 'smod', filter: CELLS,
      metadata: { 'od:under-roads': true },
      paint: {
        'fill-color': byGroup(COLOURS.centre, COLOURS.cluster, COLOURS.rural, COLOURS.water),
        'fill-opacity': ['match', ['get', 'group'], 'rural', OPACITY.rural, 'water', OPACITY.rural, OPACITY.urban] as never,
        'fill-outline-color': 'rgba(0,0,0,0)',
      } },
    { id: 'smod-contur', type: 'line', source: 'smod', filter: CELLS,
      paint: { 'line-color': byGroup(COLOURS.centreLine, COLOURS.clusterLine, COLOURS.ruralLine, COLOURS.ruralLine), 'line-width': 0.9 } },
    { id: 'smod-hotar', type: 'line', source: 'smod', filter: ['==', ['get', 'kind'], 'outline'] as never,
      paint: { 'line-color': t.ui?.['text-primary'] ?? t.palette.ink, 'line-width': 2.2 } },
  ],
  legend: (t): LegendItem[] => [
    { label: { ro: 'centru urban (model, JRC GHS-SMOD)', en: 'urban center (model, JRC GHS-SMOD)' }, color: COLOURS.centre, kind: 'fill' },
    { label: { ro: 'cluster urban (model, JRC GHS-SMOD)', en: 'urban cluster (model, JRC GHS-SMOD)' }, color: COLOURS.cluster, kind: 'fill' },
    { label: { ro: 'rural (model, JRC GHS-SMOD)', en: 'rural (model, JRC GHS-SMOD)' }, color: COLOURS.rural, kind: 'fill' },
    { label: { ro: 'hotarul comunei', en: 'the commune\'s boundary' }, color: t.ui?.['text-primary'] ?? t.palette.ink, kind: 'line' },
  ],
  rows: (features) => {
    const by = new Map<string, Row>();
    for (const f of features) {
      if (!f.layer.id.startsWith('od:smod')) continue;
      const p = f.properties as Record<string, string | number | boolean | null>;
      if (p.kind === 'outline' || p.id == null) continue;
      by.set(String(p.id), { id: String(p.id), smod: Number(p.smod), group: GROUP_OF[String(p.group)] ?? null, residents: Number(p.residents ?? 0), in_place: p.in_place === true || p.in_place === 'true' ? 1 : 0 });
    }
    return [...by.values()];
  },
  listView: (rows, lang) => ({
    caption: { ro: 'Celulele de 1 km din zona vizibila (model JRC GHS-SMOD 2025)', en: 'The 1 km cells in view (JRC GHS-SMOD 2025 model)' },
    columns: [
      { key: 'group_label', label: { ro: 'Grup', en: 'Group' } },
      { key: 'class_label', label: { ro: 'Clasa (cod)', en: 'Class (code)' } },
      { key: 'residents', label: { ro: 'Locuitori ai comunei (model)', en: 'The commune\'s residents (model)' }, format: 'number' },
    ],
    rows: [...rows].sort((a, b) => Number(b.residents ?? 0) - Number(a.residents ?? 0)).map((r) => ({
      ...r,
      residents: Math.round(Number(r.residents ?? 0)),
      group_label: GROUP_NAMES[String(r.group)]?.[lang] ?? '',
      class_label: `${CLASS_NAMES[Number(r.smod)]?.[lang] ?? ''} (${r.smod})`,
    })),
  }),
  headline: (total) => {
    const v = total.stats?.urban_cluster_pct;
    return typeof v === 'number' ? { label: { ro: 'din oamenii comunei, in cluster urban (model)', en: 'of the commune\'s people, in an urban cluster (model)' }, value: v, unit: '%' } : null;
  },
  distribution: (rows, _t, lang) => (['centre', 'cluster', 'rural'] as const).map((g) => ({
    label: GROUP_NAMES[g][lang],
    value: Math.round(rows.filter((r) => r.group === g).reduce((s, r) => s + Number(r.residents ?? 0), 0)),
    color: COLOURS[g],
  })),
  stats: (rows): Stat[] => {
    const sum = (g: string) => rows.filter((r) => r.group === g).reduce((s, r) => s + Number(r.residents ?? 0), 0);
    const all = sum('centre') + sum('cluster') + sum('rural');
    return [
      { label: { ro: 'Locuitori ai comunei pe celulele din zona vizibila (model)', en: 'The commune\'s residents on the cells in view (model)' }, value: Math.round(all) },
      { label: { ro: 'Dintre ei, in cluster urban', en: 'Of them, in an urban cluster' }, value: all ? Math.round(1000 * sum('cluster') / all) / 10 : 0, unit: '%' },
    ];
  },
  story: (s, p, lang) => lang === 'ro'
    ? `${p.name.ro}, în zona vizibilă: ${s[1].value}% din ${Number(s[0].value).toLocaleString('ro-RO')} de locuitori modelați trăiesc într-un cluster urban, după modelul JRC GHS-SMOD.`
    : `${p.name.en}, in view: ${s[1].value}% of ${Number(s[0].value).toLocaleString('en-US')} modeled residents live in an urban cluster, by the JRC GHS-SMOD model.`,
};

export default smod;
