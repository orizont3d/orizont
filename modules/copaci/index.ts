import type { OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';

const GLOW = { light: { core: '#1f7a3a', halo: '#59c27a', glow: '#8fdcaa', canopy: '#4f9a6c' }, dark: { core: '#e9fff0', halo: '#2fe08a', glow: '#1fbf74', canopy: '#7fe3b0' } };

// Trunk diameter drives the size; unknown trunks get a small fixed point.
// Bubble radius from the group size: a group of 10 is a small ring, a few thousand a large one.
const bubble: unknown = ['interpolate', ['linear'], ['sqrt', ['get', 'point_count']], 1, 9, 80, 30];
// "6.2K" / "640": the count in the bubble.
const countText: unknown = ['case', ['>=', ['get', 'point_count'], 1000],
  ['concat', ['/', ['round', ['/', ['get', 'point_count'], 100]], 10], 'K'],
  ['to-string', ['get', 'point_count']]];
// Bubbles fade out between zoom 14 and 15, where the single trees take over.
const fade = (max: number) => ['interpolate', ['linear'], ['zoom'], 14, max, 15, 0];

// Firefly style: a white-green core, a green halo and a wide soft glow that adds up where trees stand close together.
// Bigger than a dot at city zoom, so a street of trees reads as a line of light. A dense census (Manhattan, every
// street tree) keeps smaller lights than a sparse OSM city (Cluj), or it turns to fog. A canopy treetop: sized by its
// height (5 m small, 25 m and more large), fainter than a mapped tree.
const canopyRadius = (base: number) => ['interpolate', ['exponential', 2], ['zoom'],
  11, base * 0.7, 14, base * 1.2, 17, ['*', base * 1.8, ['/', ['min', 30, ['max', 5, ['coalesce', ['get', 'h'], 12]]], 12]]];
const density: unknown = ['match', ['get', 'src'], 'nyc', 0.6, 1];
// (zoom must stay the outer interpolate in a MapLibre expression: the density goes inside every stop)
const radius = (base: number) => ['interpolate', ['exponential', 2], ['zoom'],
  11, ['*', density, base * 0.9], 14, ['*', density, base * 1.6], 17, ['*', density, base * 2.2, ['/', ['coalesce', ['get', 'dbh'], 16.8], 12]]];

function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  return s[s.length >> 1];
}

const copaci: OdModule = {
  id: 'copaci',
  engine: 'g3-terrain',
  title: { ro: 'Copacii', en: 'Trees' },
  question: { ro: 'Cati copaci are orasul si ce specii?', en: 'How many trees does the city have, and which kinds?' },
  appliesTo: ['oras', 'comuna', 'zona'],
  requires: ['trees'],
  subunit: { metric: 'trees', label: { ro: 'copaci pe km² (numarul)', en: 'trees per km² (the count)' }, perKm2: true, noun: { ro: 'copaci', en: 'trees' } },
  // The same trees grouped below full zoom by the pipeline: the count bubbles ("6.2K") that dissolve into points.
  // The trees the maps do not have: treetops found in the 1 m canopy height map (a model, drawn fainter, under the
  // mapped trees).
  optional: ['trees-groups', 'trees-canopy'],
  credits: (place) => [place.sources.trees?.credit ?? 'osm', ...(place.sources['trees-canopy']?.credit ? [place.sources['trees-canopy'].credit] : [])],
  layers: (t) => [
    {
      id: 'copaci-padure', type: 'circle', source: 'trees-canopy', 'source-layer': 'trees', filter: ['has', 'f'],
      paint: { 'circle-color': GLOW[t.mode].canopy, 'circle-radius': canopyRadius(1.6) as never, 'circle-blur': 1, 'circle-opacity': t.mode === 'dark' ? 0.35 : 0.3 },
    },
    {
      id: 'copaci-coroane-glow', type: 'circle', source: 'trees-canopy', 'source-layer': 'trees', filter: ['!', ['has', 'f']],
      paint: { 'circle-color': GLOW[t.mode].canopy, 'circle-radius': canopyRadius(5) as never, 'circle-blur': 1, 'circle-opacity': t.mode === 'dark' ? 0.16 : 0.14 },
    },
    {
      id: 'copaci-coroane', type: 'circle', source: 'trees-canopy', 'source-layer': 'trees', filter: ['!', ['has', 'f']],
      paint: { 'circle-color': GLOW[t.mode].canopy, 'circle-radius': canopyRadius(1.1) as never, 'circle-blur': 0.4, 'circle-opacity': 0.75 },
    },
    {
      id: 'copaci-glow', type: 'circle', source: 'trees', 'source-layer': 'trees',
      paint: { 'circle-color': GLOW[t.mode].glow, 'circle-radius': radius(7) as never, 'circle-blur': 1, 'circle-opacity': ['*', ['match', ['get', 'src'], 'nyc', 0.45, 1], t.mode === 'dark' ? 0.22 : 0.18] as never },
    },
    {
      id: 'copaci-halo', type: 'circle', source: 'trees', 'source-layer': 'trees',
      paint: { 'circle-color': GLOW[t.mode].halo, 'circle-radius': radius(3.2) as never, 'circle-blur': 0.85, 'circle-opacity': 0.7 },
    },
    {
      id: 'copaci', type: 'circle', source: 'trees', 'source-layer': 'trees',
      paint: { 'circle-color': GLOW[t.mode].core, 'circle-radius': radius(1.3) as never, 'circle-blur': 0.25, 'circle-opacity': 1 },
    },
    {
      id: 'copaci-group-glow', type: 'circle', source: 'trees-groups', 'source-layer': 'trees', maxzoom: 15, filter: ['has', 'point_count'],
      paint: { 'circle-color': GLOW[t.mode].halo, 'circle-radius': ['+', bubble, 8] as never, 'circle-blur': 1, 'circle-opacity': fade(0.3) as never },
    },
    {
      // The bubbles keep the neighbourhood labels (and the basemap's) off them (map/place-labels.ts labelBlock).
      id: 'copaci-group-ring', type: 'circle', source: 'trees-groups', 'source-layer': 'trees', maxzoom: 15, filter: ['has', 'point_count'], metadata: { 'od:block-labels': true },
      paint: { 'circle-color': t.palette.bg, 'circle-opacity': fade(0.55) as never, 'circle-radius': bubble as never, 'circle-stroke-color': GLOW[t.mode].core, 'circle-stroke-width': 1.2, 'circle-stroke-opacity': fade(1) as never },
    },
    {
      id: 'copaci-group-count', type: 'symbol', source: 'trees-groups', 'source-layer': 'trees', maxzoom: 15, filter: ['has', 'point_count'],
      layout: { 'text-field': countText as never, 'text-font': t.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 11, 'text-allow-overlap': true, 'text-ignore-placement': true },
      paint: { 'text-color': GLOW[t.mode].core, 'text-opacity': fade(1) as never },
    },
  ],
  // The canopy rows only where the place has the canopy layer (Manhattan has none); the forests named from place.json.
  legend: (t, _variant, place) => {
    const canopy = place ? place.sources['trees-canopy'] : { forests: undefined };
    const named = canopy?.forests;
    return [
      // A tree reads as its halo on the map, its tiny core lost in it; the clip's legend draws the glow, the halo and
      // the core from the map's live paint.
      { label: { ro: 'un copac cartografiat (marimea = grosimea trunchiului)', en: 'a mapped tree (size = trunk diameter)' }, color: GLOW[t.mode].halo, kind: 'point' as const, layers: ['copaci-glow', 'copaci-halo', 'copaci'] },
      ...(canopy ? [
        { label: { ro: 'o coroană văzută din satelit, model (mărimea = înălțimea)', en: 'a crown seen from space, a model (size = height)' }, color: GLOW[t.mode].canopy, kind: 'point' as const, layers: ['copaci-coroane-glow', 'copaci-coroane'] },
        { label: named
          ? { ro: `padurile din jur (${named.ro}), doar desenate, nenumarate`, en: `the forests around (${named.en}), drawn, not counted` }
          : { ro: 'padurile din jur, doar desenate, nenumarate', en: 'the forests around, drawn, not counted' }, color: GLOW[t.mode].canopy, kind: 'point' as const, layers: ['copaci-padure'] },
      ] : []),
    ];
  },
  rows: (features) => {
    const byId = new Map<string, Row>();
    for (const f of features) {
      const p = f.properties as Record<string, string | number | null>;
      if (f.layer.id !== 'od:copaci') continue; // the halo draws the same trees
      if (!byId.has(String(p.id))) byId.set(String(p.id), { id: String(p.id), species: p.species ?? null, common: p.common ?? null, dbh: p.dbh ?? null });
    }
    return [...byId.values()];
  },
  listView: (rows, lang) => {
    const groups = new Map<string, { n: number; common: string | null; dbh: number[] }>();
    for (const r of rows) {
      const key = r.species ? String(r.species) : '';
      const g = groups.get(key) ?? { n: 0, common: (r.common as string) ?? null, dbh: [] };
      g.n += 1;
      if (typeof r.dbh === 'number') g.dbh.push(r.dbh);
      groups.set(key, g);
    }
    const unknown = lang === 'ro' ? 'specie necunoscuta' : 'unknown species';
    return {
      caption: { ro: 'Speciile din zona vizibila', en: 'Species in view' },
      columns: [
        { key: 'label', label: { ro: 'Specie', en: 'Species' } },
        { key: 'n', label: { ro: 'Copaci', en: 'Trees' }, format: 'number' },
        { key: 'dbh', label: { ro: 'Trunchi (median)', en: 'Trunk (median)' }, format: 'cm' },
      ],
      rows: [...groups.entries()]
        .sort((a, b) => b[1].n - a[1].n)
        .slice(0, 30)
        .map(([key, g]) => ({
          id: key || 'unknown',
          label: key ? (g.common ? `${g.common} (${key})` : key) : unknown,
          n: g.n,
          dbh: median(g.dbh),
        })),
    };
  },
  stats: (rows): Stat[] => {
    const species = new Set(rows.map((r) => r.species).filter(Boolean));
    const known = rows.filter((r) => r.species).length;
    const dbh = median(rows.map((r) => r.dbh).filter((d): d is number => typeof d === 'number'));
    return [
      { label: { ro: 'Copaci in zona vizibila', en: 'Trees in view' }, value: rows.length },
      { label: { ro: 'Specii', en: 'Species' }, value: species.size },
      { label: { ro: 'Cu specia cunoscuta', en: 'With a known species' }, value: rows.length ? Math.round((100 * known) / rows.length) : 0, unit: '%' },
      { label: { ro: 'Trunchi median', en: 'Median trunk' }, value: dbh, unit: 'cm' },
    ];
  },
  distribution: (rows, t, lang) => {
    const n = new Map<string, number>();
    for (const r of rows) n.set(r.species ? String(r.common ?? r.species) : '', (n.get(r.species ? String(r.common ?? r.species) : '') ?? 0) + 1);
    const top = [...n.entries()].filter(([k]) => k).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const rest = rows.length - top.reduce((a, [, v]) => a + v, 0) - (n.get('') ?? 0);
    const shades = [GLOW[t.mode].core, GLOW[t.mode].halo, '#7ccf9a', '#5aa37a', '#3f7d5c'];
    return [...top.map(([k, v], i) => ({ label: k, value: v, color: shades[i] })), ...(rest > 0 ? [{ label: lang === 'ro' ? 'alte specii' : 'other species', value: rest, color: '#2f5a44' }] : []), ...((n.get('') ?? 0) > 0 ? [{ label: lang === 'ro' ? 'specie necunoscuta' : 'unknown species', value: n.get('') ?? 0, color: t.mode === 'dark' ? '#4a5162' : '#c9ccd1' }] : [])];
  },
  story: (s, p, lang) => {
    const [n, sp, known] = s.map((x) => x.value);
    return lang === 'ro'
      ? `${p.name.ro}: ${n} copaci in zona vizibila, ${sp} specii; ${known}% au specia cunoscuta.`
      : `${p.name.en}: ${n} trees in view, ${sp} species; ${known}% have a known species.`;
  },
};

export default copaci;
