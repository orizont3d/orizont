// M - climbing in a natural place: the climbing zones as points sized by their number of routes, and the routes in
// the table (name, pitches or length, grade, year, first ascensionists, state), from a curated list kept with the
// place. For Cheile Aiudului: the list published on cheileaiudului.ro in 2012; the zone points are approximate.
import type { OdModule, Row, Stat } from '@orizont3d/viewer/core/module.ts';

const catarare: OdModule = {
  id: 'catarare',
  engine: 'g5-people',
  title: { ro: 'Cățărare: zone și trasee', en: 'Climbing: zones and routes' },
  question: { ro: 'Unde se cațără aici și ce trasee sunt?', en: 'Where do people climb here, and which routes?' },
  appliesTo: ['zona'],
  requires: ['climbing'],
  credits: () => ['cheileaiudului'],
  layers: (t) => {
    const c = t.mode === 'dark' ? '#ff8a3d' : '#c2410c';
    return [
      { id: 'catarare-halou', type: 'circle', source: 'climbing', filter: ['==', ['get', 'type'], 'zone'],
        paint: { 'circle-color': c, 'circle-radius': ['*', 5.8, ['sqrt', ['max', 1, ['coalesce', ['get', 'routes'], 1]]]] as never, 'circle-blur': 1, 'circle-opacity': 0.4 } },
      { id: 'catarare', type: 'circle', source: 'climbing', filter: ['==', ['get', 'type'], 'route'],
        paint: { 'circle-color': c, 'circle-radius': 0.1, 'circle-opacity': 0 } },
      { id: 'catarare-zone', type: 'circle', source: 'climbing', filter: ['==', ['get', 'type'], 'zone'],
        // The circle's AREA follows the number of routes (radius by the square root), not its radius (course audit, V6).
        paint: { 'circle-color': c, 'circle-radius': ['*', 2.2, ['sqrt', ['max', 1, ['coalesce', ['get', 'routes'], 1]]]] as never, 'circle-stroke-color': t.palette.bg, 'circle-stroke-width': 1.5 } },
      { id: 'catarare-nume', type: 'symbol', source: 'climbing', filter: ['==', ['get', 'type'], 'zone'],
        layout: { 'text-field': ['concat', ['get', 'zone'], '\n', ['to-string', ['get', 'routes']], ' trasee'] as never, 'text-font': t.fonts?.labels ?? ['Noto Sans Regular'],
          'text-size': 12, 'text-offset': [0, 1.3], 'text-anchor': 'top', 'text-allow-overlap': false },
        paint: { 'text-color': t.palette.ink, 'text-halo-color': t.palette.bg, 'text-halo-width': 1.5 } },
    ];
  },
  legend: (t) => [
    { label: { ro: 'zona de cățărare (mărimea = numărul de trasee); poziție aproximativă', en: 'climbing zone (size = number of routes); approximate position' }, color: t.mode === 'dark' ? '#ff8a3d' : '#c2410c', kind: 'point' },
  ],
  rows: (features) => {
    const out = new Map<string, Row>();
    for (const f of features) {
      if (f.layer.id !== 'od:catarare') continue;
      const p = f.properties as Record<string, string | number | null>;
      if (!out.has(String(p.id))) out.set(String(p.id), { id: String(p.id), zone: p.zone ?? null, nr: p.nr ?? null, name: p.name ?? null, pitches: p.pitches ?? null, grade: p.grade ?? null, rank: p.rank ?? null, year: p.year ?? null, authors: p.authors ?? null, state: p.state ?? null });
    }
    return [...out.values()];
  },
  listView: (rows) => ({
    caption: { ro: 'Traseele din zona vizibilă (lista cheileaiudului.ro, 2012)', en: 'Routes in view (the cheileaiudului.ro list, 2012)' },
    columns: [
      { key: 'zone', label: { ro: 'Zona', en: 'Zone' } },
      { key: 'name', label: { ro: 'Traseu', en: 'Route' } },
      { key: 'grade', label: { ro: 'Grad', en: 'Grade' } },
      { key: 'pitches', label: { ro: 'Lungimi de coardă / m', en: 'Pitches / m' } },
      { key: 'year', label: { ro: 'Anul', en: 'Year' } },
      { key: 'authors', label: { ro: 'Autori', en: 'First ascent' } },
      { key: 'state', label: { ro: 'Stare (2012)', en: 'State (2012)' } },
    ],
    rows: [...rows].sort((a, b) => String(a.zone).localeCompare(String(b.zone)) || Number(a.nr) - Number(b.nr)),
  }),
  stats: (rows): Stat[] => {
    const ranks = rows.map((r) => r.rank).filter((v): v is number => typeof v === 'number');
    return [
      { label: { ro: 'Trasee în zona vizibilă', en: 'Routes in view' }, value: rows.length },
      { label: { ro: 'Zone', en: 'Zones' }, value: new Set(rows.map((r) => r.zone)).size },
      { label: { ro: 'Cel mai greu (UIAA)', en: 'Hardest (UIAA)' }, value: ranks.length ? Math.max(...ranks) : null },
    ];
  },
  story: (s, p, lang) => {
    const [n, z] = s.map((x) => x.value);
    return lang === 'ro' ? `${p.name.ro}: ${n} trasee de cățărare în ${z} zone în zona vizibilă.` : `${p.name.en}: ${n} climbing routes in ${z} zones in view.`;
  },
};

export default catarare;
