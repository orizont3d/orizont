// Charts from the real series in the manifest: hours of the day as an area with a cursor at the hour shown,
// years as bars, categories as horizontal bars. Own SVG, the theme's tokens, a text alternative for every chart.
import { lazy, Suspense, useId, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { Series } from '@orizont3d/data/manifest';
import type { Lang } from '../core/types';
import { axisLabels } from '../core/axis-labels';

import { text as i18nText } from '../i18n';
interface Props { series: Series; lang: Lang; /** The hour shown on the map (0-23.99), for the cursor on hourly series. */ hour?: number }

// The forms of the study (ordered, diverging, slope) load only when a chart needs them.
const ChartMore = lazy(() => import('./ChartMore'));

const W = 300; const H = 96; const PAD = { l: 6, r: 6, t: 14, b: 18 };

const fmt = (v: number | null, unit: string | null | undefined, lang: Lang) =>
  v === null ? '-' : `${v.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-US', { maximumFractionDigits: 1 })}${unit ? ` ${unit}` : ''}`;

const HINT = { ro: 'Săgețile trec prin valori, Home și End la capete.', en: 'The arrow keys step through the values, Home and End to the ends.' };

/** The chart's caption (label and note) and its SVG, the whole chart read out as one image by its text (title and
 *  description).: one tab stop; the arrow keys step through the values, each said in a live region and marked
 *  on the chart by `mark(i)`. */
function Frame({ series, lang, h, text, items, mark, children }: { series: Series; lang: Lang; h: number; text: string; items: string[]; mark: (i: number) => ReactNode; children: ReactNode }) {
  const id = useId();
  const [at, setAt] = useState<number | null>(null);
  const onKey = (e: KeyboardEvent) => {
    const last = items.length - 1;
    const next = { ArrowRight: (at ?? -1) + 1, ArrowDown: (at ?? -1) + 1, ArrowLeft: (at ?? 1) - 1, ArrowUp: (at ?? 1) - 1, Home: 0, End: last }[e.key];
    if (next === undefined || last < 0) return;
    e.preventDefault();
    setAt(Math.min(last, Math.max(0, next)));
  };
  return (
    <figure className="chart">
      <figcaption><span className="eyebrow">{series.label[lang]}</span>{series.note && <small className="mono muted"> · {series.note[lang]}</small>}</figcaption>
      <svg viewBox={`0 0 ${W} ${h}`} width="100%" role="img" aria-labelledby={`${id}-t ${id}-d`} tabIndex={0} onKeyDown={onKey} onBlur={() => setAt(null)}>
        <title id={`${id}-t`}>{series.label[lang]}</title>
        <desc id={`${id}-d`}>{`${text}. ${HINT[lang]}`}</desc>
        {children}
        {at !== null && mark(at)}
      </svg>
      <span className="visually-hidden" aria-live="polite">{at !== null ? items[at] : ''}</span>
    </figure>
  );
}

/** The hourly curve's value at a fractional hour, as the line draws it (linear between the points); null on a gap. */
export function curveAt(values: (number | null)[], hour: number): number | null {
  const i = Math.floor(hour), j = Math.min(values.length - 1, i + 1), a = values[i], b = values[j];
  if (a === null || a === undefined || b === null || b === undefined) return null;
  return Math.round((a + (b - a) * (hour - i)) * 10) / 10;
}

export function Chart({ series, lang, hour }: Props) {
  if (series.form || series.kind === 'ordered' || series.kind === 'diverging' || series.kind === 'slope') return <Suspense fallback={null}><ChartMore series={series} lang={lang} /></Suspense>;
  const values = series.values.map((v) => (typeof v === 'number' ? v : null));
  const max = series.max ?? Math.max(1, series.ref?.value ?? 0, ...values.map((v) => v ?? 0));
  const n = values.length;
  const x = (i: number) => PAD.l + (i / Math.max(1, n - 1)) * (W - PAD.l - PAD.r);
  const y = (v: number) => H - PAD.b - (v / max) * (H - PAD.t - PAD.b);
  const items = series.x.map((k, i) => `${series.xl?.[lang]?.[i] ?? k}: ${fmt(values[i], series.unit, lang)}`);
  const refText = series.ref ? `; ${series.ref.label[lang]}: ${fmt(series.ref.value, series.unit, lang)}` : '';
  const litNames = series.kind === 'categories' && series.lit?.length ? series.x.flatMap((k, i) => (series.lit!.includes(k) ? [series.xl?.[lang]?.[i] ?? String(k)] : [])) : [];
  const litText = litNames.length ? `; ${i18nText(lang, 'charts.highlighted')}: ${litNames.join(', ')}` : '';
  const text = `${series.label[lang]}: ${items.join(', ')}${refText}${litText}`;
  // The norm as a dashed line across, its name at the right.
  const ref = series.ref && series.kind !== 'categories' ? (
    <g>
      <line x1={PAD.l} x2={W - PAD.r} y1={y(series.ref.value)} y2={y(series.ref.value)} className="cursor" />
      <text x={W - PAD.r} y={y(series.ref.value) - 3} className="chart-text muted" textAnchor="end">{`${series.ref.label[lang]} · ${fmt(series.ref.value, series.unit, lang)}`}</text>
    </g>
  ) : null;
  let peak = -1;
  values.forEach((v, i) => { if (v !== null && (peak < 0 || v > (values[peak] ?? -1))) peak = i; });
  const peakValue = peak >= 0 ? values[peak] : null;

  // One bar for the whole, segments in proportion, each labelled on itself
  if (series.kind === 'categories' && series.whole) {
    const total = values.reduce<number>((a, v) => a + (v ?? 0), 0) || 1, bw = W - 2 * 6, bh = 26;
    let acc = 6;
    return (
      <Frame series={series} lang={lang} h={bh + 18 + values.length * 13} text={text} items={items} mark={() => null}>
        {values.map((v, i) => {
          const w = ((v ?? 0) / total) * bw, x0 = acc; acc += w;
          const pct = Math.round(((v ?? 0) / total) * 100);
          return (
            <g key={String(series.x[i])}>
              <rect x={x0} y={6} width={Math.max(1, w - 1)} height={bh} style={{ fill: series.barColors?.[i] ?? undefined, fillOpacity: 1 }} className={series.barColors?.[i] ? undefined : 'bar'} />
              {/* one row per segment */}
              <text x={i === 0 ? x0 + 3 : x0 + w - 3} y={bh + 20 + i * 13} className="chart-text" textAnchor={i === 0 ? 'start' : 'end'}>{`${series.xl?.[lang]?.[i] ?? series.x[i]}: ${fmt(v, series.unit, lang)} (${pct}%)`}</text>
            </g>
          );
        })}
      </Frame>
    );
  }
  if (series.kind === 'categories') {
    // A category's name in the clip's language (`xl`), and on a line of its own above its bar when it
    // would meet the value at the bar's end (a long bar with a long name: "430.2 ha" over "parks today").
    const names = series.x.map((k, i) => series.xl?.[lang]?.[i] ?? String(k));
    const CH = 6.2, meets = values.some((v, i) => PAD.l + ((v ?? 0) / max) * (W - 120) + 6 + fmt(v, series.unit, lang).length * CH > W - PAD.r - names[i].length * CH);
    const rowH = meets ? 28 : 16, top = meets ? 12 : 0; const h = PAD.t + n * rowH + 4;
    return (
      <Frame series={series} lang={lang} h={h} text={text} items={items} mark={(i) => <rect x={1} y={PAD.t + i * rowH} width={W - 2} height={rowH - 2} className="cursor" fill="none" />}>
          {values.map((v, i) => (
            <g key={String(series.x[i])} transform={`translate(0 ${PAD.t + i * rowH})`}>
              {/* A category the series lights (`lit`, the railway counted apart) in the accent */}
              <rect x={PAD.l} y={2 + top} width={Math.max(1, ((v ?? 0) / max) * (W - 120))} height={16 - 6} className={series.lit?.includes(series.x[i]) ? 'bar accent' : 'bar'} rx="1"
                {...(series.barColors?.[i] ? { style: { fill: series.barColors[i], fillOpacity: series.lit?.length && !series.lit.includes(series.x[i]) ? 0.6 : 1, ...(series.lit?.includes(series.x[i]) ? { stroke: '#1f1d1a', strokeWidth: 1.6 } : series.barStroke ? { stroke: series.barStroke, strokeWidth: 0.75 } : {}) } }
                  : series.ink ? { style: { fill: series.ink, fillOpacity: 1 }, opacity: series.lit && !series.lit.includes(series.x[i]) ? 0.55 : undefined } : {})} />
              {/* Each bar in its map class's color (`barColors`), outlined (`barStroke`) */}
              {/* A series with its own data colour (`ink`): the lit category in full, the others muted */}
              <text x={PAD.l + ((v ?? 0) / max) * (W - 120) + 6} y={16 - 5 + top} className={series.lit?.includes(series.x[i]) ? 'chart-text strong' : 'chart-text'}>{fmt(v, series.unit, lang)}</text>
              {meets ? <text x={PAD.l} y={10} className={series.lit?.includes(series.x[i]) ? 'chart-text strong' : 'chart-text muted'}>{names[i]}</text> : <text x={W - PAD.r} y={16 - 5} className={series.lit?.includes(series.x[i]) ? 'chart-text strong' : 'chart-text muted'} textAnchor="end">{names[i]}</text>}
            </g>
          ))}
      </Frame>
    );
  }

  if (series.kind === 'years') {
    const bw = Math.max(4, (W - PAD.l - PAD.r) / n - 4);
    // The year in focus: accented, the later years faint, its value written.
    const cur = series.current ?? n - 1;
    // The year labels (first, middle, last) keep inside the chart: the last, "2026" or "2026-07", ends at the edge.
    const labelAt = new Map(axisLabels([...new Set([0, Math.floor(n / 2), n - 1])].map((i) => ({ i, text: String(series.x[i]), x: x(i) })), 2, W - 2).map((l) => [l.i, l]));
    return (
      <Frame series={series} lang={lang} h={H} text={text} items={items} mark={(i) => <rect x={x(i) - bw / 2 - 2} y={PAD.t - 6} width={bw + 4} height={H - PAD.b - PAD.t + 6} className="cursor" fill="none" />}>
          {values.map((v, i) => (
            <g key={String(series.x[i])}>
              <rect x={x(i) - bw / 2} y={y(v ?? 0)} width={bw} height={H - PAD.b - y(v ?? 0)} className={i === cur ? 'bar accent' : 'bar'} opacity={i > cur ? 0.35 : undefined} rx="1" />
              {labelAt.has(i) && <text x={labelAt.get(i)!.x} y={H - 5} className="chart-text muted" textAnchor={labelAt.get(i)!.anchor}>{String(series.x[i])}</text>}
            </g>
          ))}
          {ref}
          <text x={x(cur)} y={y(values[cur] ?? 0) - 4} className="chart-text accent" textAnchor={cur > n / 2 ? 'end' : 'start'}>{cur !== n - 1 ? `${series.x[cur]}: ` : ''}{fmt(values[cur], series.unit, lang)}</text>
      </Frame>
    );
  }

  // Stacked areas over the clock hours in `x`, each in its map color and labelled on itself; the cursor at the hour
  // shown
  if (series.kind === 'hours' && series.layers?.length) {
    const hrs = series.x.map(Number), top = series.max ?? 100, h0 = hrs[0], h1 = hrs[hrs.length - 1];
    // the axis labels need their own room on the left
    const PL = 28, X = (hh: number) => PL + ((hh - h0) / Math.max(1, h1 - h0)) * (W - PL - PAD.r), Y = (v: number) => H - PAD.b - (v / top) * (H - PAD.t - PAD.b);
    const base = hrs.map(() => 0);
    const bands = series.layers.map((l) => {
      const lo = [...base], hi = base.map((b, i) => b + (l.values[i] ?? 0));
      hi.forEach((v, i) => { base[i] = v; });
      const d = `M${hrs.map((hh, i) => `${X(hh).toFixed(1)} ${Y(hi[i]).toFixed(1)}`).join(' L')} L${[...hrs].reverse().map((hh, j) => `${X(hh).toFixed(1)} ${Y(lo[hrs.length - 1 - j]).toFixed(1)}`).join(' L')} Z`;
      const k = hi.reduce((best, v, i) => (v - lo[i] > hi[best] - lo[best] ? i : best), 0);
      return { d, color: l.color, label: l.label[lang], lx: X(hrs[k]), ly: Y((hi[k] + lo[k]) / 2), thick: hi[k] - lo[k] };
    });
    const cx = hour !== undefined ? X(Math.min(h1, Math.max(h0, hour))) : null;
    return (
      <Frame series={series} lang={lang} h={H} text={text} items={items} mark={(i) => <line x1={X(hrs[i])} y1={PAD.t - 6} x2={X(hrs[i])} y2={H - PAD.b} className="cursor" />}>
        {bands.map((b) => <path key={b.label} d={b.d} style={{ fill: b.color, fillOpacity: 0.9 }} />)}
        {bands.map((b) => (b.thick > 8
          ? <text key={`t${b.label}`} x={Math.min(W - 30, Math.max(PL + 30, b.lx))} y={b.ly + 3} className="chart-text" textAnchor="middle" style={{ fill: '#fff' }}>{b.label}</text>
          // a thin band: the label above it with a short leader line (D7: labelled on the mark, never only in a legend)
          : <g key={`t${b.label}`}><line x1={b.lx} y1={b.ly} x2={b.lx} y2={b.ly - 12} stroke={b.color} strokeWidth="0.8" /><text x={Math.min(W - 20, Math.max(PL + 20, b.lx))} y={b.ly - 14} className="chart-text" textAnchor="middle" style={{ fill: b.color }}>{b.label}</text></g>))}
        {[0, 50, 100].map((v) => <text key={`y${v}`} x={PL - 3} y={Y(v) + 3} className="chart-text muted" textAnchor="end">{`${v}%`}</text>)}
        {[6, 9, 12, 15, 18, 21].filter((hh) => hh >= h0 && hh <= h1).map((hh) => <text key={hh} x={X(hh)} y={H - 5} className="chart-text muted" textAnchor="middle">{String(hh).padStart(2, '0')}</text>)}
        {cx !== null && <line x1={cx} y1={PAD.t - 6} x2={cx} y2={H - PAD.b} className="cursor" />}
      </Frame>
    );
  }
  // hours: area + line, cursor at the hour shown, the peak labelled
  const pts = values.map((v, i) => (v === null ? null : [x(i), y(v)] as [number, number]));
  const path = pts.map((p, i) => (p ? `${i === 0 || !pts[i - 1] ? 'M' : 'L'}${p[0].toFixed(1)} ${p[1].toFixed(1)}` : '')).join('');
  const area = pts.length ? `${path} L${x(n - 1).toFixed(1)} ${H - PAD.b} L${x(0).toFixed(1)} ${H - PAD.b} Z` : '';
  const cx = hour !== undefined ? x(Math.min(n - 1, Math.max(0, hour))) : null;
  // The curve's value under the cursor (as drawn,
  // between the hourly points), with its unit; the peak stays, muted
  const at = hour !== undefined ? curveAt(values, Math.min(n - 1, Math.max(0, hour))) : null;
  const atPt = at !== null ? { x: x(Math.min(n - 1, Math.max(0, hour!))), y: y(at), v: at } : null;
  return (
    <Frame series={series} lang={lang} h={H} text={text} items={items} mark={(i) => <line x1={x(i)} y1={PAD.t - 6} x2={x(i)} y2={H - PAD.b} className="cursor" />}>
        <path d={area} className="area" />
        {ref}
        <path d={path} className="line" />
        {[0, 6, 12, 18, 23].map((hh) => <text key={hh} x={x(hh)} y={H - 5} className="chart-text muted" textAnchor={hh === 0 ? 'start' : hh === 23 ? 'end' : 'middle'}>{String(hh).padStart(2, '0')}</text>)}
        {peak >= 0 && peakValue !== null && (atPt === null || Math.abs(atPt.x - x(peak)) > 44) && <text x={Math.min(W - 40, Math.max(30, x(peak)))} y={y(peakValue) - 4} className={atPt ? 'chart-text muted' : 'chart-text accent'} textAnchor="middle">{fmt(peakValue, series.unit, lang)}</text>}
        {cx !== null && <line x1={cx} y1={PAD.t - 6} x2={cx} y2={H - PAD.b} className="cursor" />}
        {atPt && <circle cx={atPt.x} cy={atPt.y} r="2.2" className="dot-new" />}
        {atPt && <text x={Math.min(W - 6, Math.max(6, atPt.x + (atPt.x > W / 2 ? -5 : 5)))} y={Math.max(PAD.t, atPt.y - 6)} className="chart-text accent" textAnchor={atPt.x > W / 2 ? 'end' : 'start'}>{fmt(atPt.v, series.unit, lang)}</text>}
    </Frame>
  );
}
