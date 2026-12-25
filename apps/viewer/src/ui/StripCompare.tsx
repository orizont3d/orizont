// The comparison strip of the city profile: one dot per Romanian city on one indicator with a national definition
// (catalog `compare`), the chosen city as a large hollow circle with its name (shape and label, not color alone), the
// median as a dashed line, and beside it the same values as a sortable table (DataTable). No rank, no "first place"
// (PROVISIONAL); cities without a value are counted, never placed.
import { DataTable } from './DataTable';
import { formatValue, strip } from '../core/city-profile';
import type { IndicatorMeta, ProfilesIndex } from '../core/city-profile';
import type { ListViewSpec } from '../core/module';
import type { Lang } from '../core/types';

import { text as i18nText } from '../i18n';
const W = 640, H = 76, PAD = 24, AXIS = 44;
const T = {
  ro: { title: 'Celelalte orașe', median: 'mediana', city: 'Oraș', value: 'Valoare', year: 'An', of: (n: number, of: number) => `${n} din ${of} orașe au date`, desc: (n: number, of: number, c: string, v: string, m: string) => `Un punct pentru fiecare dintre cele ${n} orașe cu date (din ${of}). ${c}: ${v}. Mediana: ${m}.` },
  en: { title: 'The other cities', median: 'median', city: 'City', value: 'Value', year: 'Year', of: (n: number, of: number) => `${n} of ${of} cities have data`, desc: (n: number, of: number, c: string, v: string, m: string) => `One dot for each of the ${n} cities with data (of ${of}). ${c}: ${v}. Median: ${m}.` },
};

/** x position of a value on the strip; one value only (or all equal) sits in the middle. */
function xOf(v: number, min: number, max: number): number {
  return max === min ? W / 2 : PAD + ((v - min) / (max - min)) * (W - 2 * PAD);
}

export function StripCompare({ meta, index, unitId, lang }: { meta: IndicatorMeta; index: ProfilesIndex; unitId: string; lang: Lang }) {
  const t = T[lang];
  const s = strip(index, meta.id, unitId);
  if (!s || s.n === 0) return <p className="cp-small">{t.of(0, index.units.length)}</p>;
  const vs = s.rows.map((r) => r.value);
  const min = Math.min(...vs), max = Math.max(...vs);
  const chosen = s.rows.find((r) => r.chosen) ?? null;
  const id = `cp-strip-${meta.id.replace(/\W/g, '-')}`;
  const label = meta.label[lang];
  const spec: ListViewSpec = {
    caption: { ro: `${meta.label.ro}: ${T.ro.of(s.n, s.of)}`, en: `${meta.label.en}: ${T.en.of(s.n, s.of)}` },
    columns: [{ key: 'name', label: { ro: T.ro.city, en: T.en.city } }, { key: 'value', label: { ro: `${T.ro.value} (${meta.unit})`, en: `${T.en.value} (${meta.unit})` } }, { key: 'year', label: { ro: T.ro.year, en: T.en.year }, format: 'year' }],
    rows: s.rows.map((r) => ({ id: r.id, name: r.chosen ? `${r.name} (${i18nText(lang, 'map.thisCity')})` : r.name, value: r.value, year: s.year })),
  };
  const mx = s.median === null ? null : xOf(s.median, min, max);
  const anchorOf = (x: number) => (x < W * 0.2 ? 'start' : x > W * 0.8 ? 'end' : 'middle');
  return (
    <div className="cp-strip">
      <p className="cp-small">{t.of(s.n, s.of)}{s.year !== null ? ` · ${s.year}` : ''}</p>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${id}-t ${id}-d`} className="cp-strip-svg">
        <title id={`${id}-t`}>{`${t.title}: ${label}`}</title>
        <desc id={`${id}-d`}>{t.desc(s.n, s.of, chosen?.name ?? '-', chosen ? `${formatValue(chosen.value, lang)}` : '-', s.median === null ? '-' : `${formatValue(s.median, lang)}`)}</desc>
        <line x1={PAD} x2={W - PAD} y1={AXIS} y2={AXIS} className="cp-strip-axis" />
        {mx !== null && <>
          <line x1={mx} x2={mx} y1={AXIS - 14} y2={AXIS + 14} className="cp-strip-median" />
          <text x={mx} y={H - 4} textAnchor={anchorOf(mx)} className="cp-strip-text">{`${t.median} ${formatValue(s.median, lang)}`}</text>
        </>}
        {s.rows.filter((r) => !r.chosen).map((r) => <circle key={r.id} cx={xOf(r.value, min, max)} cy={AXIS} r={4} className="cp-strip-dot" />)}
        {chosen && <>
          <circle cx={xOf(chosen.value, min, max)} cy={AXIS} r={9} className="cp-strip-chosen" />
          <text x={xOf(chosen.value, min, max)} y={16} textAnchor={anchorOf(xOf(chosen.value, min, max))} className="cp-strip-text cp-strip-strong">{`${chosen.name} ${formatValue(chosen.value, lang)}`}</text>
        </>}
        <text x={PAD} y={AXIS - 12} textAnchor="start" className="cp-strip-text">{formatValue(min, lang)}</text>
        <text x={W - PAD} y={AXIS - 12} textAnchor="end" className="cp-strip-text">{formatValue(max, lang)}</text>
      </svg>
      <DataTable spec={spec} lang={lang} fileName={`profil-${meta.id}`} />
    </div>
  );
}
