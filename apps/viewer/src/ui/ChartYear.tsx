// The year of one season's measure as a compact chart in the kit card: twelve rows, the month's name right against
// its bar on the left, thick bars, the value at the bar's end (none on an empty month), the season's months in its
// colour, the month of the line outlined and bold, the season's symbol on top (our own vector shapes in the meteo
// icons' stroke style: a cherry blossom, the sun, a brown leaf, a snowflake). Its own narrow view box, so the text
// stays >= the kit's floor once the card scales it.
import type { Series } from '@orizont3d/data/manifest';
import type { Lang } from '../core/types';

export const YEAR_VW = 260;
export const YEAR_FS = 14.8;
export const YEAR_ROW = 19;
const TOP = 40;

export type SeasonSymbol = 'blossom' | 'sun' | 'leaf' | 'snow';

/** The value as printed: integers when the series asks for whole numbers, else one decimal; none for 0. Pure. */
export function yearLabel(v: number | null, whole: boolean, lang: Lang): string {
  if (v === null || Math.abs(v) < 0.05 || (whole && Math.round(v) === 0)) return '';
  const s = whole ? String(Math.round(v)) : (Math.round(v * 10) / 10).toFixed(Math.abs(v - Math.round(v)) < 0.05 ? 0 : 1);
  return lang === 'ro' ? s.replace('.', ',') : s;
}

function Symbol({ kind, color }: { kind: SeasonSymbol; color: string }) {
  const st = { fill: 'none', stroke: color, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  if (kind === 'sun') return (<g style={st}><circle cx={0} cy={0} r={6} style={{ fill: color, stroke: 'none' }} />{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => { const r = (a * Math.PI) / 180; return <line key={a} x1={Math.cos(r) * 9} y1={Math.sin(r) * 9} x2={Math.cos(r) * 13} y2={Math.sin(r) * 13} />; })}</g>);
  if (kind === 'blossom') return (<g>{[0, 72, 144, 216, 288].map((a) => { const r = ((a - 90) * Math.PI) / 180; return <circle key={a} cx={Math.cos(r) * 6} cy={Math.sin(r) * 6} r={5} style={{ fill: color, fillOpacity: 0.85 }} />; })}<circle cx={0} cy={0} r={2.6} style={{ fill: '#f7d36a' }} /></g>);
  if (kind === 'leaf') return (<g style={st}><path d="M -9 9 C -9 -4 -1 -10 11 -11 C 10 1 4 9 -9 9 Z" style={{ fill: color, fillOpacity: 0.85, stroke: color }} /><line x1={-9} y1={9} x2={4} y2={-4} style={{ stroke: '#fff', strokeWidth: 1.2 }} /><line x1={-9} y1={9} x2={-12} y2={12} /></g>);
  return (<g style={st}>{[0, 60, 120].map((a) => { const r = (a * Math.PI) / 180, dx = Math.cos(r) * 12, dy = Math.sin(r) * 12; return <line key={a} x1={-dx} y1={-dy} x2={dx} y2={dy} />; })}{[0, 60, 120, 180, 240, 300].map((a) => { const r = (a * Math.PI) / 180, x = Math.cos(r) * 8, y = Math.sin(r) * 8; return <g key={a}><line x1={x} y1={y} x2={x + Math.cos(r - 0.6) * 4} y2={y + Math.sin(r - 0.6) * 4} /><line x1={x} y1={y} x2={x + Math.cos(r + 0.6) * 4} y2={y + Math.sin(r + 0.6) * 4} /></g>; })}</g>);
}

export function YearChart({ series, lang }: { series: Series; lang: Lang }) {
  const y = series.year!;
  // drawn for its box (tall-chart.ts boxedChart): as wide as the box asks (longer bars), the rows tighter in 4:5 / 9:16
  const o = series as { yearVW?: number; yearRow?: number; yearTop?: number };
  const VW = Math.max(YEAR_VW, o.yearVW ?? YEAR_VW), ROW = o.yearRow ?? YEAR_ROW, TOPY = o.yearTop ?? TOP;
  const names = series.xl?.[lang] ?? series.x.map(String);
  const vals = series.values;
  const max = Math.max(1e-9, ...vals.map((v) => (typeof v === 'number' ? v : 0)));
  const nameW = 34, barX = nameW + 6, barMax = VW - barX - 44;
  const h = TOPY + vals.length * ROW + 4;
  const text = `${series.label[lang]}: ${names.map((n, i) => `${n} ${yearLabel(vals[i], !!y.whole, lang) || '0'}`).join(', ')}`;
  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${VW} ${h}`} width="100%" role="img" aria-label={text}>
        <g transform="translate(16 16)" aria-hidden="true"><Symbol kind={y.symbol} color={y.color} /></g>
        <text x={36} y={21} className="chart-text muted chart-title" style={{ fontSize: YEAR_FS }}>{series.label[lang]}</text>
        {vals.map((v, i) => {
          const lit = series.lit?.includes(series.x[i]), on = y.months.includes(i + 1);
          // a value that prints as 0 (0.2 days, rounded) is a zero: no stub of a bar, the small grey "0"
          const label = yearLabel(v, !!y.whole, lang);
          const w = typeof v === 'number' && label ? Math.max(2, (v / max) * barMax) : 0;
          const cy = TOPY + i * ROW;
          return (
            <g key={String(series.x[i])}>
              <text x={nameW} y={cy + ROW * 0.7} textAnchor="end" className={lit ? 'chart-text strong' : 'chart-text muted'} style={{ fontSize: YEAR_FS }}>{names[i]}</text>
              {w > 0 && <rect x={barX} y={cy + 3} width={w} height={ROW - 6} rx={2} style={{ fill: on ? y.color : '#cfcbc4', fillOpacity: on || !series.lit?.length ? 1 : 0.7, ...(lit ? { stroke: '#1f1d1a', strokeWidth: 1.6 } : {}) }} />}
              {label && <text x={barX + w + 5} y={cy + ROW * 0.7} className={lit ? 'chart-text strong' : 'chart-text'} style={{ fontSize: YEAR_FS }}>{label}</text>}
              {/* A zero month says "0", small and light grey, beside the month (no bar), so zero reads apart from missing data */}
              {!label && typeof v === 'number' && <text x={barX + 2} y={cy + ROW * 0.7} className="chart-text muted" style={{ fontSize: YEAR_FS * 0.85, fillOpacity: 0.55 }}>0</text>}
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
