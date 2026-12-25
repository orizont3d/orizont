// The transit network as a schematic map: the lines redrawn octilinear by LOOM (45 / 90 degrees, stations evenly
// spaced, parallel lines side by side on one corridor; pipeline step `schematic`), each line in its colour and its
// place in the bundle, the stations as white dots. In the clip it grows out of the geographic network
// (map/schematic.ts); live and with reduced motion, two states (the transport map, then this one).
import type { LegendItem, OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';
import type { Lang } from '../../apps/viewer/src/core/types.ts';

const retea: OdModule = {
  id: 'retea',
  engine: 'g5-people',
  title: { ro: 'Reteaua, ca schema', en: 'The network as a diagram' },
  question: { ro: 'Cum se leagă liniile, fără geografie?', en: 'How do the lines connect, without the geography?' },
  appliesTo: ['oras'],
  requires: ['transit-schematic'],
  credits: (place) => [place.sources['transit-schematic']?.credit ?? 'osm'],
  certainty: 'likely',
  limits: {
    ro: 'O schemă, nu o hartă: distanțele și direcțiile sunt simplificate (unghiuri de 45 și 90 de grade, stații la distanțe egale), legăturile sunt cele reale. Desenată automat cu LOOM (Universitatea din Freiburg). Unde două stații n-au un drum geografic între ele în date, tronsonul lipsește.',
    en: 'A diagram, not a map: distances and directions are simplified (45 and 90 degree angles, evenly spaced stations), the connections are the real ones. Drawn automatically with LOOM (University of Freiburg). Where two stations have no geographic path between them in the data, the stretch is left out.',
  },
  layers: (t) => [
    { id: 'retea', type: 'line', source: 'transit-schematic', filter: ['==', ['geometry-type'], 'LineString'] as never,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': ['get', 'color'] as never, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 2, 14, 4.5] as never,
        // zoom must stay the outer interpolate: the bundle's offset goes inside each stop.
        'line-offset': ['interpolate', ['linear'], ['zoom'], 10, ['*', ['get', 'offset'], 2.2], 14, ['*', ['get', 'offset'], 4.8]] as never } },
    { id: 'retea-statii', type: 'circle', source: 'transit-schematic', filter: ['==', ['geometry-type'], 'Point'] as never,
      paint: { 'circle-color': '#ffffff', 'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 2.4, 14, 5] as never, 'circle-stroke-color': t.mode === 'dark' ? t.palette.bg : '#1a1a1a', 'circle-stroke-width': 1.4 } },
    { id: 'retea-nume', type: 'symbol', source: 'transit-schematic', minzoom: 12.5, filter: ['==', ['geometry-type'], 'Point'] as never,
      layout: { 'text-field': ['get', 'station'] as never, 'text-font': t.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 11, 'text-offset': [0.8, 0], 'text-anchor': 'left', 'text-optional': true },
      paint: { 'text-color': t.ui?.['text-primary'] ?? t.palette.ink, 'text-halo-color': t.palette.bg, 'text-halo-width': 1.4 } },
  ],
  legend: (t): LegendItem[] => [
    { label: { ro: 'linie (culoarea ei; paralele pe acelasi coridor)', en: 'a line (its color; side by side on a shared corridor)' }, color: t.ui?.['accent-primary'] ?? t.palette.accent, kind: 'line' as const },
    { label: { ro: 'statie', en: 'station' }, color: '#ffffff', kind: 'point' as const },
  ],
  rows: (features) => {
    const byLine = new Map<string, Row>();
    const stations = new Map<string, Row>();
    for (const f of features) {
      const p = f.properties as Record<string, string | number | null>;
      if (f.layer.id === 'od:retea' && p.line) {
        const r = byLine.get(String(p.line)) ?? { id: `line/${p.line}`, kind: 'line', name: String(p.line), stretches: 0 };
        r.stretches = Number(r.stretches) + 1;
        byLine.set(String(p.line), r);
      } else if (f.layer.id === 'od:retea-statii' && p.id && !stations.has(String(p.id))) stations.set(String(p.id), { id: `station/${p.id}`, kind: 'station', name: p.station ?? null });
    }
    return [...byLine.values(), ...stations.values()];
  },
  // The accessible twin: the lines with how many stretches they run in view, then the stations.
  listView: (rows, lang: Lang) => ({
    caption: { ro: 'Liniile și stațiile din zona vizibilă', en: 'Lines and stations in view' },
    columns: [{ key: 'kindLabel', label: { ro: 'Ce', en: 'What' } }, { key: 'name', label: { ro: 'Nume', en: 'Name' } }, { key: 'stretches', label: { ro: 'Tronsoane', en: 'Stretches' } }],
    rows: rows.map((r) => ({ ...r, kindLabel: r.kind === 'line' ? (lang === 'ro' ? 'linie' : 'line') : (lang === 'ro' ? 'statie' : 'station') }))
      .sort((a, b) => String((a as Row).kind).localeCompare(String((b as Row).kind)) || String((a as Row).name).localeCompare(String((b as Row).name), undefined, { numeric: true })),
  }),
  stats: (rows): Stat[] => [
    { label: { ro: 'Linii in zona vizibila', en: 'Lines in view' }, value: rows.filter((r) => r.kind === 'line').length },
    { label: { ro: 'Statii in zona vizibila', en: 'Stations in view' }, value: rows.filter((r) => r.kind === 'station').length },
  ],
  story: (s, p, lang) => (lang === 'ro' ? `${p.name.ro}: ${s[0].value} linii și ${s[1].value} stații, ca schemă.` : `${p.name.en}: ${s[0].value} lines and ${s[1].value} stations, as a diagram.`),
};

export default retea;
