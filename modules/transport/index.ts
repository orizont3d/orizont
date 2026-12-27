import type { LegendItem, OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';
import type { Lang } from '../../apps/viewer/src/core/types.ts';

const MODES: Record<string, { ro: string; en: string; color: string }> = {
  tram: { ro: 'Tramvai', en: 'Tram', color: '#f28c28' },
  trolleybus: { ro: 'Troleibuz', en: 'Trolleybus', color: '#3fb950' },
  bus: { ro: 'Autobuz', en: 'Bus', color: '#4a90d9' },
  subway: { ro: 'Metrou', en: 'Subway', color: '#e5484d' },
  light_rail: { ro: 'Tren usor', en: 'Light rail', color: '#c870f8' },
  train: { ro: 'Tren', en: 'Train', color: '#8a8f98' },
  ferry: { ro: 'Feribot', en: 'Ferry', color: '#29b6c9' },
};

// The operator's colour when the data has one, else the colour of the mode.
const lineColour = ['coalesce', ['get', 'colour'],
  ['match', ['get', 'mode'], ...Object.entries(MODES).flatMap(([m, v]) => [m, v.color]), '#4a90d9']];

const modeLabel = (mode: string, lang: Lang) => MODES[mode]?.[lang] ?? mode;

const transport: OdModule = {
  id: 'transport',
  engine: 'g5-people',
  title: { ro: 'Transportul public', en: 'Public transport' },
  question: { ro: 'Pe unde merg liniile orașului?', en: 'Where do the city lines run?' },
  appliesTo: ['oras', 'comuna', 'zona'],
  requires: ['transit'],
  subunit: { metric: 'stops', label: { ro: 'statii pe km² (numarul)', en: 'stops per km² (the count)' }, perKm2: true, noun: { ro: 'statii', en: 'stops' } },
  credits: (place) => [place.sources.transit?.credit ?? 'osm'],
  // A click on a line (or its name in the inspector's list) brings it forward; the others fade.
  pick: { layer: 'transport', variant: (p) => (p.id ? `l:${p.id}` : undefined), picked: (v) => !!v && v.startsWith('l:') },
  pickList: (rows, lang) => rows.filter((r) => r.kind === 'line')
    .sort((a, b) => String(a.ref ?? a.name).localeCompare(String(b.ref ?? b.name), undefined, { numeric: true }))
    .map((r) => ({ value: `l:${r.id}`, label: `${[r.ref, r.name].filter(Boolean).join(': ') || r.id} (${modeLabel(String(r.mode), lang)})` })),
  layers: (t, variant) => {
    const chosen = variant?.startsWith('l:') ? variant.slice(2) : null;
    const fade = (on: number, off: number) => (chosen ? ['case', ['==', ['to-string', ['get', 'id']], chosen], on, off] : on) as never;
    return [
    {
      id: 'transport-halo', type: 'line', source: 'transit', 'source-layer': 'lines',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': lineColour as never, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 3, 15, 9] as never,
               'line-blur': 4, 'line-opacity': fade(t.mode === 'dark' ? 0.55 : 0.25, 0.04) },
    },
    {
      // A casing in the ground's colour under each line, so lines that run side by side or cross stay apart.
      id: 'transport-casing', type: 'line', source: 'transit', 'source-layer': 'lines',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': t.palette.bg, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 2.2, 15, 5] as never, 'line-opacity': fade(0.85, 0.2) },
    },
    {
      id: 'transport', type: 'line', source: 'transit', 'source-layer': 'lines',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': lineColour as never, 'line-width': chosen ? ['interpolate', ['linear'], ['zoom'], 10, ['case', ['==', ['to-string', ['get', 'id']], chosen], 2.5, 1], 15, ['case', ['==', ['to-string', ['get', 'id']], chosen], 6, 3]] as never : ['interpolate', ['linear'], ['zoom'], 10, 1, 15, 3] as never, 'line-opacity': fade(0.95, 0.15) },
    },
    {
      id: 'transport-statii', type: 'circle', source: 'transit', 'source-layer': 'stops', minzoom: 12,
      // The place and landmark names keep off the stops (an invisible twin in the labels' collision).
      metadata: { 'od:block-labels': true },
      paint: { 'circle-color': t.palette.bg, 'circle-stroke-color': t.palette.ink, 'circle-stroke-width': 1.2,
               'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 1.5, 16, 4] as never },
    },
  ];
  },
  legend: (): LegendItem[] => Object.values(MODES).map((m) => ({ label: { ro: m.ro, en: m.en }, color: m.color, kind: 'line' as const, layers: ['transport'] })),
  rows: (features) => {
    const byId = new Map<string, Row>();
    for (const f of features) {
      const p = f.properties as Record<string, string | number | null>;
      const kind = f.layer.id === 'od:transport-statii' ? 'stop' : f.layer.id === 'od:transport' ? 'line' : null;
      if (!kind || byId.has(String(p.id))) continue;
      byId.set(String(p.id), { id: String(p.id), kind, mode: p.mode ?? null, ref: p.ref ?? null, name: p.name ?? null, operator: p.operator ?? null });
    }
    return [...byId.values()];
  },
  listView: (rows, lang) => ({
    caption: { ro: 'Liniile din zona vizibila', en: 'Lines in view' },
    columns: [
      { key: 'label', label: { ro: 'Linia', en: 'Line' } },
      { key: 'modeLabel', label: { ro: 'Tip', en: 'Mode' } },
    ],
    rows: rows
      .filter((r) => r.kind === 'line')
      .sort((a, b) => String(a.ref ?? a.name).localeCompare(String(b.ref ?? b.name), undefined, { numeric: true }))
      .slice(0, 60)
      .map((r) => ({ ...r, label: [r.ref, r.name].filter(Boolean).join(': ') || r.id, modeLabel: modeLabel(String(r.mode), lang) })),
  }),
  stats: (rows): Stat[] => {
    const lines = rows.filter((r) => r.kind === 'line');
    const modes = new Set(lines.map((r) => r.mode));
    return [
      { label: { ro: 'Linii in zona vizibila', en: 'Lines in view' }, value: lines.length },
      { label: { ro: 'Statii in zona vizibila', en: 'Stops in view' }, value: rows.length - lines.length },
      { label: { ro: 'Tipuri', en: 'Modes' }, value: modes.size },
    ];
  },
  distribution: (rows, _t, lang) => Object.keys(MODES).map((k) => ({ label: MODES[k][lang], value: rows.filter((r) => r.kind === 'line' && r.mode === k).length, color: MODES[k].color })).filter((d) => d.value > 0),
  story: (s, p, lang) => lang === 'ro'
    ? `${p.name.ro}: ${s[0].value} linii și ${s[1].value} stații în zona vizibilă.`
    : `${p.name.en}: ${s[0].value} lines and ${s[1].value} stops in view.`,
};

export default transport;
