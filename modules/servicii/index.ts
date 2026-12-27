import type { LegendItem, OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';
import type { Lang, Theme } from '../../apps/viewer/src/core/types.ts';
import { fxOf } from '../../apps/viewer/src/core/fx.ts';
import { heatColor, scaleCurve } from '../../apps/viewer/src/core/heat.ts';
import { donutImageExpr } from '../../apps/viewer/src/core/donut.ts';

const GROUPS: Record<string, { ro: string; en: string; color: string }> = {
  food: { ro: 'Mâncare și băutură', en: 'Food and drink', color: '#f2994a' },
  market: { ro: 'Piețe', en: 'Markets', color: '#e8c547' },
  shop: { ro: 'Magazine', en: 'Shops', color: '#4a90d9' },
  health: { ro: 'Sănătate', en: 'Health', color: '#e5484d' },
  education: { ro: 'Educație', en: 'Education', color: '#9860f0' },
  culture: { ro: 'Cultură și cult', en: 'Culture and worship', color: '#c2477a' },
  sport: { ro: 'Sport și recreere', en: 'Sport and leisure', color: '#38c078' },
  public: { ro: 'Servicii publice', en: 'Public services', color: '#8a8f98' },
};
const KEYS = Object.keys(GROUPS);
// The group with the most points in a cluster (the pipeline sums one field per group into each cluster).
const dominant = KEYS.slice(0, -1).reduceRight<unknown>((rest, k) => ['case', ['>=', ['coalesce', ['get', k], 0], ['max', ...KEYS.filter((o) => o !== k).map((o) => ['coalesce', ['get', o], 0])]], k, rest], KEYS[KEYS.length - 1]);

// The knots: where the services gather counted on the ground (HDBSCAN, pipeline/sources/service_knots.py), a faint
// fill in the kind over-represented in it against the city (the location quotient, `lead`; the most numerous kind
// would be shops almost everywhere), its outline (dashed when the knot does not hold as the threshold changes) and
// "Name · n". Hovering an outline, its bar or its row lights all three (feature-state `hover`).
const knotLayers = (): ReturnType<OdModule['layers']> => {
  const main = ['match', ['coalesce', ['get', 'lead'], ['get', 'dominant']], ...KEYS.flatMap((k) => [k, GROUPS[k].color]), '#8a8f98'] as never;
  const lit = ['boolean', ['feature-state', 'hover'], false];
  return [
    { id: 'servicii-noduri', type: 'fill', source: 'knots', paint: { 'fill-color': main, 'fill-opacity': ['case', lit, 0.3, 0.12] as never } },
    { id: 'servicii-noduri-linie', type: 'line', source: 'knots', filter: ['==', ['get', 'stable'], true], paint: { 'line-color': main, 'line-width': ['case', lit, 3, 1.5] as never } },
    { id: 'servicii-noduri-nestabil', type: 'line', source: 'knots', filter: ['!=', ['get', 'stable'], true], paint: { 'line-color': main, 'line-width': ['case', lit, 3, 1.2] as never, 'line-dasharray': [2, 2] } },
  ];
};
const knotLabels = (t: Theme): ReturnType<OdModule['layers']> => [
  {
    id: 'servicii-noduri-nume', type: 'symbol', source: 'knots', minzoom: 11.5,
    layout: {
      'text-field': ['concat', ['get', 'name'], ' · ', ['to-string', ['get', 'n']]] as never, 'text-font': t.fonts?.labels ?? ['Noto Sans Regular'],
      'text-size': ['interpolate', ['linear'], ['get', 'n'], 30, 10, 300, 12, 1000, 14] as never, 'symbol-sort-key': ['-', 0, ['get', 'n']] as never, 'text-max-width': 9,
    },
    paint: { 'text-color': t.ui?.['text-primary'] ?? t.palette.ink, 'text-halo-color': t.palette.bg, 'text-halo-width': 1.4 },
  },
];

// The older look (fx.heat.services = 'glow'): lit zones tinted by their dominant kind.
const glowLayers = (t: Theme): ReturnType<OdModule['layers']> => [
  {
    // Lit zones instead of cluster bubbles: the glow is the count, and it fades into the points as you zoom in.
    id: 'servicii-zone', type: 'heatmap', source: 'pois', 'source-layer': 'pois', maxzoom: 16,
    paint: {
      'heatmap-weight': ['coalesce', ['get', 'point_count'], 1] as never,
      'heatmap-intensity': scaleCurve(['interpolate', ['linear'], ['zoom'], 11, 0.6, 15, 1.6], fxOf(t).heat.intensity) as never,
      'heatmap-radius': scaleCurve(['interpolate', ['linear'], ['zoom'], 11, 14, 15, 36], fxOf(t).heat.radius) as never,
      'heatmap-color': heatColor(fxOf(t).heat, ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(13,22,36,0)', 0.25, t.mode === 'dark' ? 'rgba(255,209,102,0.35)' : 'rgba(183,121,31,0.3)', 0.7, t.ui?.sun ?? '#ffd166', 1, t.mode === 'dark' ? '#d2fa23' : '#8b5a00']) as never,
      'heatmap-opacity': ['interpolate', ['linear'], ['zoom'], 13, Math.min(1, 0.9 * fxOf(t).heat.opacity), 15.5, 0] as never,
    },
  },
  {
    // The lit zones tinted by what makes them: a soft halo per cluster in its dominant group's colour, as wide as the
    // cluster is big, stronger where one group clearly dominates (its share of the cluster), pale where the kinds mix;
    // it fades with the glow as the single points take over. Not a bubble: no edge, no number.
    id: 'servicii-grup', type: 'circle', source: 'pois', 'source-layer': 'pois', maxzoom: 16, filter: ['has', 'point_count'],
    paint: {
      'circle-color': ['match', dominant, ...KEYS.flatMap((k) => [k, GROUPS[k].color]), '#8a8f98'] as never,
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, ['*', 3, ['sqrt', ['get', 'point_count']]], 15, ['*', 7, ['sqrt', ['get', 'point_count']]]] as never,
      'circle-blur': 1,
      // (zoom must stay the outer interpolate: the dominant group's share goes inside the stop)
      'circle-opacity': ['interpolate', ['linear'], ['zoom'], 13, ['*', 0.55, ['/', ['max', ...KEYS.map((k) => ['coalesce', ['get', k], 0])], ['max', 1, ['get', 'point_count']]]], 15.5, 0] as never,
    },
  },
  {
    // Invisible, so the data panel can still count the clusters behind the glow (a heatmap cannot be queried).
    id: 'servicii-cluster', type: 'circle', source: 'pois', 'source-layer': 'pois', filter: ['has', 'point_count'],
    paint: { 'circle-radius': 6, 'circle-opacity': 0, 'circle-stroke-width': 0 },
  },
  {
    // The icon of the dominant group over each big lit zone: what the glow is made of, without a bubble.
    id: 'servicii-icon', type: 'symbol', source: 'pois', 'source-layer': 'pois', minzoom: 11, maxzoom: 15,
    filter: ['all', ['has', 'point_count'], ['>=', ['get', 'point_count'], 12]],
    layout: {
      'icon-image': ['concat', 'grp-', dominant, `-${t.id}`] as never, 'icon-size': 0.9, 'icon-allow-overlap': false, 'icon-optional': true,
      'symbol-sort-key': ['-', 0, ['get', 'point_count']] as never,
    },
    paint: { 'icon-opacity': ['interpolate', ['linear'], ['zoom'], 14, 1, 15, 0] as never },
  },
  {
    id: 'servicii', type: 'circle', source: 'pois', 'source-layer': 'pois', filter: ['!', ['has', 'point_count']],
    paint: {
      'circle-color': ['match', ['get', 'group'], ...KEYS.flatMap((k) => [k, GROUPS[k].color]), '#8a8f98'] as never,
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 2.5, 17, 6] as never,
      'circle-stroke-color': t.palette.bg, 'circle-stroke-width': 0.8,
    },
  },
];

// Rings (default): each cluster a ring of its kinds' shares around its count, sized by the count; the single points
// take over as you zoom in. Every cluster stays visible, so the count on the map matches the panel.
const ringLayers = (t: Theme): ReturnType<OdModule['layers']> => [
  {
    // Invisible, the same hit target as in the glow look, so the data panel counts the clusters the same way.
    id: 'servicii-cluster', type: 'circle', source: 'pois', 'source-layer': 'pois', filter: ['has', 'point_count'],
    paint: { 'circle-radius': 6, 'circle-opacity': 0, 'circle-stroke-width': 0 },
  },
  {
    // A display grouping (it changes with the zoom), kept for the zoomed-out view; the knots are the analysis.
    id: 'servicii-inel', type: 'symbol', source: 'pois', 'source-layer': 'pois', maxzoom: 14, filter: ['has', 'point_count'],
    layout: {
      'icon-image': donutImageExpr(t.ui?.['surface-panel'] ?? t.palette.bg, KEYS.map((k) => ({ field: k, color: GROUPS[k].color }))) as never,
      'icon-size': ['interpolate', ['linear'], ['get', 'point_count'], ...[2, 0.7, 30, 1, 300, 1.45, 3000, 2].map((v, i) => (i % 2 ? v * fxOf(t).serviceRings.scale : v))] as never,
      'icon-allow-overlap': true, 'text-allow-overlap': true, 'icon-ignore-placement': true,
      'text-field': ['to-string', ['get', 'point_count']] as never, 'text-font': t.fonts?.labels ?? ['Noto Sans Regular'],
      'text-size': ['interpolate', ['linear'], ['get', 'point_count'], ...[2, 10, 300, 12, 3000, 14].map((v, i) => (i % 2 ? v * fxOf(t).serviceRings.scale : v))] as never,
      'symbol-sort-key': ['-', 0, ['get', 'point_count']] as never,
    },
    paint: { 'text-color': t.ui?.['text-primary'] ?? t.palette.ink, 'icon-opacity': fxOf(t).serviceRings.hidden ? 0 : 1, 'text-opacity': fxOf(t).serviceRings.hidden ? 0 : 1 },
  },
  {
    id: 'servicii', type: 'circle', source: 'pois', 'source-layer': 'pois', filter: ['!', ['has', 'point_count']],
    paint: {
      'circle-color': ['match', ['get', 'group'], ...KEYS.flatMap((k) => [k, GROUPS[k].color]), '#8a8f98'] as never,
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 2.5, 17, 6] as never,
      'circle-stroke-color': t.palette.bg, 'circle-stroke-width': 0.8,
    },
  },
];

const servicii: OdModule = {
  id: 'servicii',
  engine: 'g5-people',
  title: { ro: 'Serviciile orașului', en: 'City services' },
  question: { ro: 'Unde se adună serviciile?', en: 'Where do the services gather?' },
  appliesTo: ['oras', 'comuna', 'zona'],
  requires: ['pois'],
  subunit: { metric: 'pois', label: { ro: 'servicii pe km² (numărul)', en: 'services per km² (the count)' }, perKm2: true, noun: { ro: 'servicii', en: 'services' } },
  credits: (place) => [place.sources.pois?.credit ?? 'osm'],
  optional: ['knots'],
  limits: {
    ro: 'Un punct e un loc cartat în OpenStreetMap, nu mărimea lui (un mall poate fi 1 sau 80 de puncte), iar OSM e mai complet în centru decât la periferie. Bisericile intră la cultură și cult, ceea ce umflă unele noduri.',
    en: 'A point is a place mapped in OpenStreetMap, not its size (a mall can be 1 or 80 points), and OSM is more complete in the center than at the edges. Churches count under culture and worship, which swells some knots.',
  },
  knots: { source: 'knots', kinds: KEYS.map((k) => ({ key: k, label: { ro: GROUPS[k].ro, en: GROUPS[k].en }, color: GROUPS[k].color })) },
  layers: (t) => [...knotLayers(), ...(fxOf(t).heat.services === 'glow' ? glowLayers(t) : ringLayers(t)), ...knotLabels(t)],
  legend: (t): LegendItem[] => [
    ...KEYS.map((k) => ({ label: { ro: GROUPS[k].ro, en: GROUPS[k].en }, color: GROUPS[k].color, kind: 'point' as const })),
    { label: { ro: 'nod de servicii, numărat pe teren (punctat: nestabil)', en: 'service knot, counted on the ground (dashed: not stable)' }, color: t.ui?.['text-primary'] ?? t.palette.ink, kind: 'line' as const },
    ...(fxOf(t).heat.services === 'glow' ? [] : [{ label: { ro: 'inel: grupare de afișare, se schimbă cu zoomul', en: 'ring: a display grouping, it changes with the zoom' }, color: t.ui?.['text-secondary'] ?? t.palette.ink, kind: 'point' as const }]),
  ],
  rows: (features) => {
    const byId = new Map<string, Row>();
    for (const f of features) {
      if (f.layer.id === 'od:servicii-zone' || f.layer.id === 'od:servicii-grup' || f.layer.id === 'od:servicii-inel' || f.layer.id.startsWith('od:servicii-noduri')) continue; // the glow, the tint, the rings and the knots (their own table) have no rows here
      const p = f.properties as Record<string, string | number | null>;
      // Clusters have no id of their own; their position in the tile tells them apart.
      const coords = (f.geometry as { coordinates?: number[] }).coordinates ?? [];
      const id = p.point_count ? `c/${f.id ?? coords.join(',')}` : String(p.id);
      if (byId.has(id)) continue;
      const row: Row = { id, name: p.name ?? null, group: p.group ?? null, n: Number(p.point_count ?? 1) };
      for (const k of KEYS) row[k] = Number(p[k] ?? 0);
      byId.set(id, row);
    }
    return [...byId.values()];
  },
  listView: (rows, lang) => {
    const total = rows.reduce((a, r) => a + Number(r.n), 0) || 1;
    return {
      caption: { ro: 'Serviciile din zona vizibilă, pe categorii', en: 'Services in view, by kind' },
      columns: [
        { key: 'label', label: { ro: 'Categorie', en: 'Kind' } },
        { key: 'n', label: { ro: 'Locuri', en: 'Places' }, format: 'number' },
        { key: 'pct', label: { ro: '%', en: '%' }, format: 'number' },
      ],
      rows: KEYS.map((k) => ({ k, n: rows.reduce((a, r) => a + Number(r[k]), 0) }))
        .filter((g) => g.n > 0).sort((a, b) => b.n - a.n)
        .map((g) => ({ id: g.k, label: GROUPS[g.k][lang as Lang], n: g.n, pct: Math.round((100 * g.n) / total) })),
    };
  },
  stats: (rows): Stat[] => {
    const total = rows.reduce((a, r) => a + Number(r.n), 0);
    const top = KEYS.map((k) => [k, rows.reduce((a, r) => a + Number(r[k]), 0)] as const).sort((a, b) => b[1] - a[1])[0];
    return [
      { label: { ro: 'Servicii în zona vizibilă', en: 'Services in view' }, value: total },
      { label: { ro: 'Cele mai multe', en: 'Most common' }, value: top && top[1] ? GROUPS[top[0]].en : null },
      { label: { ro: 'Grupuri (clustere)', en: 'Groups (clusters)' }, value: rows.filter((r) => Number(r.n) > 1).length },
    ];
  },
  // Summed per kind like the table and the stats: a cluster's own "group" is only its first point's.
  distribution: (rows, _t, lang) => KEYS.map((k) => ({ k, v: rows.reduce((a, r) => a + Number(r[k] ?? 0), 0) }))
    .filter((g) => g.v > 0).map((g) => ({ label: GROUPS[g.k][lang], value: g.v, color: GROUPS[g.k].color })),
  story: (s, p, lang) => lang === 'ro'
    ? `${p.name.ro}: ${s[0].value} servicii în zona vizibilă, în ${s[2].value} grupuri.`
    : `${p.name.en}: ${s[0].value} services in view, in ${s[2].value} groups.`,
};

export default servicii;
