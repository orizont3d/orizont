// The 'meteo' form, a day forecast in columns as a phone's weather app lays it out, in the chart kit's own sober
// style: per day its name and date, a sky icon from the WMO code (our own simple vector set, stroke only, one ink),
// the high large and the low under it in a cold-to-warm ink, the ensemble's p10-p90 band of the high on a scale
// common to all columns, the wind (an arrow to where it blows) and the chance of precipitation. Own view box (VW)
// so the text keeps >= 18 px on the kit's card, as AxisDumbbell.
import type { ReactNode } from 'react';
import type { Series } from '@orizont3d/data/manifest';
import type { Lang } from '../core/types';
import { noteText } from '../core/species-names';

export type MeteoCol = NonNullable<Series['meteo']>['cols'][number];
export type SkyIcon = 'sun' | 'moon' | 'cloud' | 'suncloud' | 'fog' | 'rain' | 'snow';

/** The sky icon of a WMO weather code (0 clear, 1-3 partly cloudy to overcast, 45/48 fog, 51-67 and 80-82 drizzle,
 *  rain and showers, 71-77 and 85-86 snow, 95-99 thunderstorms drawn as rain); null: no icon. */
export function skyIcon(code: number | null, night = false): SkyIcon | null {
  if (code === null || !Number.isFinite(code)) return null;
  if (code === 0) return night ? 'moon' : 'sun';
  if (code === 1 || code === 2) return night ? 'cloud' : 'suncloud';
  if (code === 3) return 'cloud';
  if (code === 45 || code === 48) return 'fog';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'rain';
  return null;
}

/** The arrow's angle (degrees clockwise from north up): where the wind blows TO, its `from` direction + 180. */
export const windTo = (from: number) => (((from + 180) % 360) + 360) % 360;

/** The temperature's ink, cold to warm; null = the theme's neutral text (around 0). Each ink keeps >= 3:1 on a dark
 *  and on a white card (the numbers are large text). */
export function tempInk(t: number | null): string | null {
  if (t === null) return null;
  const r = roundT(t);
  if (r <= -10) return '#2f6fc4';
  if (r < 0) return '#3d82d6';
  if (r === 0) return '#5d7fa3';   // 0 follows the same cold-to-warm rule (a cool neutral), not the text's black
  if (r < 16) return '#c27a1f';
  if (r < 28) return '#d9662a';
  return '#cc3d2b';
}

/** Rounded half away from zero (-12.5 reads -13, as 12.5 reads 13). */
export const roundT = (v: number) => (Math.sign(v) * Math.round(Math.abs(v))) || 0;
const deg = (v: number | null) => (v === null ? '-' : `${roundT(v)}°`);

export const METEO_VW = 420;
/** The text sizes in the view box's units: 14.8 is >= 18 px on the kit's card (AxisDumbbell's). */
export const METEO_FS = { small: 16, hi: 30, lo: 30 } as const;

/** The band note in lines of at most `max` characters (estimate 0.6 em per character). */
export function wrapNote(text: string, width = METEO_VW - 16, fs = METEO_FS.small): string[] {
  const max = Math.max(8, Math.floor(width / (fs * 0.6)));
  const out: string[] = [];
  let line = '';
  for (const w of text.split(/\s+/).filter(Boolean)) {
    if (line && (line + ' ' + w).length > max) { out.push(line); line = w; } else line = line ? `${line} ${w}` : w;
  }
  if (line) out.push(line);
  return out;
}

function Icon({ kind }: { kind: SkyIcon }) {
  const s = { fill: 'none', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const cloud = 'M -10 6 H 9 A 5 5 0 0 0 8.5 -4 A 7.5 7.5 0 0 0 -5 -4.5 A 5.5 5.5 0 0 0 -10 6 Z';
  const sun = (r: number) => <>
    <circle r={r} className="whisker" style={s} />
    {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <line key={a} x1={0} y1={-r - 3} x2={0} y2={-r - 6.5} transform={`rotate(${a})`} className="whisker" style={s} />)}
  </>;
  if (kind === 'sun') return sun(6);
  if (kind === 'moon') return <path d="M 3 -10 A 10 10 0 1 0 10 3 A 7.5 7.5 0 0 1 3 -10 Z" className="whisker" style={s} />;
  if (kind === 'cloud') return <path d={cloud} className="whisker" style={s} />;
  if (kind === 'suncloud') return <><g transform="translate(-5 -5) scale(0.7)">{sun(6)}</g><g transform="translate(3 4) scale(0.85)"><path d={cloud} className="whisker" style={{ ...s, strokeWidth: 2.35 }} /></g></>;
  if (kind === 'fog') return <>{[[-11, 9, -6], [-8, 11, 0], [-11, 6, 6]].map(([a, b, y]) => <line key={y} x1={a} x2={b} y1={y} y2={y} className="whisker" style={s} />)}</>;
  const up = <g transform="translate(0 -5)"><path d={cloud} className="whisker" style={s} /></g>;
  if (kind === 'rain') return <>{up}{[-5, 0, 5].map((x) => <line key={x} x1={x + 1.5} y1={5} x2={x - 1.5} y2={12} className="whisker" style={s} />)}</>;
  return <>{up}{[-6, 0, 6].map((x) => <g key={x} transform={`translate(${x} 9)`}><line x1={-2.5} x2={2.5} className="whisker" style={s} /><line y1={-2.5} y2={2.5} className="whisker" style={s} /></g>)}</>;
}

/** The layout's fixed rows (y of each baseline / centre, in the view box). */
export const METEO_ROWS = { label: 20, date: 38, icon: 66, hi: 108, band: 120, lo: 152, bandLo: 164, wind: 184, windText: 210, precip: 232, note: 258 } as const;

/** Each column's centre and width, and the band's common scale. */
export function meteoLayout(cols: MeteoCol[], vw = METEO_VW) {
  const n = Math.max(1, cols.length), pad = 8, colW = (vw - 2 * pad) / n;
  const cx = cols.map((_, k) => pad + colW * (k + 0.5));
  const all = cols.flatMap((c) => [...(c.band ?? []), ...(c.bandMin ?? []), c.now ? c.t ?? null : c.tmax, c.now ? null : c.tmin]).filter((v): v is number => typeof v === 'number');
  const lo = all.length ? Math.min(...all) : 0, hi = all.length ? Math.max(...all) : 1;
  const barW = Math.min(colW - 24, 80);
  const X = (k: number, v: number) => cx[k] - barW / 2 + ((v - lo) / Math.max(1e-9, hi - lo)) * barW;
  return { n, colW, cx, barW, X };
}

/** A column's opacity at `grow` (0..1): column k enters when grow * n >= k + 0.3, fading in; 1 when grow is absent. */
export function colShown(k: number, n: number, grow?: number): number {
  if (grow === undefined) return 1;
  const g = grow * n;
  if (g < k + 0.3) return 0;
  return Math.min(1, 0.2 + (g - k - 0.3) / 0.6);
}

export function meteoText(series: Series, lang: Lang): string {
  const m = series.meteo!;
  const wd = lang === 'ro' ? { now: 'acum', wind: 'vânt', from: 'din', rain: 'precipitații', max: 'max', min: 'min' } : { now: 'now', wind: 'wind', from: 'from', rain: 'precipitation', max: 'high', min: 'low' };
  return `${series.label[lang]}: ${m.cols.map((c) => [
    `${c.label[lang]} ${c.date}`,
    c.now ? `${wd.now} ${deg(c.t ?? null)}` : `${wd.max} ${deg(c.tmax)}, ${wd.min} ${deg(c.tmin)}`,
    c.windKmh !== null ? `${wd.wind} ${Math.round(c.windKmh)} km/h${c.windDir !== null ? ` ${wd.from} ${Math.round(c.windDir)}°` : ''}` : null,
    c.precipPct !== null ? `${wd.rain} ${Math.round(c.precipPct)}%` : null,
  ].filter(Boolean).join(', ')).join('; ')}. ${m.bandNote[lang]}`;
}

export function Meteo({ series, lang }: { series: Series; lang: Lang }) {
  const m = series.meteo!, cols = m.cols, R = METEO_ROWS, F = METEO_FS;
  // A box wider than the chart's own proportions gets a chart drawn as wide (meteoVW, from tall-chart.ts
  // boxedChart), the columns spread over the box's width at the same type size
  const vw = Math.max(METEO_VW, (series as { meteoVW?: number }).meteoVW ?? METEO_VW);
  const { n, colW, cx, barW, X } = meteoLayout(cols, vw);
  const note = wrapNote(m.bandNote[lang], vw - 16);
  const h = R.note + (note.length - 1) * 18 + 8;
  const ts = { fontSize: F.small };
  const body: ReactNode[] = cols.map((c, k) => {
    const o = colShown(k, n, series.grow);
    if (o <= 0) return null;
    const x = cx[k], big = c.now ? c.t ?? null : c.tmax, ink = tempInk(big), lowInk = tempInk(c.tmin);
    const icon = skyIcon(c.code, c.night);
    const pct = c.precipPct === null ? null : `${Math.round(c.precipPct)}%`;
    const pctW = pct ? pct.length * F.small * 0.6 : 0;
    return (
      <g key={k} opacity={o < 1 ? o : undefined} transform={o < 1 ? `translate(${-(1 - o) * 12} 0)` : undefined}>
        {c.now && <rect x={x - colW / 2 + 2} y={2} width={colW - 4} height={R.precip + 12} rx={8} className="bar" style={{ fillOpacity: 0.14 }} />}
        {k > 0 && <line x1={x - colW / 2} x2={x - colW / 2} y1={8} y2={R.precip + 8} className="grid" />}
        <text x={x} y={R.label} textAnchor="middle" className="chart-text ui strong" style={ts}>{c.label[lang]}</text>
        <text x={x} y={R.date} textAnchor="middle" className="chart-text muted" style={ts}>{c.date}</text>
        {icon && <g transform={`translate(${x} ${R.icon})`} aria-hidden="true"><Icon kind={icon} /></g>}
        <text x={x} y={R.hi} textAnchor="middle" className="chart-text strong" style={{ fontSize: F.hi, ...(ink ? { fill: ink } : {}) }}>{deg(big)}</text>
        {c.band && c.tmax !== null && !c.now && <g aria-hidden="true">
          <rect x={x - barW / 2} y={R.band - 1} width={barW} height={2} className="bar" style={{ fillOpacity: 0.3 }} />
          <rect x={X(k, c.band[0])} y={R.band - 4.5} width={Math.max(4, X(k, c.band[1]) - X(k, c.band[0]))} height={9} rx={4.5} className="bar" style={{ fill: '#d9822b', fillOpacity: 0.85 }} />
          <circle cx={X(k, c.tmax)} cy={R.band} r={4} className="dot-new" />
        </g>}
        {c.bandMin && c.tmin !== null && !c.now && <g aria-hidden="true">
          <rect x={x - barW / 2} y={R.bandLo - 1} width={barW} height={2} className="bar" style={{ fillOpacity: 0.3 }} />
          <rect x={X(k, c.bandMin[0])} y={R.bandLo - 3} width={Math.max(3, X(k, c.bandMin[1]) - X(k, c.bandMin[0]))} height={6} rx={3} className="bar" style={{ fill: '#3d82d6' }} />
          <circle cx={X(k, c.tmin)} cy={R.bandLo} r={4} className="dot-new" style={{ fill: '#3d82d6' }} />
        </g>}
        {(c.tmin !== null) && <text x={x} y={R.lo} textAnchor="middle" className="chart-text strong" style={{ fontSize: F.lo, ...(lowInk ? { fill: lowInk } : {}) }}>{deg(c.tmin)}</text>}
        {c.windDir !== null && <g transform={`translate(${x} ${R.wind}) rotate(${windTo(c.windDir)})`} aria-hidden="true">
          <line x1={0} y1={9} x2={0} y2={-9} className="whisker" style={{ strokeWidth: 2, strokeLinecap: 'round' }} />
          <polyline points="-4.5,-3.5 0,-9 4.5,-3.5" className="whisker" style={{ fill: 'none', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }} />
        </g>}
        {c.windKmh !== null && <text x={x} y={R.windText} textAnchor="middle" className="chart-text" style={ts}>{`${Math.round(c.windKmh)} km/h`}</text>}
        {pct && <g aria-hidden="true" transform={`translate(${x - pctW / 2 - 5} ${R.precip - 5})`}>
          <path d="M 0 -6 C 2.5 -2.5 4 -0.5 4 1.8 A 4 4 0 0 1 -4 1.8 C -4 -0.5 -2.5 -2.5 0 -6 Z" className="whisker" style={{ fill: 'none', strokeWidth: 1.6 }} />
        </g>}
        {pct && <text x={x + 5} y={R.precip} textAnchor="middle" className="chart-text" style={ts}>{pct}</text>}
      </g>
    );
  });
  return (
    <figure className="chart">
      <figcaption><span className="eyebrow">{series.label[lang]}</span>{series.note && <small className="mono muted"> · {noteText(series.note[lang], lang)}</small>}</figcaption>
      <svg viewBox={`0 0 ${vw} ${h}`} width="100%" role="img" aria-label={meteoText(series, lang)}>
        {body}
        {note.map((l, i) => <text key={i} x={8} y={R.note + i * 18} className="chart-text muted" style={ts}>{l}</text>)}
      </svg>
    </figure>
  );
}
