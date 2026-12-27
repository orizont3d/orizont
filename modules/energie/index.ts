import type { OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';

// The day theme's data colours darker in the same hues, >= 3:1 on #f3ead6; night unchanged
export const GLOW = { light: '#b07a00', dark: '#ffd166' };
// The night's roofs in a muted gold close to the pulses' halo as it is seen (#b4964d: dE 1.8
// drawn under the white light), apart from the lines' yellow (OKLab dE 18.2, 18.2 for deuteranopia; 7.4:1 on #040e14);
// first #ffb000 ("too intense"); the day theme's unchanged
export const SOLAR = { light: '#d9480f', dark: '#dcb562' };
export const ROOF_CAP = 0.25;
/** The list's order: plants and substations first, then the lines by kind, the rest after. */
const ORDER = ['plant', 'substation', 'line', 'cable', 'minor_line', 'transformer', 'generator'];
const rank = (r: Row): number => { const i = ORDER.indexOf(String(r.lineKind ?? r.kind)); return i < 0 ? ORDER.length : i; };

export function powerLegend(t: { mode: 'light' | 'dark' }, publicData: boolean) {
  return publicData
    ? [
      { label: { ro: 'linii electrice', en: 'power lines' }, color: GLOW[t.mode], kind: 'line' as const },
      { label: { ro: 'stații, centrale, generatoare', en: 'substations, plants, generators' }, color: GLOW[t.mode], kind: 'point' as const },
      { label: { ro: 'acoperiș cu potențial solar; generatoare solare', en: 'roof with solar potential; solar generators' }, color: SOLAR[t.mode], kind: 'fill' as const },
    ]
    : [
      // the width follows the OSM kind (line, cable, minor line); the voltage is not read, the public data does not carry it.
      { label: { ro: 'linii electrice (grosimea = tipul: linie, cablu, linie minoră)', en: 'power lines (width = kind: line, cable, minor line)' }, color: GLOW[t.mode], kind: 'line' as const },
      { label: { ro: 'stații, centrale, transformatoare', en: 'substations, plants, transformers' }, color: GLOW[t.mode], kind: 'point' as const },
      { label: { ro: 'acoperiș cu potențial solar; generatoare solare', en: 'roof with solar potential; solar generators' }, color: SOLAR[t.mode], kind: 'fill' as const },
    ];
}

const energie: OdModule = {
  id: 'energie',
  engine: 'p3-scenario',
  title: { ro: 'Energia', en: 'Energy' },
  question: { ro: 'Pe unde vine curentul, și cât ar putea face orașul singur?', en: 'Where does the power come from, and how much could the city make itself?' },
  appliesTo: ['oras', 'comuna', 'zona'],
  requires: ['power', 'buildings'],
  subunit: { metric: 'power_nodes', label: { ro: 'noduri de rețea pe km² (numărul)', en: 'grid nodes per km² (the count)' }, perKm2: true, noun: { ro: 'noduri', en: 'nodes' } },
  // Where the place names the day's one source line (grid, yield, city hall counter), that line; else OpenStreetMap and PVGIS.
  credits: (place) => (place.credits['power-sources'] ? ['power-sources'] : [place.sources.power?.credit ?? 'osm', 'pvgis']),
  layers: (t) => [
    {
      id: 'energie-acoperisuri', type: 'fill-extrusion', source: 'buildings', 'source-layer': 'buildings', minzoom: 12,
      filter: ['any', ['==', ['get', 'roof'], 'flat'], ['>=', ['coalesce', ['get', 'fp_ha'], 0], 0.05]],
      paint: {
        'fill-extrusion-base': ['coalesce', ['get', 'h'], 9] as never,
        'fill-extrusion-height': ['+', ['coalesce', ['get', 'h'], 9], ROOF_CAP] as never,
        'fill-extrusion-color': SOLAR[t.mode], 'fill-extrusion-opacity': 1, 'fill-extrusion-vertical-gradient': false,
      },
    },
    {
      id: 'energie-halo', type: 'line', source: 'power', 'source-layer': 'lines',
      paint: { 'line-color': GLOW[t.mode], 'line-width': ['match', ['get', 'kind'], 'line', 10, 'cable', 7, 4] as never, 'line-blur': 6, 'line-opacity': t.mode === 'dark' ? 0.6 : 0.3 },
    },
    {
      id: 'energie', type: 'line', source: 'power', 'source-layer': 'lines',
      paint: { 'line-color': GLOW[t.mode], 'line-width': ['match', ['get', 'kind'], 'line', 2, 'cable', 1.4, 0.8] as never, 'line-opacity': 0.95 },
    },
    {
      id: 'energie-noduri', type: 'circle', source: 'power', 'source-layer': 'nodes',
      paint: {
        'circle-color': ['case', ['==', ['get', 'source'], 'solar'], SOLAR[t.mode], GLOW[t.mode]] as never,
        'circle-radius': ['match', ['get', 'kind'], 'plant', 7, 'substation', 5, 3] as never,
        'circle-stroke-color': t.palette.bg, 'circle-stroke-width': 1,
      },
    },
  ],
  // the flag read where it is used (as LayerPanel and VideoExport do), not imported: a module loaded with the content
  // must not fix core/public-build before a test sets VITE_PUBLIC; the build replaces it as a constant all the same
  legend: (t) => powerLegend(t, import.meta.env.VITE_PUBLIC === '1'),
  rows: (features) => {
    const byId = new Map<string, Row>();
    for (const f of features) {
      const p = f.properties as Record<string, string | number | null>;
      const kind = f.layer.id === 'od:energie' ? 'line' : f.layer.id === 'od:energie-noduri' ? String(p.kind) : f.layer.id === 'od:energie-acoperisuri' ? 'roof' : null;
      if (!kind) continue;
      // The public power tiles carry no OSM id. A node is then known by its kind and its place; a line, cut at every
      // tile edge, cannot be told from its pieces, so it is not counted one by one (null over wrong): one `unnumbered`
      // row says lines are in view, the list leaves it out, the count is null.
      const pt = (f.geometry as { type?: string; coordinates?: number[] } | undefined)?.type === 'Point' ? (f.geometry as { coordinates: number[] }).coordinates : null;
      const key = p.id != null ? String(p.id) : kind === 'line' ? 'line:unnumbered' : pt ? `${kind}@${pt[0].toFixed(5)},${pt[1].toFixed(5)}` : null;
      if (key === null || byId.has(key)) continue;
      byId.set(key, { id: key, kind, name: p.name ?? null, lineKind: kind === 'line' ? String(p.kind ?? 'line') : null, source: p.source ?? null, ha: Number(p.fp_ha ?? 0), ...(key === 'line:unnumbered' ? { unnumbered: 1 } : {}) });
    }
    return [...byId.values()];
  },
  listView: (rows, lang) => ({
    caption: { ro: 'Rețeaua electrică din zona vizibilă', en: 'The power network in view' },
    columns: [
      { key: 'label', label: { ro: 'Element', en: 'Element' } },
      { key: 'kindLabel', label: { ro: 'Tip', en: 'Kind' } },
    ],
    rows: rows.filter((r) => r.kind !== 'roof' && !r.unnumbered).sort((a, b) => rank(a) - rank(b)).slice(0, 40).map((r) => ({
      ...r, label: r.name ?? (lang === 'ro' ? 'fără nume' : 'unnamed'),
      kindLabel: ({ line: { ro: 'linie', en: 'line' }, cable: { ro: 'cablu', en: 'cable' }, minor_line: { ro: 'linie minoră', en: 'minor line' }, substation: { ro: 'stație', en: 'substation' }, plant: { ro: 'centrală', en: 'plant' }, generator: { ro: 'generator', en: 'generator' }, transformer: { ro: 'transformator', en: 'transformer' } } as Record<string, { ro: string; en: string }>)[String(r.lineKind ?? r.kind)]?.[lang] ?? String(r.lineKind ?? r.kind),
    })),
  }),
  stats: (rows): Stat[] => [
    { label: { ro: 'Linii electrice în zonă', en: 'Power lines in view' }, value: rows.some((r) => r.unnumbered) && !rows.some((r) => r.kind === 'line' && !r.unnumbered) ? null : rows.filter((r) => r.kind === 'line' && !r.unnumbered).length },
    { label: { ro: 'Stații și centrale', en: 'Substations and plants' }, value: rows.filter((r) => r.kind === 'substation' || r.kind === 'plant').length },
    { label: { ro: 'Acoperișuri cu potențial solar', en: 'Roofs with solar potential' }, value: Math.round(rows.filter((r) => r.kind === 'roof').reduce((a, r) => a + Number(r.ha), 0)), unit: 'ha' },
  ],
  story: (s, p, lang) => lang === 'ro'
    ? `${p.name.ro}: ${s[0].value === null ? '' : `${s[0].value} linii si `}${s[1].value} stații în zona vizibilă; ${s[2].value} ha de acoperișuri cu potențial solar.`
    : `${p.name.en}: ${s[0].value === null ? '' : `${s[0].value} lines and `}${s[1].value} substations in view; ${s[2].value} ha of roofs with solar potential.`,
};

export default energie;
