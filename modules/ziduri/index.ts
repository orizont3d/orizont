// Only what is mapped; the walls' lost course is not drawn. The three gates OSM tags as `historic=city_gate`
// stand on Cetatuia, the later citadel's: not the medieval walls', so they are kept in the data (`citywalls`,
// kind 'gate') and never drawn beside the walls.
import type { OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';

const KIND = { wall: { ro: 'zid', en: 'wall' }, tower: { ro: 'turn sau bastion', en: 'tower or bastion' }, gate: { ro: 'poarta', en: 'gate' } } as const;

const ziduri: OdModule = {
  id: 'ziduri',
  engine: 'g3-terrain',
  title: { ro: 'Zidurile cetatii', en: 'The city walls' },
  question: { ro: 'Ce a rămas din zidurile orașului?', en: 'What is left of the city walls?' },
  appliesTo: ['oras'],
  requires: ['citywalls'],
  credits: () => ['osm'],
  limits: {
    ro: 'Doar ce e cartat în OpenStreetMap: bucățile de zid și turnurile desenate de voluntari. Traseul pierdut al zidurilor nu e reconstituit; porțile cartate sunt ale cetății de pe Cetățuie, nu ale zidului, și nu sunt desenate aici.',
    en: 'Only what is mapped in OpenStreetMap: the stretches of wall and the towers volunteers drew. The walls\' lost course is not reconstructed; the mapped gates are the citadel\'s on Cetatuia, not the walls\', and are not drawn here.',
  },
  layers: (t) => {
    const accent = t.ui?.['accent-graphic'] ?? t.palette.accent;
    return [
      { id: 'ziduri', type: 'line', source: 'citywalls', filter: ['==', ['get', 'kind'], 'wall'] as never,
        paint: { 'line-color': accent, 'line-width': ['interpolate', ['linear'], ['zoom'], 13, 2, 17, 7] as never } },
      { id: 'ziduri-turnuri', type: 'circle', source: 'citywalls', filter: ['==', ['get', 'kind'], 'tower'] as never,
        paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 13, 3, 17, 7] as never, 'circle-color': accent, 'circle-stroke-color': accent, 'circle-stroke-width': 2 } },
      { id: 'ziduri-nume', type: 'symbol', source: 'citywalls', filter: ['all', ['==', ['get', 'kind'], 'tower'], ['has', 'name']] as never, minzoom: 14,
        layout: { 'text-field': ['get', 'name'] as never, 'text-font': t.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 11.5, 'text-anchor': 'top', 'text-offset': [0, 0.8], 'text-max-width': 9 },
        paint: { 'text-color': t.palette.ink, 'text-halo-color': t.palette.bg, 'text-halo-width': 1.6 } },
    ];
  },
  legend: (t) => [
    { label: { ro: 'zid medieval cartat (OSM)', en: 'mapped stretch of wall (OSM)' }, color: t.ui?.['accent-graphic'] ?? t.palette.accent, kind: 'line' },
    { label: { ro: 'turn sau bastion', en: 'tower or bastion' }, color: t.ui?.['accent-graphic'] ?? t.palette.accent, kind: 'point' },
  ],
  rows: (features) => {
    const out = new Map<string, Row>();
    for (const f of features) {
      if (!f.layer.id.startsWith('od:ziduri')) continue;
      const p = f.properties as Record<string, string | number | null>;
      if (!out.has(String(p.id))) out.set(String(p.id), { id: String(p.id), name: p.name ?? null, kind: String(p.kind), m: p.m ?? null });
    }
    return [...out.values()];
  },
  listView: (rows, lang) => ({
    caption: { ro: 'Bucatile zidurilor din zona vizibila', en: 'Pieces of the walls in view' },
    columns: [
      { key: 'name', label: { ro: 'Nume', en: 'Name' } },
      { key: 'kindName', label: { ro: 'Ce e', en: 'What' } },
      { key: 'm', label: { ro: 'Lungime', en: 'Length' }, format: 'm' },
    ],
    rows: rows.map((r) => ({ ...r, kindName: KIND[r.kind as keyof typeof KIND]?.[lang] ?? r.kind })),
  }),
  stats: (rows): Stat[] => [
    { label: { ro: 'Zid cartat in zona vizibila', en: 'Mapped wall in view' }, value: rows.reduce((a, r) => a + (typeof r.m === 'number' ? r.m : 0), 0), unit: 'm' },
    { label: { ro: 'Turnuri si bastioane', en: 'Towers and bastions' }, value: rows.filter((r) => r.kind === 'tower').length },
  ],
  story: (s, p, lang) => {
    const [m, towers] = s.map((x) => x.value);
    return lang === 'ro' ? `${p.name.ro}: ${m} m de zid cartat, ${towers} turnuri sau bastioane in zona vizibila.` : `${p.name.en}: ${m} m of mapped wall, ${towers} towers or bastions in view.`;
  },
};

export default ziduri;
