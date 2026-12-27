import type { OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';
import { KEY_HOURS, KEY_SHIFTS, VOLUME_STOPS } from '../../apps/viewer/src/core/noise-volume.ts';
import { TRAFFIC_CLASSES } from '../../apps/viewer/src/core/noise-waves.ts';
import { ESTIMATE_BANDS } from '../../apps/viewer/src/core/sound-legend.ts';

/** A street's level at each key hour of the sea of sound: the roads move with the hourly traffic model (never
 *  above their daytime value, never under 40 dB), rail and runways keep theirs. */
const atKey = (db: number, cls: string, i: number) => (TRAFFIC_CLASSES.includes(cls) ? Math.max(40, Math.min(db, Math.round(db + KEY_SHIFTS[i]))) : db);

// Roadside dB estimate -> colour and glow width. The glow stands for how far the sound carries.
// The same stops and colours as the sea of sound (core/noise-volume.ts): one legend for both.
const RAMP = VOLUME_STOPS.map(([, c]) => c);
const STOPS = VOLUME_STOPS.map(([d]) => d);
// The streets in the 5 dB bands of the isophones (core/sound-legend.ts
// ESTIMATE_BANDS), the same colours as the legend, the fog and the wave; the cloud keeps its own ramp.
const colour = ['step', ['get', 'db'], ESTIMATE_BANDS[0][1], ...ESTIMATE_BANDS.slice(1).flatMap(([d, c]) => [d, c])];
void STOPS; void RAMP;

const zgomot: OdModule = {
  id: 'zgomot',
  engine: 'g4-environment',
  title: { ro: 'Zgomotul străzilor (estimat)', en: 'Street noise (estimated)' },
  question: { ro: 'Unde e orașul cel mai zgomotos, și unde e liniște?', en: 'Where is the city loudest, and where is it quiet?' },
  // An estimate resting on assumed figures, not a model on measured data.
  certainty: 'foreseeable',
  appliesTo: ['oras', 'comuna', 'zona'],
  requires: ['noise'],
  subunit: { metric: 'noise_db', label: { ro: 'zgomot mediu (estimat)', en: 'mean noise (estimated)' }, unit: 'dB' },
  credits: (place) => [place.sources.noise?.credit ?? 'osm'],
  // What the model leaves out, what it starts from, how far it is from a measurement.
  simulation: {
    ro: ['Nu include traficul real, viteza, ecranarea de către clădiri și relieful.', 'Pornește de la niveluri presupuse de noi pentru fiecare clasă de drum din OpenStreetMap (de la 45 dB pe o stradă pietonală la 80 dB pe autostradă), nu luate dintr-o măsurătoare.', 'Nu e comparată cu măsurători: harta oficială a orașului (HCL 680/2025) nu e date deschise, deci abaterea nu o știm.'],
    en: ['It leaves out the real traffic, speed, the screening by buildings and the terrain.', 'It starts from levels assumed by us for each OpenStreetMap road class (from 45 dB on a pedestrian street to 80 dB on a motorway), not taken from a measurement.', 'It is not checked against measurements: the city\'s official map (HCL 680/2025) is not open data, so the deviation is unknown.'],
  },
  layers: (t) => [
    {
      id: 'zgomot-halo', type: 'line', source: 'noise', 'source-layer': 'noise', minzoom: 10,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': colour as never,
        // The glow kept as at 15 and the line only a little wider at 20, so the
        // road under the window is coloured and its cars and headlights still read
        // The small streets more discreet and thinner: under ~55 dB the glow is a narrow, faint line,
        // the loud roads keep their wide glow
        'line-width': ['interpolate', ['linear'], ['zoom'], 10, ['*', 0.08, ['-', ['get', 'db'], 40]], 15, ['interpolate', ['linear'], ['get', 'db'], 45, 2, 55, 6, 65, 32, 80, 64], 20, ['interpolate', ['linear'], ['get', 'db'], 45, 2.5, 55, 8, 65, 32, 80, 64]] as never,
        'line-blur': ['interpolate', ['linear'], ['zoom'], 10, 4, 15, 30] as never,
        'line-opacity': ['interpolate', ['linear'], ['get', 'db'], 50, t.mode === 'dark' ? 0.22 : 0.15, 60, t.mode === 'dark' ? 0.5 : 0.35] as never,
      },
    },
    {
      id: 'zgomot', type: 'line', source: 'noise', 'source-layer': 'noise', minzoom: 10,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': colour as never, 'line-width': ['interpolate', ['linear'], ['zoom'], 15, ['interpolate', ['linear'], ['get', 'db'], 45, 0.4, 55, 1.4, 65, 3, 80, 5], 20, ['interpolate', ['linear'], ['get', 'db'], 45, 1.5, 55, 3, 80, 10]] as never, 'line-opacity': ['interpolate', ['linear'], ['get', 'db'], 50, 0.6, 60, 0.9] as never },
    },
  ],
  legend: () => ESTIMATE_BANDS.map(([d, c], i) => { const n = ESTIMATE_BANDS[i + 1]?.[0]; const l = i === 0 ? 'under 50 dB' : n ? `${d}-${n} dB` : `${d} dB or more`; const r = i === 0 ? 'sub 50 dB' : n ? `${d}-${n} dB` : `${d} dB sau mai mult`; return { label: { en: l, ro: r }, color: c, kind: 'line' as const }; }),
  rows: (features) => {
    const byId = new Map<string, Row>();
    for (const f of features) {
      if (f.layer.id !== 'od:zgomot') continue;
      const p = f.properties as Record<string, string | number | null>;
      if (!byId.has(String(p.id))) byId.set(String(p.id), { id: String(p.id), name: p.name ?? null, cls: p.cls ?? null, db: Number(p.db), km: Number(p.km) });
    }
    return [...byId.values()];
  },
  listView: (rows, lang) => {
    const byName = new Map<string, { db: number; km: number; cls: string }>();
    for (const r of rows) {
      const key = r.name ? String(r.name) : (lang === 'ro' ? 'străzi fără nume' : 'unnamed streets');
      const g = byName.get(key) ?? { db: 0, km: 0, cls: '' };
      const louder = Number(r.db) > g.db;
      byName.set(key, { db: Math.max(g.db, Number(r.db)), km: g.km + Number(r.km), cls: louder ? String(r.cls ?? '') : g.cls });
    }
    return {
      caption: { ro: 'Cele mai zgomotoase străzi din zona vizibilă (estimat)', en: 'The loudest streets in view (estimated)' },
      columns: [
        { key: 'label', label: { ro: 'Stradă', en: 'Street' } },
        { key: 'db', label: { ro: '~dB', en: '~dB' }, format: 'number' },
        { key: 'km', label: { ro: 'km', en: 'km' }, format: 'number' },
        ...KEY_HOURS.map((h) => ({ key: `h${h}`, label: { ro: `~dB la ${h}:00 (estimat)`, en: `~dB at ${h}:00 (estimated)` }, format: 'number' as const })),
      ],
      rows: [...byName.entries()].sort((a, b) => b[1].db - a[1].db || b[1].km - a[1].km).slice(0, 40)
        .map(([name, g]) => ({ id: name, label: name, db: g.db, km: Math.round(g.km * 10) / 10, ...Object.fromEntries(KEY_HOURS.map((h, i) => [`h${h}`, atKey(g.db, g.cls, i)])) })),
    };
  },
  stats: (rows): Stat[] => {
    // One definition of loud and quiet, for the panel and the
    // clip. Loud = roads at 70 dB or more; quiet = under 53 dB (the estimate's own, the 30 km/h zones and the living and
    // pedestrian streets); the railway, the tram and the runway are counted apart, never inside either of them.
    const apart = (r: Row) => ['rail', 'tram', 'runway'].includes(String(r.cls));
    const km = (f: (r: Row) => boolean) => rows.filter(f).reduce((a, r) => a + Number(r.km), 0);
    const roads = km((r) => !apart(r)) || 1;
    return [
      { label: { ro: 'Drumuri și cale ferată în zona vizibilă', en: 'Roads and rail in view' }, value: Math.round(km(() => true)), unit: 'km' },
      { label: { ro: 'Drumuri zgomotoase (~70 dB sau mai mult)', en: 'Loud roads (~70 dB or more)' }, value: Math.round((100 * km((r) => !apart(r) && Number(r.db) >= 70)) / roads), unit: '%' },
      { label: { ro: 'Drumuri mai liniștite (sub 53 dB)', en: 'Quieter roads (under 53 dB)' }, value: Math.round((100 * km((r) => !apart(r) && Number(r.db) < 53)) / roads), unit: '%' },
      { label: { ro: 'Calea ferată (separat)', en: 'Railway (apart)' }, value: Math.round(km((r) => String(r.cls) === 'rail')), unit: 'km' },
    ];
  },
  distribution: (rows) => STOPS.map((s, i) => ({
    label: i === STOPS.length - 1 ? `>${s} dB` : `${s}-${STOPS[i + 1]} dB`,
    value: rows.filter((r) => Number(r.db) >= s && (i === STOPS.length - 1 || Number(r.db) < STOPS[i + 1])).reduce((a, r) => a + (Number(r.km) || 0), 0),
    color: RAMP[i],
  })).filter((d) => d.value > 0),
  gradient: () => ({ colors: RAMP, ticks: STOPS.map(String), unit: 'dB' }),
  story: (s, p, lang) => lang === 'ro'
    ? `${p.name.ro}: ${s[0].value} km de drumuri și cale ferată în zona vizibilă, ${s[1].value}% din drumuri zgomotoase (~70 dB sau mai mult), ${s[2].value}% mai liniștite (sub 53 dB), calea ferată separat: ${s[3].value} km (estimare după clasa drumului, nu măsurătoare).`
    : `${p.name.en}: ${s[0].value} km of roads and rail in view, ${s[1].value}% of the roads loud (~70 dB or more), ${s[2].value}% quieter (under 53 dB), the railway apart: ${s[3].value} km (estimated from road class, not measured).`,
};

export default zgomot;
