// How often the trains pass, stretch by stretch: the timetable's departures between 8:00 and 9:00 on a weekday, both
// directions, as the width of a straight line between two neighbouring stations (not the track's course), the routes
// on it in the list. The MTA's GTFS, non-commercial (B): the public lab only.
import type { OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';

const frecventa: OdModule = {
  id: 'frecventa',
  engine: 'g5-people',
  title: { ro: 'Cat de des trec trenurile', en: 'How often the trains pass' },
  question: { ro: 'Pe unde trec cele mai multe trenuri intr-o ora de dimineata?', en: 'Where do the most trains pass in a morning hour?' },
  appliesTo: ['oras'],
  requires: ['segments'],
  credits: (place) => [place.sources.segments?.credit ?? 'mta'],
  limits: {
    ro: 'Plecările din orar între 8:00 și 9:00 într-o zi lucrătoare, în ambele sensuri, pe fiecare tronson dintre două stații vecine; linie dreaptă între stații, nu traseul șinei. Orarul, nu trenurile care au circulat.',
    en: 'The timetable\'s departures between 8:00 and 9:00 on a weekday, both directions, on each stretch between two neighboring stations; a straight line between the stations, not the track. The timetable, not the trains that ran.',
  },
  layers: (t) => {
    const accent = t.ui?.['accent-graphic'] ?? t.palette.accent;
    return [
      { id: 'frecventa', type: 'line', source: 'segments', layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': accent, 'line-opacity': 0.85, 'line-width': ['interpolate', ['linear'], ['get', 'tph'], 0, 0.5, 20, 2, 40, 5, 80, 11] as never } },
    ];
  },
  legend: (t) => [
    { label: { ro: '10 trenuri pe ora', en: '10 trains an hour' }, color: t.ui?.['accent-graphic'] ?? t.palette.accent, kind: 'line' },
    { label: { ro: 'grosimea crește până la ~80 pe oră (ambele sensuri)', en: 'the width grows to ~80 an hour (both directions)' }, color: t.ui?.['accent-graphic'] ?? t.palette.accent, kind: 'line' },
  ],
  rows: (features) => {
    const by = new Map<string, Row>();
    for (const f of features) {
      if (f.layer.id !== 'od:frecventa') continue;
      const p = f.properties as Record<string, string | number | null>;
      const id = `${p.from}|${p.to}`;
      if (!by.has(id)) by.set(id, { id, stretch: `${p.from} - ${p.to}`, tph: p.tph ?? null, routes: p.routes ?? null });
    }
    return [...by.values()];
  },
  listView: (rows) => ({
    caption: { ro: 'Tronsoanele din zona vizibila, cele mai circulate intai', en: 'Stretches in view, the busiest first' },
    columns: [
      { key: 'stretch', label: { ro: 'Tronson', en: 'Stretch' } },
      { key: 'tph', label: { ro: 'Trenuri 8-9', en: 'Trains 8-9' }, format: 'number' },
      { key: 'routes', label: { ro: 'Linii', en: 'Routes' } },
    ],
    rows: [...rows].sort((a, b) => Number(b.tph) - Number(a.tph)).slice(0, 100),
  }),
  stats: (rows): Stat[] => [
    { label: { ro: 'Tronsoane in zona vizibila', en: 'Stretches in view' }, value: rows.length },
    { label: { ro: 'Cel mai circulat, trenuri pe ora', en: 'Busiest, trains an hour' }, value: rows.length ? Math.max(...rows.map((r) => Number(r.tph))) : null },
  ],
  story: (s, p, lang) => (lang === 'ro' ? `${p.name.ro}: ${s[0].value} tronsoane, cel mai circulat cu ${s[1].value} trenuri pe ora.` : `${p.name.en}: ${s[0].value} stretches, the busiest with ${s[1].value} trains an hour.`),
};

export default frecventa;
