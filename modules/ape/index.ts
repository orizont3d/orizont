import type { OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';

const WATER = { light: '#1f7fb0', dark: '#4fd1f0' };

/** The colour at `share` (0 shallow .. 1 deep) of the theme's water ramp (fx.water.ramp), or null without one. */
function rampAt(t: Parameters<OdModule['layers']>[0], share: number): string | null {
  const ramp = (t.fx?.water?.ramp ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  return ramp.length ? ramp[Math.min(ramp.length - 1, Math.round(share * (ramp.length - 1)))] : null;
}
/** Water lines by class (ditch, stream, canal, river) and areas by kind (pond, lake, river), shallow to deep. */
function lineColor(t: Parameters<OdModule['layers']>[0]) {
  return rampAt(t, 0) ? ['match', ['get', 'kind'], 'sant', rampAt(t, 0.15), 'parau', rampAt(t, 0.3), 'canal', rampAt(t, 0.55), 'rau', rampAt(t, 0.85), rampAt(t, 0.5)] as never : WATER[t.mode];
}
function areaColor(t: Parameters<OdModule['layers']>[0]) {
  return rampAt(t, 0) ? ['match', ['get', 'kind'], ['pond', 'basin'], rampAt(t, 0.35), ['lake', 'reservoir', 'water'], rampAt(t, 0.7), 'river', rampAt(t, 0.85), rampAt(t, 0.6)] as never : WATER[t.mode];
}

const ape: OdModule = {
  id: 'ape',
  engine: 'g3-terrain',
  title: { ro: 'Apele, văzute și ascunse', en: 'Waters, seen and hidden' },
  question: { ro: 'Pe unde curge apa prin oraș, și pe unde curge pe dedesubt?', en: 'Where does water run through the city, and where does it run underneath?' },
  appliesTo: ['oras', 'comuna', 'zona'],
  requires: ['water'],
  credits: (place) => [place.sources.water?.credit ?? 'osm'],
  layers: (t) => [
    { id: 'ape-lacuri', type: 'fill', source: 'water', 'source-layer': 'areas', paint: { 'fill-color': areaColor(t), 'fill-opacity': rampAt(t, 0) ? 0.85 : 0.45 } },
    {
      id: 'ape-halo', type: 'line', source: 'water', 'source-layer': 'lines', filter: ['==', ['get', 'hidden'], 0],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': lineColor(t), 'line-width': ['match', ['get', 'kind'], 'rau', 14, 'canal', 8, 5] as never, 'line-blur': 6, 'line-opacity': t.mode === 'dark' ? 0.5 : 0.25 },
    },
    {
      id: 'ape', type: 'line', source: 'water', 'source-layer': 'lines', filter: ['==', ['get', 'hidden'], 0],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': lineColor(t), 'line-width': ['match', ['get', 'kind'], 'rau', 3, 'canal', 2, 1.2] as never, 'line-opacity': 0.95 },
    },
    {
      // The hidden ones: dashed, brighter, as if glowing through the ground.
      id: 'ape-ascunse', type: 'line', source: 'water', 'source-layer': 'lines', filter: ['==', ['get', 'hidden'], 1],
      paint: { 'line-color': t.mode === 'dark' ? '#d2fa23' : '#c2185b', 'line-width': 2.5, 'line-dasharray': [1.5, 2] as never, 'line-opacity': 0.95 },
    },
    {
      // The names on the curve of the water (N11): rivers and canals that have one, italic and letter-spaced, repeated
      // along the course; the basemap's own water names are styled the same way (fx.waterLabels).
      id: 'ape-nume', type: 'symbol', source: 'water', 'source-layer': 'lines', minzoom: 11,
      filter: ['all', ['has', 'name'], ['!=', ['get', 'name'], ''], ['in', ['get', 'kind'], ['literal', ['rau', 'canal', 'parau']]]],
      layout: {
        'symbol-placement': 'line', 'symbol-spacing': t.fx?.waterLabels?.spacing ?? 450, 'text-field': ['get', 'name'],
        'text-font': [t.fx?.waterLabels?.font ?? 'Noto Sans Italic'], 'text-letter-spacing': t.fx?.waterLabels?.letterSpacing ?? 0.2,
        'text-size': ['interpolate', ['linear'], ['zoom'], 11, (t.fx?.waterLabels?.size ?? 11.5) * 0.85, 14, t.fx?.waterLabels?.size ?? 11.5, 18, (t.fx?.waterLabels?.size ?? 11.5) * 1.35],
        'text-rotation-alignment': 'map', 'text-pitch-alignment': 'viewport', 'text-max-angle': 30,
      },
      paint: { 'text-color': t.fx?.waterLabels?.color || (t.mode === 'dark' ? '#bfe9fa' : '#1b5f85'), 'text-opacity': t.fx?.waterLabels?.opacity ?? 0.9, 'text-halo-color': t.palette.bg, 'text-halo-width': 1.3 },
    },
  ],
  legend: (t) => [
    ...(rampAt(t, 0) ? [
      { label: { ro: 'pârâu, șanț', en: 'stream, ditch' }, color: rampAt(t, 0.3)!, kind: 'line' as const },
      { label: { ro: 'canal', en: 'canal' }, color: rampAt(t, 0.55)!, kind: 'line' as const },
      { label: { ro: 'râu', en: 'river' }, color: rampAt(t, 0.85)!, kind: 'line' as const },
    ] : [{ label: { ro: 'râu, pârâu, canal', en: 'river, stream, canal' }, color: WATER[t.mode], kind: 'line' as const }]),
    { label: { ro: 'curge ascuns (canalizat, acoperit)', en: 'runs hidden (culverted, covered)' }, color: t.mode === 'dark' ? '#d2fa23' : '#c2185b', kind: 'dashed' as const },
    { label: { ro: 'lacuri, bălți', en: 'lakes, ponds' }, color: rampAt(t, 0.7) ?? WATER[t.mode], kind: 'fill' },
  ],
  rows: (features) => {
    const byId = new Map<string, Row>();
    for (const f of features) {
      if (f.layer.id !== 'od:ape' && f.layer.id !== 'od:ape-ascunse') continue;
      const p = f.properties as Record<string, string | number | null>;
      if (!byId.has(String(p.id))) byId.set(String(p.id), { id: String(p.id), name: p.name ?? null, kind: p.kind ?? null, hidden: Number(p.hidden) });
    }
    return [...byId.values()];
  },
  listView: (rows, lang) => {
    const byName = new Map<string, { kind: string; hidden: number; n: number }>();
    for (const r of rows) {
      const key = r.name ? String(r.name) : (lang === 'ro' ? 'fără nume' : 'unnamed');
      const g = byName.get(key) ?? { kind: String(r.kind), hidden: 0, n: 0 };
      byName.set(key, { kind: g.kind, hidden: g.hidden + Number(r.hidden), n: g.n + 1 });
    }
    return {
      caption: { ro: 'Apele din zona vizibilă', en: 'Waters in view' },
      columns: [{ key: 'label', label: { ro: 'Apa', en: 'Water' } }, { key: 'kind', label: { ro: 'Tip', en: 'Kind' } }, { key: 'hiddenLabel', label: { ro: 'Ascunsă?', en: 'Hidden?' } }],
      rows: [...byName.entries()].sort((a, b) => b[1].hidden - a[1].hidden || b[1].n - a[1].n).slice(0, 40)
        .map(([name, g]) => ({ id: name, label: name, kind: g.kind, hiddenLabel: g.hidden ? (lang === 'ro' ? 'parțial sub pământ' : 'partly underground') : '-' })),
    };
  },
  stats: (rows): Stat[] => [
    { label: { ro: 'Cursuri de apă în zonă', en: 'Watercourses in view' }, value: rows.length },
    { label: { ro: 'Segmente ascunse', en: 'Hidden segments' }, value: rows.filter((r) => Number(r.hidden) === 1).length },
  ],
  story: (s, p, lang) => lang === 'ro' ? `${p.name.ro}: ${s[0].value} cursuri de apă în zona vizibilă, ${s[1].value} segmente curg ascunse.` : `${p.name.en}: ${s[0].value} watercourses in view, ${s[1].value} segments run hidden.`,
};

export default ape;
