// M8 - what people report: noise complaints to the city, counted on a 100 m grid (Manhattan: NYC 311).
import type { OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';

const sesizari: OdModule = {
  id: 'sesizari-zgomot',
  engine: 'p5-participation',
  title: { ro: 'Sesizari de zgomot (ultimul an)', en: 'Noise complaints (last 12 months)' },
  question: { ro: 'De unde se plang oamenii de zgomot?', en: 'Where do people complain about noise?' },
  appliesTo: ['oras', 'comuna', 'zona'],
  requires: ['noise-reports'],
  subunit: { metric: 'noise_reports', label: { ro: 'sesizari pe km² (numarul)', en: 'reports per km² (the count)' }, perKm2: true, noun: { ro: 'sesizari', en: 'reports' } },
  credits: (place) => [place.sources['noise-reports']?.credit ?? 'osm'],
  layers: (t) => [{
    id: 'sesizari-zgomot', type: 'circle', source: 'noise-reports', 'source-layer': 'reports',
    paint: {
      'circle-color': t.mode === 'dark' ? '#ff6b9d' : '#c2185b',
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, ['*', 0.4, ['sqrt', ['get', 'n']]], 15, ['*', 2.2, ['sqrt', ['get', 'n']]]] as never,
      'circle-opacity': 0.45, 'circle-blur': 0.6,
    },
  }],
  legend: (t) => [{ label: { ro: 'sesizari pe 100 m (marimea = numarul)', en: 'complaints per 100 m (size = count)' }, color: t.mode === 'dark' ? '#ff6b9d' : '#c2185b', kind: 'point' as const }],
  rows: (features) => {
    const byId = new Map<string, Row>();
    for (const f of features) {
      const p = f.properties as Record<string, string | number | null>;
      if (!byId.has(String(p.id))) byId.set(String(p.id), { id: String(p.id), n: Number(p.n) });
    }
    return [...byId.values()];
  },
  listView: (rows, lang) => ({
    caption: { ro: 'Celulele cu cele mai multe sesizari din zona vizibila', en: 'Cells with the most complaints in view' },
    columns: [{ key: 'id', label: { ro: 'Celula (lat/lon)', en: 'Cell (lat/lon)' } }, { key: 'n', label: { ro: lang === 'ro' ? 'Sesizari' : 'Complaints', en: 'Complaints' }, format: 'number' }],
    rows: [...rows].sort((a, b) => Number(b.n) - Number(a.n)).slice(0, 30),
  }),
  stats: (rows): Stat[] => [
    { label: { ro: 'Sesizari in zona vizibila', en: 'Complaints in view' }, value: rows.reduce((a, r) => a + Number(r.n), 0) },
    { label: { ro: 'Celule de 100 m', en: '100 m cells' }, value: rows.length },
  ],
  story: (s, p, lang) => lang === 'ro' ? `${p.name.ro}: ${s[0].value} sesizari de zgomot in zona vizibila, in ultimul an.` : `${p.name.en}: ${s[0].value} noise complaints in view, in the last 12 months.`,
};

export default sesizari;
