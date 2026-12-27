import type { OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';

const AIRLINE = { light: '#1b5f85', dark: '#9ad7ff' };
const GA = { light: '#8a6d3b', dark: '#e8c27a' };

const zboruri: OdModule = {
  id: 'zboruri',
  engine: 'g5-people',
  title: { ro: 'Zborurile', en: 'Flights' },
  question: { ro: 'Ce trece pe cer deasupra orașului într-o zi?', en: 'What crosses the sky over the city in a day?' },
  appliesTo: ['oras', 'comuna', 'zona'],
  requires: ['flights'],
  credits: (place) => [place.sources.flights?.credit ?? 'adsblol'],
  cartoucheNote: { ro: 'Infrastructură, nu oameni: coduri anonime pe zi, fără înmatriculări', en: 'Infrastructure, not people: daily anonymous codes, no registrations' },
  effect: 'trails',
  /** The recorded day nearest the clock's date, as lines; the trails layer takes the same day's tracks. */
  loader: { kind: 'flights' },
  limits: {
    ro: 'Pozitii ADS-B receptionate in jurul aeroportului (adsb.lol), 11-17 oct 2026: cateva zile inregistrate, nu un an. Fiecare traseu are un cod anonim zilnic (fara hex, fara inmatriculare); indicativele apar doar la avioanele de linie; aeronavele marcate militar / privat au fost scoase inainte de procesare. Altitudinea e barometrica; ce nu s-a receptionat lipseste.',
    en: 'ADS-B positions received around the airport (adsb.lol), 11-17 Oct 2026: a few recorded days, not a year. Every track carries a daily anonymous code (no hex, no registration); callsigns only for airliners; aircraft flagged military / private were dropped before processing. Altitude is barometric; what was not received is missing.',
  },
  layers: (t) => [{
    id: 'zboruri', type: 'line', source: 'flights',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': ['match', ['get', 'kind'], 'airline', AIRLINE[t.mode], GA[t.mode]] as never, 'line-width': ['match', ['get', 'kind'], 'airline', 1, 0.7] as never, 'line-opacity': t.mode === 'dark' ? 0.22 : 0.3 },
  }],
  legend: (t) => [
    { label: { ro: 'traseul unui avion de linie (ziua inregistrata)', en: 'an airliner\'s track (the recorded day)' }, color: AIRLINE[t.mode], kind: 'line' },
    { label: { ro: 'aviatie generala (anonim)', en: 'general aviation (anonymous)' }, color: GA[t.mode], kind: 'line' },
    { label: { ro: 'dara de lumina: ultimele 15 minute pe ceas, culoarea = altitudinea', en: 'light trail: the last 15 minutes on the clock, color = altitude' }, color: t.palette.ramp[2], kind: 'line' },
  ],
  gradient: (t) => ({ colors: t.palette.ramp, ticks: ['0', '3,7', '7,3', '11 km'], unit: 'altitudine' }),
  // A click on a flight opens its card (the variant carries the flight's id).
  pick: { layer: 'zboruri', variant: (p) => (p.id ? String(p.id) : undefined), picked: (v) => !!v },
  rows: (features) => {
    const byId = new Map<string, Row>();
    for (const f of features) {
      if (f.layer.id !== 'od:zboruri') continue;
      const p = f.properties as Record<string, string | number | null>;
      if (!byId.has(String(p.id))) byId.set(String(p.id), { id: String(p.id), flight: p.flight ?? null, kind: p.kind ?? null, category: p.category ?? null, alt_max: p.alt_max ?? null, start: p.start ?? null, day: p.day ?? null, ground: p.ground ?? 0 });
    }
    return [...byId.values()];
  },
  listView: (rows, lang) => ({
    caption: { ro: 'Zborurile din zona vizibila, in ziua inregistrata', en: 'Flights in view, on the recorded day' },
    columns: [
      { key: 'label', label: { ro: 'Zbor', en: 'Flight' } },
      { key: 'kindLabel', label: { ro: 'Tip', en: 'Kind' } },
      { key: 'time', label: { ro: 'Ora primei pozitii', en: 'First position' } },
      { key: 'alt_max', label: { ro: 'Altitudine max (m)', en: 'Max altitude (m)' }, format: 'number' },
    ],
    rows: rows.sort((a, b) => Number(a.start ?? 0) - Number(b.start ?? 0)).slice(0, 80).map((r) => ({
      ...r, label: r.flight ? String(r.flight) : (lang === 'ro' ? 'anonim' : 'anonymous'),
      kindLabel: r.kind === 'airline' ? (lang === 'ro' ? 'linie' : 'airliner') : (lang === 'ro' ? 'aviatie generala' : 'general aviation'),
      time: r.start === null ? '-' : `${String(Math.floor(Number(r.start) / 3600)).padStart(2, '0')}:${String(Math.floor((Number(r.start) % 3600) / 60)).padStart(2, '0')}`,
    })),
  }),
  stats: (rows): Stat[] => {
    const airline = rows.filter((r) => r.kind === 'airline').length;
    const alts = rows.map((r) => r.alt_max).filter((a): a is number => typeof a === 'number');
    return [
      { label: { ro: 'Trasee in zona vizibila', en: 'Tracks in view' }, value: rows.length },
      { label: { ro: 'Avioane de linie', en: 'Airliners' }, value: rows.length ? Math.round((100 * airline) / rows.length) : null, unit: '%' },
      { label: { ro: 'Cel mai sus (m)', en: 'Highest (m)' }, value: alts.length ? Math.max(...alts) : null },
      { label: { ro: 'Ziua inregistrata', en: 'Recorded day' }, value: rows[0]?.day ?? null },
    ];
  },
  story: (s, p, lang) => lang === 'ro'
    ? `${p.name.ro}: ${s[0].value} trasee inregistrate in ${s[3].value ?? 'ziua aratata'}, ${s[1].value ?? '-'}% avioane de linie; cel mai sus la ${s[2].value ?? '-'} m.`
    : `${p.name.en}: ${s[0].value} recorded tracks on ${s[3].value ?? 'the day shown'}, ${s[1].value ?? '-'}% airliners; the highest at ${s[2].value ?? '-'} m.`,
};

export default zboruri;
