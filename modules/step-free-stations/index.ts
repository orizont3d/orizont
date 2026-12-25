// The subway stations by step-free access, as the MTA lists them (MTA Subway Stations, NY State Open Data): one point
// per stop of the list, one row per station (station_id, the MTA's own count), colored by `ada`: full, partial (one
// direction only, the note says which), none. Only what the list says: an elevator out of service today is not in it.
import type { LegendItem, OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';
import type { Lang } from '../../apps/viewer/src/core/types.ts';

/** The three classes with their colors (Okabe-Ito blue, yellow, vermilion: apart for color-blind eyes, none of them a
 *  gray, which the app keeps for "no data"). A story's own key repeats them. */
export const STEP_FREE_CLASSES: { key: 'full' | 'partial' | 'none'; color: string; label: Record<Lang, string> }[] = [
  { key: 'full', color: '#0072b2', label: { ro: 'Fără scări, în ambele direcții', en: 'Step-free, both directions' } },
  { key: 'partial', color: '#f0e442', label: { ro: 'Fără scări, într-o singură direcție', en: 'Step-free, one direction only' } },
  { key: 'none', color: '#d55e00', label: { ro: 'Doar cu scări', en: 'Stairs only' } },
];
/** A value outside the three classes: drawn hollow, never as one of the classes. */
export const STEP_FREE_UNKNOWN = '#ffffff';

const labelOf = (key: unknown, lang: Lang) => STEP_FREE_CLASSES.find((c) => c.key === key)?.label[lang] ?? (lang === 'ro' ? 'necunoscut' : 'unknown');

const stepFreeStations: OdModule = {
  id: 'step-free-stations',
  engine: 'g5-people',
  title: { ro: 'Stații de metrou fără scări', en: 'Step-free subway stations' },
  question: { ro: 'În ce stații de metrou ajungi fără scări?', en: 'Which subway stations can you reach without stairs?' },
  appliesTo: ['oras'],
  requires: ['stations-ada'],
  credits: () => ['mta-stations'],
  limits: {
    ro: 'Lista spune unde există un traseu fără scări, nu dacă liftul merge azi: lifturile scoase din funcțiune nu sunt incluse. Stațiile sunt numărate ca în lista MTA, fiecare stație a unui complex separat.',
    en: 'The list says where a step-free route exists, not whether its elevator works today: elevator outages are not included. Stations are counted as the MTA lists them, each station of a complex on its own.',
  },
  layers: (t) => [
    { id: 'step-free-stations', type: 'circle', source: 'stations-ada',
      paint: {
        'circle-color': ['match', ['get', 'ada'], ...STEP_FREE_CLASSES.flatMap((c) => [c.key, c.color]), STEP_FREE_UNKNOWN] as never,
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 3, 13, 5.5, 16, 9] as never,
        // A light theme rims the points in ink, so the yellow keeps 3:1 against a light ground (WCAG 1.4.11).
        'circle-stroke-color': t.mode === 'dark' ? t.palette.bg : (t.ui?.['text-primary'] ?? t.palette.ink), 'circle-stroke-width': 1.2,
      } },
    { id: 'step-free-stations-name', type: 'symbol', source: 'stations-ada', minzoom: 14,
      layout: { 'text-field': ['get', 'name'] as never, 'text-font': t.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 14, 'text-offset': [0, 1.1], 'text-anchor': 'top', 'text-max-width': 9, 'text-optional': true },
      paint: { 'text-color': t.ui?.['text-primary'] ?? t.palette.ink, 'text-halo-color': t.palette.bg, 'text-halo-width': 1.4 } },
  ],
  legend: (): LegendItem[] => STEP_FREE_CLASSES.map((c) => ({ label: c.label, color: c.color, kind: 'point' as const })),
  rows: (features) => {
    // One row per station (station_id, the MTA's count). A point is one stop of the file (one GTFS stop): two stations
    // stand on two stops each (145 St, W 4 St-Wash Sq). A station's access is its stops' together: all full = full,
    // all none = none, a mix = partial (the pipeline's rule for the manifest's counts).
    const byId = new Map<string, Row>();
    const stopsOf = new Map<string, Set<string>>();
    for (const f of features) {
      if (f.layer.id !== 'od:step-free-stations') continue;
      const p = f.properties as Record<string, string | number | null>;
      const id = String(p.station_id);
      const stop = `${p.gtfs_stop_id ?? ''}|${p.routes ?? ''}`;
      const r = byId.get(id);
      if (!r) { byId.set(id, { id, name: p.name ?? null, routes: p.routes ?? null, ada: p.ada ?? null, note: p.ada_notes ?? null }); stopsOf.set(id, new Set([stop])); continue; }
      const stops = stopsOf.get(id)!;
      if (stops.has(stop)) continue;
      stops.add(stop);
      if (p.routes && !String(r.routes ?? '').split(' ').includes(String(p.routes))) r.routes = [r.routes, p.routes].filter(Boolean).join(' ');
      if (r.ada !== p.ada) r.ada = 'partial';
      if (p.ada_notes && p.ada_notes !== r.note) r.note = [r.note, p.ada_notes].filter(Boolean).join('; ');
    }
    return [...byId.values()];
  },
  listView: (rows, lang) => ({
    caption: { ro: 'Stațiile de metrou din zona vizibilă', en: 'Subway stations in view' },
    columns: [
      { key: 'name', label: { ro: 'Stație', en: 'Station' } }, { key: 'routes', label: { ro: 'Linii', en: 'Routes' } },
      { key: 'access', label: { ro: 'Acces fără scări', en: 'Step-free access' } }, { key: 'note', label: { ro: 'Notă MTA', en: 'MTA note' } },
    ],
    rows: rows.map((r): Row => ({ ...r, access: labelOf(r.ada, lang) })).sort((a, b) => String(a.name).localeCompare(String(b.name)) || String(a.routes).localeCompare(String(b.routes))),
  }),
  stats: (rows): Stat[] => [
    { label: { ro: 'Stații în zona vizibilă', en: 'Stations in view' }, value: rows.length },
    ...STEP_FREE_CLASSES.map((c) => ({ label: c.label, value: rows.filter((r) => r.ada === c.key).length })),
  ],
  distribution: (rows, _t, lang) => STEP_FREE_CLASSES.map((c) => ({ label: c.label[lang], value: rows.filter((r) => r.ada === c.key).length, color: c.color })).filter((d) => d.value > 0),
  story: (s, p, lang) => (lang === 'ro'
    ? `${p.name.ro}: ${s[0].value} stații de metrou în zona vizibilă, ${s[1].value} fără scări în ambele direcții, ${s[2].value} într-o singură direcție, ${s[3].value} doar cu scări. Lifturile scoase din funcțiune nu sunt incluse.`
    : `${p.name.en}: ${s[0].value} subway stations in view, ${s[1].value} step-free in both directions, ${s[2].value} in one direction only, ${s[3].value} with stairs only. Elevator outages are not included.`),
};

export default stepFreeStations;
