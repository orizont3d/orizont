// ANM stations (observations, CC BY 4.0, level A) coloured by how far the last 30 days sit from the 1991-2020 normal
// at the same station, and the ANM warnings in force (official statements). A station is an OBSERVATION, the 1 km grid
// in the story's chart is a MODEL; every row says which (core/weather-label.ts).
import type { OdModule, Row, Stat } from '@orizont3d/viewer/core/module.ts';
import { kindLabel, provenance } from '../../apps/viewer/src/core/weather-label.ts';
import { ANOMALY_RAMP, rampExpression } from '../../apps/viewer/src/core/weather-ramps.ts';
import { formatDelta } from '../../apps/viewer/src/core/weather-units.ts';
import { levelWord, LEVELS } from '../../apps/viewer/src/core/weather-warnings.ts';

const WARN_FILL = ['match', ['get', 'level'], 1, LEVELS[1].color, 2, LEVELS[2].color, 3, LEVELS[3].color, '#8d8d8d'];

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);

const vreme: OdModule = {
  id: 'vreme',
  engine: 'g4-environment',
  title: { ro: 'Vremea față de normală', en: 'The weather against its normal' },
  question: { ro: 'Cât de neobișnuită e vremea de acum, și cât de sigur putem spune asta?', en: 'How unusual is the weather right now, and how sure can we be?' },
  appliesTo: ['oras', 'comuna', 'zona'],
  requires: ['weather'],
  optional: ['weather-warnings'],
  credits: () => ['anm'],
  certainty: 'near',
  limits: {
    ro: 'Stațiile ANM măsoară; normala 1991-2020 e media aceleiași stații pe aceleași zile, cu cel puțin 20 de ani. Anomalia e media ultimelor 30 de zile minus normala, nu vremea de azi. Banda p10-p90 din grafic e din grila ANM de 1 km, un model ajustat pe stații (1961-2022 reașezat de ANM pe grila de după 2023, cu poziționare neconfirmată), deci indicativă la nivel de celulă. Avertizările sunt declarații oficiale despre prognoză, nu măsurători; un fenomen local poate trece de ele.',
    en: 'ANM stations measure; the 1991-2020 normal is the mean of the same station over the same calendar days, with at least 20 years behind it. The anomaly is the last 30 days\' mean minus the normal, not today\'s weather. The p10 to p90 band in the chart comes from ANM\'s 1 km grid, a model fitted to stations (1961-2022 resampled by ANM onto the post-2023 grid with a registration ANM has not confirmed), so it is indicative at the cell level. Warnings are official statements about the forecast, not measurements; a local event can fall outside them.',
  },
  layers: () => [
    { id: 'vreme-warn', type: 'fill', source: 'weather-warnings', paint: { 'fill-color': WARN_FILL as never, 'fill-opacity': 0.14 } },
    { id: 'vreme-warn-y', type: 'line', source: 'weather-warnings', filter: ['==', ['get', 'level'], 1] as never, paint: { 'line-color': LEVELS[1].color, 'line-width': 2 } },
    { id: 'vreme-warn-o', type: 'line', source: 'weather-warnings', filter: ['==', ['get', 'level'], 2] as never, paint: { 'line-color': LEVELS[2].color, 'line-width': 2.5, 'line-dasharray': LEVELS[2].dash as never } },
    { id: 'vreme-warn-r', type: 'line', source: 'weather-warnings', filter: ['==', ['get', 'level'], 3] as never, paint: { 'line-color': LEVELS[3].color, 'line-width': 3, 'line-dasharray': LEVELS[3].dash as never } },
    { id: 'vreme', type: 'circle', source: 'weather', paint: { 'circle-color': rampExpression(ANOMALY_RAMP, 'anomaly_c') as never, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 7, 13, 12] as never, 'circle-stroke-color': '#111111', 'circle-stroke-width': 1.5 } },
  ],
  legend: () => [
    { label: { ro: 'stație ANM: mai rece decât normala 1991-2020', en: 'ANM station: colder than the 1991-2020 normal' }, color: ANOMALY_RAMP.stops[1].color, kind: 'point' },
    { label: { ro: 'stație ANM: ca normala (în jur de 0)', en: 'ANM station: about the normal (near 0)' }, color: ANOMALY_RAMP.stops[3].color, kind: 'point' },
    { label: { ro: 'stație ANM: mai caldă decât normala', en: 'ANM station: warmer than the normal' }, color: ANOMALY_RAMP.stops[5].color, kind: 'point' },
    { label: { ro: 'avertizare galbenă (linie plină)', en: 'yellow warning (solid line)' }, color: LEVELS[1].color, kind: 'line' },
    { label: { ro: 'avertizare portocalie (linie întreruptă)', en: 'orange warning (dashed line)' }, color: LEVELS[2].color, kind: 'dashed' },
    { label: { ro: 'avertizare roșie (linie punctată)', en: 'red warning (dotted line)' }, color: LEVELS[3].color, kind: 'dotted' },
  ],
  rows: (features) => {
    const byId = new Map<string, Row>();
    for (const f of features) {
      const p = f.properties as Record<string, unknown>;
      if (f.layer.id === 'od:vreme') {
        byId.set(`s-${p.id}`, { id: `s-${p.id}`, name: str(p.name), kind: str(p.kind), elevation_m: num(p.elevation_m), tmean_c: num(p.tmean_c), normal_tmean_c: num(p.normal_tmean_c), anomaly_c: num(p.anomaly_c), tx_last_c: num(p.tx_last_c), tn_last_c: num(p.tn_last_c), date: str(p.last_date), level: null, expires: null });
      } else if (f.layer.id.startsWith('od:vreme-warn')) {
        const id = `w-${p.id}-${p.area_code}`;
        if (!byId.has(id)) byId.set(id, { id, name: str(p.area_name), kind: str(p.kind) ?? 'official warning', elevation_m: null, tmean_c: null, normal_tmean_c: null, anomaly_c: null, tx_last_c: null, tn_last_c: null, date: null, level: num(p.level), expires: str(p.expires) });
      }
    }
    return [...byId.values()];
  },
  listView: (rows, lang) => ({
    caption: { ro: 'Stațiile ANM și avertizările din zona vizibilă: ultimele 30 de zile față de normala 1991-2020', en: 'ANM stations and warnings in view: the last 30 days against the 1991-2020 normal' },
    columns: [
      { key: 'name', label: { ro: 'Stație / zona', en: 'Station / area' } },
      { key: 'kindText', label: { ro: 'Ce este', en: 'What it is' } },
      { key: 'tmean_c', label: { ro: 'Medie 30 zile (C)', en: '30-day mean (C)' }, format: 'number' },
      { key: 'normal_tmean_c', label: { ro: 'Normala 1991-2020 (C)', en: '1991-2020 normal (C)' }, format: 'number' },
      { key: 'anomaly_c', label: { ro: 'Anomalie (C)', en: 'Anomaly (C)' }, format: 'number' },
      { key: 'tx_last_c', label: { ro: 'Max ultima zi (C)', en: 'Last day max (C)' }, format: 'number' },
      { key: 'tn_last_c', label: { ro: 'Min ultima zi (C)', en: 'Last day min (C)' }, format: 'number' },
      { key: 'date', label: { ro: 'Ultima zi', en: 'Last day' } },
      { key: 'levelText', label: { ro: 'Nivel avertizare', en: 'Warning level' } },
      { key: 'expires', label: { ro: 'Expiră', en: 'Expires' } },
    ],
    rows: rows.map((r): Row => ({ ...r, kindText: kindLabel(r.kind, lang), levelText: r.level === null ? null : levelWord(num(r.level), lang) }))
      .sort((a, b) => Number(b.anomaly_c ?? -99) - Number(a.anomaly_c ?? -99)),
  }),
  stats: (rows): Stat[] => {
    const st = rows.filter((r) => r.kind === 'observation');
    const an = st.map((r) => num(r.anomaly_c)).filter((v): v is number => v !== null);
    return [
      { label: { ro: 'Stații ANM în zonă', en: 'ANM stations in view' }, value: st.length },
      { label: { ro: 'Anomalie medie, ultimele 30 de zile', en: 'Mean anomaly, last 30 days' }, value: an.length ? Math.round((an.reduce((a, b) => a + b, 0) / an.length) * 10) / 10 : null, unit: 'C' },
      { label: { ro: 'Avertizări în zonă', en: 'Warnings in view' }, value: rows.filter((r) => r.kind === 'official warning').length },
    ];
  },
  story: (s, p, lang) => {
    const a = typeof s[1].value === 'number' ? s[1].value : null;
    return lang === 'ro'
      ? `${p.name.ro}: ${s[0].value} stații ANM (observații) în zona vizibilă, anomalie medie ${formatDelta(a, 'ro')} față de normala 1991-2020 în ultimele 30 de zile; ${s[2].value} avertizări oficiale. ${provenance('observation', 'ro')}.`
      : `${p.name.en}: ${s[0].value} ANM stations (observations) in view, mean anomaly ${formatDelta(a, 'en')} against the 1991-2020 normal over the last 30 days; ${s[2].value} official warnings. ${provenance('observation', 'en')}.`;
  },
};

export default vreme;
