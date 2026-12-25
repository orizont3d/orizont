// The new chart forms, loaded only when a chart needs them: every unit sorted (ordered bars), from zero
// both ways (diverging bars) and two moments joined by a line (slope). Own SVG with the theme's tokens, like Chart;
// the whole chart is one image read by its text, every value in it.
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { fmtNum, type Series } from '@orizont3d/data/manifest';
import { focusedUnit, focusUnit, onUnitFocus, unitChartShown } from '../core/unit-focus';
import type { Lang } from '../core/types';
import { labelFits } from '../core/label-fit';
import { noteText, restName, speciesName } from '../core/species-names';
import { axisLabels } from '../core/axis-labels';
import { jumpsOf, placeNotes } from '../core/stock';
import { CENSUS_W, censusLayout } from '../core/census-chart';
import { groupedLayout } from '../core/grouped-layout';
import { bar100Layout } from '../core/bar100';
import { QuakeDots, RadialTime, Traces, TravelTime } from './ChartHazards';
import { Meteo } from './ChartMeteo';
import { YearChart } from './ChartYear';

import { text as i18nText } from '../i18n';
const W = 300;
const fmt = (v: number | null, unit: string | null | undefined, lang: Lang, signed = false) =>
  v === null ? '-' : `${signed && v > 0 ? '+' : ''}${fmtNum(v, lang, { maximumFractionDigits: 1 })}${unit ? ` ${unit}` : ''}`;

/** The neighbourhood in focus, shared with the map; a chart of units tells the map it is shown. */
function useUnitFocus(units: boolean) {
  const [focus, setFocus] = useState<string | null>(focusedUnit);
  useEffect(() => { if (!units) return; const release = unitChartShown(); const off = onUnitFocus(setFocus); return () => { off(); release(); }; }, [units]);
  return focus;
}

const KEYS = { ro: 'Săgețile trec prin valori, Home și End la capete.', en: 'The arrow keys step through the values, Home and End to the ends.' };

/**  On the bar forms: one tab stop, the arrows step through the rows, each said in a live region; for a chart of
 *  neighbourhoods the row stepped to is the one in focus on the map too. */
function useSteps(names: string[], units: boolean) {
  const [at, setAt] = useState<number | null>(null);
  const go = (i: number | null) => { setAt(i); if (units) focusUnit(i === null ? null : names[i]); };
  const onKeyDown = (e: KeyboardEvent) => {
    const last = names.length - 1;
    const next = { ArrowRight: (at ?? -1) + 1, ArrowDown: (at ?? -1) + 1, ArrowLeft: (at ?? 1) - 1, ArrowUp: (at ?? 1) - 1, Home: 0, End: last }[e.key];
    if (next === undefined || last < 0) return;
    e.preventDefault();
    go(Math.min(last, Math.max(0, next)));
  };
  return { at, keys: { tabIndex: 0, onKeyDown, onBlur: () => go(null) } };
}

/** A chart of neighbourhoods mounted out of sight (a hidden tab, a
 *  panel scrolled away) kept the map's neighbourhood hover on. The hover now lives only while the chart is on screen. */
export default function ChartMore({ series, lang, minFont }: { series: Series; lang: Lang; /** The least label size in the drawing's own units (the clip's 14 px at 1080p). */ minFont?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={box}><ChartForms series={series} lang={lang} seen={seen} minFont={minFont} /></div>;
}

function ChartForms({ series, lang, seen, minFont }: { series: Series; lang: Lang; seen: boolean; minFont?: number }) {
  const units = (series.kind === 'ordered' || series.form === 'grouped') && seen;
  const focus = useUnitFocus(units);
  // Small multiples step through their units, the other forms through x.
  const steps = useSteps(series.form === 'multiples' && series.units ? series.units.map((u) => u.name) : (series.x ?? []).map(String), units);
  // The other forms are stepped through from a wrapper, each unit and its value said (no mark drawn on them).
  const say = (i: number) => series.form === 'multiples' && series.units ? `${series.units[i].name}: ${series.units[i].values.map((v, k) => `${series.x[k]} ${fmt(typeof v === 'number' ? v : null, series.unit, lang)}`).join(', ')}` : `${series.x[i]} ${fmt(typeof series.values[i] === 'number' ? series.values[i] as number : null, series.unit, lang)}${series.values2 ? ` / ${fmt(typeof series.values2[i] === 'number' ? series.values2[i] as number : null, series.unit, lang)}` : ''}${series.from ? ` (${fmt(typeof series.from[i] === 'number' ? series.from[i] as number : null, series.unit, lang)})` : ''}`;
  const wrap = (form: ReactNode) => (
    <div {...steps.keys} aria-label={`${series.label[lang]}. ${KEYS[lang]}`} role="group">
      {form}
      <span className="visually-hidden" aria-live="polite">{steps.at !== null ? say(steps.at) : ''}</span>
    </div>
  );
  // M1b: the dot plot, the travel-time curves and the circle of events (ui/ChartHazards.tsx), each with its own table.
  if (series.form === 'dots') return wrap(<QuakeDots series={series} lang={lang} minFont={minFont} />);
  if (series.form === 'traveltime') return <TravelTime series={series} lang={lang} minFont={minFont} />;
  if (series.form === 'radialTime') return <RadialTime series={series} lang={lang} minFont={minFont} />;
  if (series.form === 'traces') return <Traces series={series} lang={lang} minFont={minFont} />;
  if (series.form === 'radial') return wrap(<Radial series={series} lang={lang} />);
  if (series.form === 'rose') return wrap(<Rose series={series} lang={lang} />);
  if (series.form === 'treemap') return wrap(<Treemap series={series} lang={lang} minFont={minFont} />);
  if (series.form === 'multiples') return wrap(<Multiples series={series} lang={lang} />);
  if (series.form === 'cumulative') return wrap(<Cumulative series={series} lang={lang} />);
  if (series.form === 'stock') return wrap(<Stock series={series} lang={lang} minFont={minFont} />);
  if (series.form === 'profile') return wrap(<Profile series={series} lang={lang} minFont={minFont} />);
  if (series.form === 'spans') return wrap(<Spans series={series} lang={lang} minFont={minFont} />);
  if (series.form === 'census') return wrap(<Census series={series} lang={lang} minFont={minFont} />);
  if (series.form === 'race' || series.kind === 'race') return wrap(<Race series={series} lang={lang} minFont={minFont} />);
  if (series.form === 'grid') return wrap(<Grid series={series} lang={lang} />);
  if (series.form === 'bar100') return wrap(<Bar100 series={series} lang={lang} minFont={minFont} />);
  if (series.form === 'grouped') return <Grouped series={series} lang={lang} focus={focus} steps={steps} minFont={minFont} />;
  if (series.form === 'dumbbell') return wrap(<Dumbbell series={series} lang={lang} />);
  if (series.form === 'year' && series.year) return <YearChart series={series} lang={lang} />;
  if (series.form === 'meteo' && series.meteo) return <Meteo series={series} lang={lang} />;
  const values = series.values.map((v) => (typeof v === 'number' ? v : null));
  const n = values.length;
  const signed = series.kind === 'diverging';
  const caption = (
    <figcaption><span className="eyebrow">{series.label[lang]}</span>{series.note && <small className="mono muted"> · {noteText(series.note[lang], lang)}</small>}</figcaption>
  );
  if (series.kind === 'slope') {
    const from = (series.from ?? []).map((v) => (typeof v === 'number' ? v : null));
    const all = [...from, ...values].filter((v): v is number => v !== null);
    const lo = Math.min(...all), hi = Math.max(...all);
    // Taller, narrower side margins, the end labels pushed apart so none overlaps (dodging).
    const h = Math.max(170, 20 * n + 40), top = 22, bottom = h - 12;
    const y = (v: number) => bottom - ((v - lo) / Math.max(1e-9, hi - lo)) * (bottom - top);
    const L = 34, R = W - 120, gap = 12;
    const [m0, m1] = series.moments ?? ['', ''];
    const text = `${series.label[lang]}, ${m0} / ${m1}: ${series.x.map((k, i) => `${k} ${fmt(from[i], series.unit, lang)} / ${fmt(values[i], series.unit, lang)}`).join(', ')}`;
    const ends = values.map((v, i) => ({ i, y: v === null ? null : y(v) })).filter((e): e is { i: number; y: number } => e.y !== null).sort((a, b) => a.y - b.y);
    for (let k = 1; k < ends.length; k++) ends[k].y = Math.max(ends[k].y, ends[k - 1].y + gap);
    const over = ends.length ? Math.max(0, ends[ends.length - 1].y - (h - 4)) : 0;
    for (let k = ends.length - 1; k >= 0; k--) { ends[k].y -= over; if (k < ends.length - 1) ends[k].y = Math.min(ends[k].y, ends[k + 1].y - gap); }
    const labelY = new Map(ends.map((e) => [e.i, e.y]));
    const starts = [...new Set(from.filter((v): v is number => v !== null))];
    return (
      <figure className="chart">{caption}
        <svg viewBox={`0 0 ${W} ${h}`} width="100%" role="img" aria-label={`${text}. ${KEYS[lang]}`} {...steps.keys}>
          <text x={L} y={12} className="chart-text muted" textAnchor="middle">{m0}</text>
          <text x={R} y={12} className="chart-text muted" textAnchor="middle">{m1}</text>
          {starts.map((v) => <text key={v} x={L - 5} y={y(v) + 3} className="chart-text muted" textAnchor="end">{fmt(v, series.unit, lang)}</text>)}
          {values.map((v, i) => (v === null || from[i] === null ? null : (
            <g key={String(series.x[i])}>
              <line x1={L} y1={y(from[i]!)} x2={R} y2={y(v)} className={i === series.current ? 'line accent' : 'line'} />
              <circle cx={L} cy={y(from[i]!)} r={2} className="bar" /><circle cx={R} cy={y(v)} r={2} className="bar accent" />
              {Math.abs((labelY.get(i) ?? y(v)) - y(v)) > 1 && <line x1={R + 2} y1={y(v)} x2={R + 6} y2={labelY.get(i)! - 3} className="cursor" />}
              <text x={R + 7} y={(labelY.get(i) ?? y(v)) + 3} className={i === series.current ? 'chart-text accent' : 'chart-text'}>{String(series.x[i])} {fmt(v, series.unit, lang)}</text>
            </g>
          )))}
        </svg>
        <span className="visually-hidden" aria-live="polite">{steps.at !== null ? say(steps.at) : ''}</span>
      </figure>
    );
  }
  // Ordered or diverging bars: one row per unit, the name at the right, the value beside its bar.
  const rowH = n > 24 ? 10 : 13;
  const h = 6 + n * rowH;
  const lo = Math.min(0, ...values.map((v) => v ?? 0)), hi = Math.max(0, ...values.map((v) => v ?? 0));
  const span = Math.max(1e-9, hi - lo), barW = W - 130, x0 = 4 + (-lo / span) * barW;
  const xOf = (v: number) => 4 + ((v - lo) / span) * barW;
  const text = `${series.label[lang]}: ${series.x.map((k, i) => `${k} ${fmt(values[i], series.unit, lang, signed)}`).join(', ')}`;
  return (
    <figure className="chart">{caption}
      <svg viewBox={`0 0 ${W} ${h}`} width="100%" role="img" aria-label={`${text}. ${KEYS[lang]}`} {...steps.keys}>
        {signed && <line x1={x0} y1={0} x2={x0} y2={h} className="cursor" />}
        {values.map((v, i) => {
          const a = xOf(Math.min(0, v ?? 0)), b = xOf(Math.max(0, v ?? 0));
          return (
            <g key={String(series.x[i])} transform={`translate(0 ${3 + i * rowH})`} onMouseEnter={units ? () => focusUnit(String(series.x[i])) : undefined} onMouseLeave={units ? () => focusUnit(null) : undefined}>
              <rect x={a} y={1} width={Math.max(1, b - a)} height={rowH - 3} className={i === series.current || i === steps.at || focus === String(series.x[i]) ? 'bar accent' : 'bar'} rx="1" />
              <text x={barW + 10} y={rowH - 3} className={i === series.current || i === steps.at || focus === String(series.x[i]) ? 'chart-text accent' : 'chart-text muted'} style={{ fontSize: rowH - 2 }}>{String(series.x[i])} {fmt(v, series.unit, lang, signed)}</text>
            </g>
          );
        })}
      </svg>
      <span className="visually-hidden" aria-live="polite">{steps.at !== null ? `${series.x[steps.at]} ${fmt(values[steps.at], series.unit, lang, signed)}` : ''}</span>
    </figure>
  );
}


const Caption = ({ series, lang }: { series: Series; lang: Lang }) => (
  <figcaption><span className="eyebrow">{series.label[lang]}</span>{series.note && <small className="mono muted"> · {noteText(series.note[lang], lang)}</small>}</figcaption>
);
const nums = (v: (number | null)[]) => v.map((x) => (typeof x === 'number' ? x : null));

/** Form 8: the 24 hours on a clock face, midnight at the top, the value as the radius. */
function Radial({ series, lang }: { series: Series; lang: Lang }) {
  const v = nums(series.values), n = v.length, max = Math.max(1e-9, ...v.map((x) => x ?? 0));
  const c = 80, r0 = 18, r1 = 70, size = 2 * c;
  const at = (i: number, val: number) => { const a = (i / n) * 2 * Math.PI - Math.PI / 2, r = r0 + (val / max) * (r1 - r0); return [c + r * Math.cos(a), c + r * Math.sin(a)]; };
  const pts = v.map((x, i) => at(i, x ?? 0));
  const path = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('') + 'Z';
  let peak = 0; v.forEach((x, i) => { if ((x ?? -1) > (v[peak] ?? -1)) peak = i; });
  const text = `${series.label[lang]}: ${series.x.map((k, i) => `${k} ${fmt(v[i], series.unit, lang)}`).join(', ')}`;
  return (
    <figure className="chart"><Caption series={series} lang={lang} />
      <svg viewBox={`0 0 ${size} ${size}`} width="60%" role="img" aria-label={text}>
        {[0.5, 1].map((k) => <circle key={k} cx={c} cy={c} r={r0 + k * (r1 - r0)} className="cursor" fill="none" />)}
        <path d={path} className="area" /><path d={path} className="line" fill="none" />
        {[0, 6, 12, 18].map((h) => { const [x, y] = at(h, max * 1.18); return <text key={h} x={x} y={y + 3} className="chart-text muted" textAnchor="middle">{String(h).padStart(2, '0')}</text>; })}
        <text x={c} y={c + 3} className="chart-text accent" textAnchor="middle">{String(series.x[peak]).padStart(2, '0')}</text>
      </svg>
    </figure>
  );
}

/** Squarified rectangles (Bruls, Huizing, van Wijk 2000) for values already sorted large to small, in a w x h box. */
export function squarify(values: number[], w: number, h: number): [number, number, number, number][] {
  const total = values.reduce((a, b) => a + b, 0) || 1;
  const area = values.map((v) => (v / total) * w * h);
  const out: [number, number, number, number][] = [];
  let x = 0, y = 0, W = w, H = h, i = 0;
  while (i < area.length) {
    const side = Math.min(W, H);
    const row: number[] = [area[i]];
    const worst = (r: number[]) => { const s = r.reduce((a, b) => a + b, 0), mx = Math.max(...r), mn = Math.min(...r); return Math.max((side * side * mx) / (s * s), (s * s) / (side * side * mn)); };
    while (i + row.length < area.length && worst([...row, area[i + row.length]]) <= worst(row)) row.push(area[i + row.length]);
    const sum = row.reduce((a, b) => a + b, 0), thick = sum / side;
    let off = 0;
    for (const a of row) {
      const len = a / thick;
      out.push(W >= H ? [x, y + off, thick, len] : [x + off, y, len, thick]);
      off += len;
    }
    if (W >= H) { x += thick; W -= thick; } else { y += thick; H -= thick; }
    i += row.length;
  }
  return out;
}

/** A treemap, each tile's area its share (the species of a city's trees). (unreadable at
 *  1080p): the five largest species named by their common name and share, at `minFont` or more, on tiles faint enough
 *  for their text to keep its contrast (the largest a stronger tint of the accent); the rest ("other 434 species") a quiet tile at the end, never the first; the largest named in the
 *  accent. When one of the five names cannot fit its tile at `minFont`, the same top five and the rest as horizontal
 *  bars instead (the chart study's warning on a treemap's small labels). */
function Treemap({ series, lang, minFont = 9 }: { series: Series; lang: Lang; minFont?: number }) {
  const v = nums(series.values).map((x) => x ?? 0);
  const rest = series.x.findIndex((k) => restName(String(k), lang) !== null);
  // Large to small (squarify's order), the rest tile last whatever its size.
  const order = v.map((_, i) => i).filter((i) => i !== rest).sort((a, b) => v[b] - v[a]).concat(rest >= 0 ? [rest] : []);
  const H = 180, laid = squarify(order.map((i) => v[i]), W, H), total = v.reduce((a, b) => a + b, 0) || 1;
  const rects = order.map((i, k) => ({ i, r: laid[k] }));
  const top = order[0] !== rest ? order[0] : undefined, five = order.filter((i) => i !== rest).slice(0, 5);
  const pct = (x: number) => `${Math.round((x / total) * 100)}%`;
  const nameOf = (i: number) => restName(String(series.x[i]), lang) ?? speciesName(String(series.x[i]), lang, series.common?.[i]);
  const text = `${series.label[lang]}: ${series.x.map((_, i) => `${nameOf(i)} ${fmt(v[i], series.unit, lang)} (${pct(v[i])})`).join(', ')}`;
  const fits = (i: number) => { const [, , w, h] = laid[order.indexOf(i)]; return h >= minFont * 2.8 && labelFits(nameOf(i), w, minFont, 4) && labelFits(pct(v[i]), w, minFont, 4); };
  if (!five.every(fits)) return <SpeciesBars series={series} lang={lang} minFont={minFont} rows={[...five, ...(rest >= 0 ? [rest] : [])]} nameOf={nameOf} pct={pct} values={v} text={text} />;
  return (
    <figure className="chart"><Caption series={series} lang={lang} />
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="group" aria-label={text}>
        {rects.map(({ i, r: [x, y, w, h] }, k) => {
          const named = five.includes(i), quiet = i === rest, name1 = `${nameOf(i)}: ${fmt(v[i], series.unit, lang)} (${pct(v[i])})`;
          return (
            <g key={i} role="img" tabIndex={0} aria-label={name1}>
              <title>{name1}</title>
              <rect x={x + 0.5} y={y + 0.5} width={Math.max(0, w - 1)} height={Math.max(0, h - 1)} className={i === top ? 'bar accent' : 'bar'} opacity={i === top ? 0.38 : quiet ? 0.1 : 0.12 + 0.18 * (1 - k / rects.length)} />
              {(named || (quiet && fitsQuiet(nameOf(i), w, h, minFont))) && <text x={x + 4} y={y + 4 + minFont} className={quiet ? 'chart-text muted' : 'chart-text strong'} style={{ fontSize: minFont }}>{nameOf(i)}</text>}
              {(named || (quiet && fitsQuiet(nameOf(i), w, h, minFont))) && <text x={x + 4} y={y + 4 + minFont * 2.2} className={i === top ? 'chart-text accent' : 'chart-text muted'} style={{ fontSize: minFont }}>{pct(v[i])}</text>}
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
const fitsQuiet = (name: string, w: number, h: number, minFont: number) => h >= minFont * 2.8 && labelFits(name, w, minFont, 4);

/** The treemap's fallback: one row per species of the top five, then the rest, each a name and its share over a bar
 *  (its length the share of the largest row); the top in the accent, the rest quiet. Text on the panel, not on a tile. */
function SpeciesBars({ series, lang, minFont, rows, nameOf, pct, values, text }: { series: Series; lang: Lang; minFont: number; rows: number[]; nameOf: (i: number) => string; pct: (x: number) => string; values: number[]; text: string }) {
  const row = minFont * 2.7, h = rows.length * row + 4, max = Math.max(1e-9, ...rows.map((i) => values[i]));
  return (
    <figure className="chart"><Caption series={series} lang={lang} />
      <svg viewBox={`0 0 ${W} ${h}`} width="100%" role="group" aria-label={text}>
        {rows.map((i, k) => {
          const y = k * row + 2, quiet = k === rows.length - 1 && restName(String(series.x[i]), lang) !== null;
          return (
            <g key={i} role="img" tabIndex={0} aria-label={`${nameOf(i)}: ${fmt(values[i], series.unit, lang)} (${pct(values[i])})`}>
              <text x={0} y={y + minFont} className={quiet ? 'chart-text muted' : 'chart-text strong'} style={{ fontSize: minFont }}>{nameOf(i)}</text>
              <text x={W} y={y + minFont} className={k === 0 ? 'chart-text accent' : 'chart-text muted'} textAnchor="end" style={{ fontSize: minFont }}>{pct(values[i])}</text>
              <rect x={0} y={y + minFont * 1.4} width={Math.max(1, (values[i] / max) * W)} height={minFont * 0.8} className={k === 0 ? 'bar accent' : 'bar'} opacity={k === 0 ? 1 : quiet ? 0.25 : 0.7} />
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

/** Small multiples, one tiny area chart per unit on one common scale (`max`), four to a row, the unit's last
 *  value written; the eye compares shapes because the scale never changes between cells. */
function Multiples({ series, lang }: { series: Series; lang: Lang }) {
  if (series.units?.some((u) => u.shape)) return <UnitCards series={series} lang={lang} />;
  const units = series.units ?? [], cols = 4, cw = W / cols, ch = 56, rows = Math.ceil(units.length / cols), h = rows * ch + 4;
  const max = Math.max(1e-9, series.max ?? Math.max(...units.flatMap((u) => u.values.map((v) => v ?? 0))));
  const last = (u: { values: (number | null)[] }) => [...u.values].reverse().find((v) => v !== null) ?? null;
  const text = `${series.label[lang]}: ${units.map((u) => `${u.name} ${fmt(last(u), series.unit, lang)}`).join(', ')}`;
  return (
    <figure className="chart"><Caption series={series} lang={lang} />
      <svg viewBox={`0 0 ${W} ${h}`} width="100%" role="img" aria-label={text}>
        {units.map((u, k) => {
          const x0 = (k % cols) * cw + 4, y0 = Math.floor(k / cols) * ch, iw = cw - 8, top = y0 + 14, bottom = y0 + ch - 6, n = u.values.length;
          const px = (i: number) => x0 + (i / Math.max(1, n - 1)) * iw, py = (v: number) => bottom - (v / max) * (bottom - top);
          const pts = u.values.map((v, i) => `${px(i).toFixed(1)} ${py(v ?? 0).toFixed(1)}`);
          const area = `M${px(0).toFixed(1)} ${bottom}L${pts.join('L')}L${px(n - 1).toFixed(1)} ${bottom}Z`;
          return (
            <g key={k}>
              <text x={x0} y={y0 + 10} className="chart-text" >{u.name.length > 14 ? `${u.name.slice(0, 13)}.` : u.name}</text>
              <line x1={x0} y1={bottom} x2={x0 + iw} y2={bottom} className="cursor" />
              <path d={area} className={k === series.current ? 'area accent' : 'area'} />
              <path d={`M${pts.join('L')}`} className={k === series.current ? 'line accent' : 'line'} fill="none" />
              <text x={x0 + iw} y={top - 2} className="chart-text muted" textAnchor="end">{fmt(last(u), null, lang)}</text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

/** The streets' orientation as a rose (Nightingale): a wedge per bearing bin, drawn twice (a street runs both
 *  ways), the area true to the length (radius on the square root), north at the top; the two main bearings named. */
function Rose({ series, lang }: { series: Series; lang: Lang }) {
  const v = nums(series.values), n = v.length, max = Math.max(1e-9, ...v.map((x) => x ?? 0));
  const c = 80, r1 = 72, size = 2 * c, step = 180 / n;
  const wedge = (deg: number, r: number) => {
    const a0 = ((deg - 90) * Math.PI) / 180, a1 = ((deg + step - 90) * Math.PI) / 180;
    return `M${c} ${c}L${(c + r * Math.cos(a0)).toFixed(1)} ${(c + r * Math.sin(a0)).toFixed(1)}A${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${(c + r * Math.cos(a1)).toFixed(1)} ${(c + r * Math.sin(a1)).toFixed(1)}Z`;
  };
  const order = v.map((_, i) => i).sort((a, b) => (v[b] ?? 0) - (v[a] ?? 0));
  const deg = (i: number) => `${String(series.x[i])}°`;
  const text = `${series.label[lang]}: ${order.slice(0, 3).map((i) => `${deg(i)} ${fmt(v[i], series.unit, lang)}`).join(', ')}; ${series.x.map((k, i) => `${k}° ${fmt(v[i], series.unit, lang)}`).join(', ')}`;
  return (
    <figure className="chart"><Caption series={series} lang={lang} />
      <svg viewBox={`0 0 ${size} ${size}`} width="60%" role="img" aria-label={text}>
        <circle cx={c} cy={c} r={r1} className="cursor" fill="none" />
        {v.map((x, i) => {
          const r = Math.sqrt((x ?? 0) / max) * r1, d0 = Number(series.x[i]);
          const top = i === order[0] || i === order[1];
          return <g key={i}><path d={wedge(d0, r)} className={top ? 'bar accent' : 'bar'} /><path d={wedge(d0 + 180, r)} className={top ? 'bar accent' : 'bar'} /></g>;
        })}
        {['N', 'E', 'S', 'W'].map((k, i) => { const a = (i * 90 - 90) * Math.PI / 180; return <text key={k} x={c + (r1 + 6) * Math.cos(a)} y={c + (r1 + 6) * Math.sin(a) + 3} className="chart-text muted" textAnchor="middle">{k}</text>; })}
      </svg>
    </figure>
  );
}

/** Form 7: "at least k": the share of the total from each category up, read left to right. */
function Cumulative({ series, lang }: { series: Series; lang: Lang }) {
  const v = nums(series.values).map((x) => x ?? 0), total = Math.max(1e-9, v.reduce((a, b) => a + b, 0));
  const up = v.map((_, i) => (100 * v.slice(i).reduce((a, b) => a + b, 0)) / total);
  const W2 = 300, H2 = 110, L = 8, R = W2 - 8, T = 14, B = H2 - 18;
  const x = (i: number) => L + (i / Math.max(1, v.length - 1)) * (R - L), y = (p: number) => B - (p / 100) * (B - T);
  const path = up.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p).toFixed(1)}`).join('');
  const text = `${series.label[lang]}: ${series.x.map((k, i) => `${i18nText(lang, 'charts.atLeast')} ${k} ${up[i].toFixed(0)} %`).join(', ')}`;
  return (
    <figure className="chart"><Caption series={series} lang={lang} />
      <svg viewBox={`0 0 ${W2} ${H2}`} width="100%" role="img" aria-label={text}>
        <path d={`${path} L${x(v.length - 1)} ${B} L${x(0)} ${B} Z`} className="area" /><path d={path} className="line" />
        {up.map((p, i) => (i === 0 || i === up.length - 1 || i === Math.floor(up.length * 0.66) ? <text key={i} x={x(i)} y={y(p) - 4} className="chart-text accent" textAnchor="middle">{p.toFixed(0)} %</text> : null))}
        {axisLabels(series.x.flatMap((k, i) => (i % 2 === 0 ? [{ i, text: String(k), x: x(i) }] : [])), 2, W2 - 2).map((l) => <text key={l.i} x={l.x} y={H2 - 4} className="chart-text muted" textAnchor={l.anchor}>{String(series.x[l.i])}</text>)}
      </svg>
    </figure>
  );
}

/** A stock counted on a date each year (the OSM trees on 1 January) as a cumulative step line over its area, grown to
 *  `cursor` while the trees bloom; its two largest one-year rises named, a fall drawn as it is (never smoothed away).
 *  The whole series in the text and in a table for screen readers, as every chart. In the clip its labels are
 *  `minFont` or more (14 px at 1080p: the axis years and the rises read, not only the cursor's value), the margins
 *  grown with them. */
function Stock({ series, lang, minFont = 9 }: { series: Series; lang: Lang; minFont?: number }) {
  const clip = `stock-${useId().replace(/[^\w-]/g, '')}`;
  const v = nums(series.values), n = v.length, max = Math.max(1e-9, ...v.map((x) => x ?? 0));
  const fs = Math.max(9, minFont), k = fs / 9, size = fs > 9 ? { fontSize: fs } : undefined;
  const W2 = 300, H2 = series.aspect ? Math.round(W2 / series.aspect) : 120, L = 8, R = W2 - 8, T = 30 * k, B = H2 - 18 * k;
  const x = (i: number) => L + (i / Math.max(1, n - 1)) * (R - L), y = (val: number | null) => B - ((val ?? 0) / max) * (B - T);
  const full = series.cursor === undefined || series.cursor >= n - 1;
  const c = full ? n - 1 : Math.max(0, series.cursor ?? 0), at = Math.min(n - 1, Math.floor(c + 1e-9));
  // The count holds through the year and steps on the next 1 January (up, or down where trees were removed).
  const line = v.map((val, i) => (i === 0 ? `M${x(0).toFixed(1)} ${y(val).toFixed(1)}` : `H${x(i).toFixed(1)}V${y(val).toFixed(1)}`)).join('');
  const jumps = jumpsOf(series.values);
  // Over GHSL's epochs each x is a span ("1990-1995", the first "before 1975"), on the axis shortened ("1990-95").
  const xs = series.x.map(Number);
  const range = (i: number) => (series.epochs ? (i === 0 ? `${i18nText(lang, 'charts.before')} ${xs[0]}` : `${xs[i - 1]}-${xs[i]}`) : String(series.x[i]));
  const tick = (i: number) => (series.epochs ? (i === 0 ? `<${xs[0]}` : `${xs[i - 1]}-${String(xs[i]).slice(-2)}`) : String(series.x[i]));
  const rise = (j: { i: number; rise: number }) => (series.risesDuring && !series.epochs && j.i > 0 ? `+${fmt(j.rise, null, lang)} ${i18nText(lang, 'charts.in')} ${series.x[j.i - 1]}` : `+${fmt(j.rise, null, lang)} (${series.epochs ? tick(j.i) : series.x[j.i]})`);
  const text = `${series.label[lang]}: ${series.x.map((_, i) => `${range(i)} ${fmt(v[i], series.unit, lang)}`).join(', ')}. ${i18nText(lang, 'charts.theLargestRises')}: ${jumps.map(rise).join(', ')}`;
  const mid = Math.floor((n - 1) / 2);
  // The notes stand in the free band over the series (its highest point is at T), a line height apart, the larger first.
  const noteY = T - 6 * k, rowH = 1.4 * fs;
  const shown = jumps.map((j, r) => ({ j, r })).filter(({ j }) => j.i <= c + 1e-9);
  const placed = placeNotes(shown.map(({ j }) => ({ key: j.i, x: x(j.i), w: spanLabelWidth(rise(j), fs) })), L, R, rowH);
  const noteSlots = shown.flatMap(({ j, r }) => { const p = placed.find((q) => q.key === j.i); return p ? [{ j, r, p }] : []; });
  return (
    <figure className="chart"><Caption series={series} lang={lang} />
      <svg viewBox={`0 0 ${W2} ${H2}`} width="100%" role="img" aria-label={text}>
        <defs><clipPath id={clip}><rect x={0} y={0} width={x(c) + (full ? 2 : 0)} height={H2} /></clipPath></defs>
        <g clipPath={`url(#${clip})`}><path d={`${line}V${B}H${x(0).toFixed(1)}Z`} className="area" /><path d={line} className="line" /></g>
        {!full && <line x1={x(c)} x2={x(c)} y1={T - 4} y2={B} className="cursor" />}
        {/* The count's day said, "1 Jan 2026" (a stock is counted on 1 January), so it never reads as today's. */}
        <text x={L} y={11 * k} className="chart-text ui accent" style={size}>{series.epochs ? `${range(at)}: ${fmt(v[at], series.unit, lang)}` : series.stockLabel ? `${(at === n - 1 ? series.stockLabel.last : series.stockLabel.other)[lang].replace('{year}', String(series.x[at]))}: ${fmt(v[at], series.unit, lang)}` : `${i18nText(lang, 'charts.t1Jan')} ${series.x[at]}: ${fmt(v[at], series.unit, lang)}`}</text>
        {noteSlots.map(({ j, r, p }) => (
          <g key={j.i}>
            <line x1={x(j.i)} x2={x(j.i)} y1={noteY + 2} y2={y(v[j.i])} strokeWidth={0.6} style={{ stroke: 'var(--text-muted, #8a8f98)' }} />
            <text x={p.x0} y={noteY} className={r === 0 ? 'chart-text ui accent' : 'chart-text ui'} style={size} textAnchor="start">{rise(j)}</text>
          </g>
        ))}
        {[0, mid, n - 1].filter((i, q, a) => n > 0 && a.indexOf(i) === q).map((i) => <text key={i} x={x(i)} y={H2 - 4} className="chart-text ui muted" style={size} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}>{tick(i)}</text>)}
      </svg>
      <table className="visually-hidden">
        <caption>{series.label[lang]}</caption>
        <thead><tr><th scope="col">{series.epochs ? (i18nText(lang, 'charts.epoch')) : i18nText(lang, 'charts.year')}</th><th scope="col">{i18nText(lang, 'charts.total')}</th><th scope="col">{i18nText(lang, 'charts.changeOnTheYearBefore')}</th></tr></thead>
        <tbody>{series.x.map((k, i) => <tr key={String(k)}><th scope="row">{range(i)}</th><td>{fmt(v[i], series.unit, lang)}</td><td>{i > 0 && v[i] !== null && v[i - 1] !== null ? fmt((v[i] as number) - (v[i - 1] as number), null, lang, true) : '-'}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}

/** A height profile along a line, km on x, metres on y on a fixed scale (`min` to `max`, the
 *  place's whole relief, so a flat ride reads flat), grown to `cursor` (a fractional index; none: in full) with the
 *  ribbon drawing the line. */
/** The sources on a time line, a bar a span (Priestley's chart), the one in view lit (`cursor`), its
 *  years at its ends; a one-year span a dot. */
/** A span label's width in the chart's units (the chart text runs about 0.52 em a character). */
export const spanLabelWidth = (label: string, fs: number) => label.length * fs * 0.52;
function Spans({ series, lang, minFont = 9 }: { series: Series; lang: Lang; minFont?: number }) {
  const spans = series.spans ?? [];
  const fs = Math.max(9, minFont), k = fs / 9, size = fs > 9 ? { fontSize: fs } : undefined;
  const W2 = 300, L = 8, R = W2 - 8, rowH = 16 * k, T = 8 * k, H2 = T + spans.length * rowH + 16 * k, B = H2 - 12 * k;
  const lo = Math.min(...spans.map((s) => s.from)) - 10, hi = Math.max(...spans.map((s) => s.to)) + 5;
  const x = (year: number) => L + ((year - lo) / Math.max(1, hi - lo)) * (R - L);
  const lit = series.cursor === undefined ? -1 : Math.round(series.cursor);
  // When every span is a dated point, the axis carries those years alone (1617, 1955, 2026).
  const points = spans.length > 0 && spans.every((s) => s.from === s.to);
  const ticks = (points ? spans.map((s) => s.from) : [lo + 10, Math.round((lo + hi) / 2 / 50) * 50, hi - 5]).filter((v, i, a) => a.indexOf(v) === i);
  return (
    <figure className="chart"><Caption series={series} lang={lang} />
      <svg viewBox={`0 0 ${W2} ${H2}`} width="100%" role="img" aria-label={`${series.label[lang]}: ${spans.map((s) => `${s.label[lang]} ${s.from === s.to ? s.from : `${s.from}-${s.to}`}`).join(', ')}`}>
        <line x1={L} x2={R} y1={B} y2={B} className="cursor" opacity={0.35} />
        {ticks.map((t) => <text key={t} x={x(t)} y={H2 - 2} className="chart-text muted" style={size} textAnchor="middle">{t}</text>)}
        {spans.map((s, i) => {
          const y = T + i * rowH, on = i === lit, x0 = x(s.from), x1 = Math.max(x(s.to), x0 + 3 * k);
          // The lit span's years after its label, unless the label already leads with them.
          const label = `${s.label[lang]}${on && !/^\d/.test(s.label[lang]) ? ` · ${s.from === s.to ? s.from : `${s.from}-${s.to}`}` : ''}`;
          // A label that would run past the chart's right edge sits
          // to the left of its bar instead (Priestley's own way), right-aligned; never past the edge.
          const left = x1 + 4 * k + spanLabelWidth(label, fs) > R && x0 - 4 * k - spanLabelWidth(label, fs) >= L;
          return (
            <g key={s.id}>
              <rect x={x0} y={y + 3 * k} width={x1 - x0} height={rowH - 8 * k} rx={1.5 * k} className={on ? 'bar accent' : 'bar'} />
              <text x={left ? x0 - 4 * k : x1 + 4 * k} y={y + rowH - 5 * k} textAnchor={left ? 'end' : 'start'} className={on ? 'chart-text accent strong' : 'chart-text muted'} style={size}>{label}</text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

/** The censuses as dots on the calendar, each value written, none joined (core/census-chart.ts); the lit ones in the
 *  accent, the others as rings; the footnote under the years (in the drawing, so the clip's image has it); the Landsat
 *  epoch on screen a faint dashed line. Nothing animates: the same under reduced motion. */
function Census({ series, lang, minFont = 9 }: { series: Series; lang: Lang; minFont?: number }) {
  const fs = Math.max(9, minFont), size = fs > 9 ? { fontSize: fs } : undefined;
  const note = series.note?.[lang];
  const lay = censusLayout(series, (v) => fmt(v, null, lang), fs, note);
  const shown = new Set(lay.dots.map((d) => d.year));
  const text = `${series.label[lang]}: ${series.x.map((x, i) => `${x} ${fmt(typeof series.values[i] === 'number' ? series.values[i] as number : null, series.unit, lang)}${(series.star ?? []).map(Number).includes(Number(x)) ? '*' : ''}`).join(', ')}${note ? `. ${note}` : ''}${series.mark ? `. ${series.mark.label}` : ''}`;
  return (
    <figure className="chart"><figcaption><span className="eyebrow">{series.label[lang]}</span></figcaption>
      <svg viewBox={`0 0 ${CENSUS_W} ${lay.h}`} width="100%" role="img" aria-label={text}>
        <line x1={lay.L} x2={lay.R} y1={lay.B} y2={lay.B} className="cursor" opacity={0.35} />
        {lay.mark && <><line x1={lay.mark.x} x2={lay.mark.x} y1={lay.mark.label.y + 3} y2={lay.B} className="cursor" opacity={0.6} /><text x={lay.mark.label.x} y={lay.mark.label.y} textAnchor={lay.mark.label.anchor} className="chart-text muted" style={size}>{lay.mark.label.text}</text></>}
        {lay.dots.map((d) => (d.lit ? <circle key={d.year} cx={d.cx} cy={d.cy} r={3.2 * (fs / 9)} className="bar accent" /> : <circle key={d.year} cx={d.cx} cy={d.cy} r={2.6 * (fs / 9)} className="dot-old" />))}
        {lay.labels.map((l, i) => <text key={i} x={l.x} y={l.y} textAnchor={l.anchor} className={l.lit ? 'chart-text accent' : 'chart-text'} style={size}>{l.text}</text>)}
        {lay.ticks.map((t) => <text key={t.text} x={t.x} y={lay.B + 14 * (fs / 9)} textAnchor={t.anchor} className="chart-text muted" style={size}>{t.text}</text>)}
        {lay.note && <text x={lay.L} y={lay.note.y} className="chart-text muted" style={size}>{lay.note.text}</text>}
      </svg>
      <table className="visually-hidden">
        <caption>{series.label[lang]}</caption>
        <thead><tr><th scope="col">{i18nText(lang, 'charts.census')}</th><th scope="col">{i18nText(lang, 'charts.population')}</th></tr></thead>
        <tbody>{series.x.map((x, i) => <tr key={String(x)}><th scope="row">{String(x)}</th><td>{shown.has(Number(x)) ? `${fmt(series.values[i] as number, series.unit, lang)}${(series.star ?? []).map(Number).includes(Number(x)) ? '*' : ''}` : '-'}</td></tr>)}</tbody>
        {note && <tfoot><tr><td colSpan={2}>{note}</td></tr></tfoot>}
      </table>
    </figure>
  );
}

function Profile({ series, lang, minFont = 9 }: { series: Series; lang: Lang; minFont?: number }) {
  const clip = `profile-${useId().replace(/[^\w-]/g, '')}`;
  const v = nums(series.values), n = v.length, have = v.filter((x): x is number => x !== null);
  // A second line over the ground (the line of sight), on the same scale.
  const v2 = series.values2 ? nums(series.values2) : null, both = [...have, ...(v2 ?? []).filter((x): x is number => x !== null)];
  const lo = series.min ?? Math.min(...both), hi = Math.max(lo + 1, series.max ?? Math.max(...both));
  const fs = Math.max(9, minFont), k = fs / 9, size = fs > 9 ? { fontSize: fs } : undefined;
  const W2 = 300, H2 = 120, L = 8, R = W2 - 40 * k, T = 30 * k, B = H2 - 18 * k;
  const km = series.x.map(Number), last = km[n - 1] || 1;
  const first = series.clock ? km[0] : 0, span = Math.max(1e-9, last - first);
  const x = (i: number) => L + ((km[i] - first) / span) * (R - L), y = (val: number) => B - ((val - lo) / (hi - lo)) * (B - T);
  const xAt = (q: number) => L + ((q - first) / span) * (R - L);
  const full = series.cursor === undefined || series.cursor >= n - 1;
  const c = full ? n - 1 : Math.max(0, series.cursor ?? 0), at = Math.min(n - 1, Math.round(c));
  const xc = full ? R : x(Math.floor(c)) + (c % 1) * ((Math.ceil(c) < n ? x(Math.ceil(c)) : R) - x(Math.floor(c)));
  const pts = v.map((val, i) => (val === null ? null : `${x(i).toFixed(1)} ${y(val).toFixed(1)}`)).filter(Boolean);
  const line = pts.length ? `M${pts.join('L')}` : '';
  const pts2 = v2 ? v2.map((val, i) => (val === null ? null : `${x(i).toFixed(1)} ${y(val).toFixed(1)}`)).filter(Boolean) : [];
  const line2 = pts2.length ? `M${pts2.join('L')}` : '';
  // The minutes past the last value are a gap, never a reading: the reading at the end of the axis was "5:59 p.m.:
  // 34.1 km/h", the 5:29 p.m. value under the 5:59 p.m. time. The reading names the minute of its own value, and the
  // gap is a gray band.
  const lastI = v.reduce<number>((a, q, i) => (q === null ? a : i), -1);
  const shownAt = v[at] === null && lastI >= 0 && at > lastI ? lastI : at;
  const here = v[shownAt] ?? null;
  const gapFrom = lastI >= 0 && lastI < n - 1 ? lastI + 1 : null;
  // `clock` = the x are hours of the day (4 to 6 p.m.): the axis and the readings as clock times.
  const clockText = (q: number) => { const hh = Math.floor(q + 1e-6), mm = Math.round((q - hh) * 60), H = mm === 60 ? hh + 1 : hh, M = mm === 60 ? 0 : mm; const mm2 = String(M).padStart(2, '0'); return i18nText(lang, 'clipDraw.clockHours') === '12' ? `${H > 12 ? H - 12 : H}:${mm2} ${i18nText(lang, H >= 12 ? 'clipDraw.pm' : 'clipDraw.am')}` : `${H}:${mm2}`; };
  const kmText = (q: number) => (series.clock ? clockText(q) : `${fmt(Math.round(q * 10) / 10, null, lang)} km`);
  const x0 = series.clock ? km[0] : 0;
  const text = `${series.label[lang]}: ${i18nText(lang, 'charts.from')} ${fmt(have[0] ?? null, series.unit, lang)} ${lang === 'ro' ? 'la' : 'to'} ${fmt(have[have.length - 1] ?? null, series.unit, lang)} ${i18nText(lang, 'charts.over')} ${kmText(last)}; ${i18nText(lang, 'charts.lowest')} ${fmt(Math.min(...have), series.unit, lang)}, ${i18nText(lang, 'charts.highest')} ${fmt(Math.max(...have), series.unit, lang)}`;
  return (
    <figure className="chart"><Caption series={series} lang={lang} />
      <svg viewBox={`0 0 ${W2} ${H2}`} width="100%" role="img" aria-label={text}>
        <defs><clipPath id={clip}><rect x={0} y={0} width={xc + (full ? 2 : 0)} height={H2} /></clipPath></defs>
        <line x1={L} x2={R} y1={B} y2={B} className="cursor" opacity={0.35} />
        <g clipPath={`url(#${clip})`}><path d={`${line}V${B}H${x(0).toFixed(1)}Z`} className="area" /><path d={line} className="line" />{line2 && <path d={line2} className="sight" />}</g>
        {/* The second line's label on its own row, under the cursor's reading. */}
        {line2 && series.label2 && <text x={R} y={23 * k} className="chart-text strong" style={size} textAnchor="end">{`- - ${series.label2[lang]}`}</text>}
        {!full && !(gapFrom !== null && xc > x(lastI) + 0.5) && <line x1={xc} x2={xc} y1={T - 4} y2={B} className="cursor" />}   {/* No growth cursor over the gap (it crossed the top value's label) */}
        <text x={L} y={11 * k} className="chart-text accent" style={size}>{`${kmText(km[shownAt] ?? 0)}: ${fmt(here, series.unit, lang)}`}</text>
        {gapFrom !== null && xc > x(lastI) && (
          <g aria-hidden="true">
            <line x1={x(lastI)} x2={Math.min(xc, R)} y1={B} y2={B} stroke="#9aa3ad" strokeWidth={2 * k} strokeDasharray={`${2 * k} ${2 * k}`} />
          </g>
        )}
        <text x={W2 - 4} y={T + 3 * k} className="chart-text muted" style={size} textAnchor="end">{fmt(hi, series.unit, lang)}</text>
        <text x={W2 - 4} y={B} className="chart-text muted" style={size} textAnchor="end">{fmt(lo, series.unit, lang)}</text>
        <text x={L} y={H2 - 4} className="chart-text muted" style={size} textAnchor="start">{series.clock ? kmText(x0) : '0 km'}</text>
        <text x={R} y={H2 - 4} className="chart-text muted" style={size} textAnchor="end">{kmText(last)}</text>
        {series.clock && series.mark && (
          <g aria-hidden="true">
            <line x1={xAt(series.mark.x)} x2={xAt(series.mark.x)} y1={T - 2} y2={B} className="cursor" strokeDasharray="2 2" />
            <text x={xAt(series.mark.x)} y={H2 - 4} className="chart-text muted" style={size} textAnchor="middle">{kmText(series.mark.x)}</text>
          </g>
        )}
        {series.clock && full && have.length > 0 && (() => {
          const mi = v.findIndex((q) => q === Math.min(...have));
          const xm = x(mi), ym = y(v[mi] as number), xk = series.mark ? xAt(series.mark.x) : null, right = xk !== null && Math.abs(xk - xm) < 60 * k ? xm > xk : xm < (L + R) / 2;   // The label on the side away from the mark's dashed line
          return (<g><circle cx={xm} cy={ym} r={2.6} className="bar accent" /><text x={xm + (right ? 5 : -5)} y={ym + 4 * k} className="chart-text strong" style={size} textAnchor={right ? 'start' : 'end'}>{`${fmt(v[mi], series.unit, lang)} · ${kmText(km[mi])}`}</text></g>);
        })()}
      </svg>
      <table className="visually-hidden">
        <caption>{series.label[lang]}</caption>
        <thead><tr><th scope="col">km</th><th scope="col">{i18nText(lang, 'charts.height')}</th></tr></thead>
        <tbody>{series.x.map((q, i) => (i % 10 === 0 || i === n - 1 ? <tr key={String(q)}><th scope="row">{kmText(Number(q))}</th><td>{fmt(v[i], series.unit, lang)}</td></tr> : null))}</tbody>
      </table>
    </figure>
  );
}

/** Form 5: a share as 100 cells, the first value's cells in the accent (an isotype of one hundred). */
function Grid({ series, lang }: { series: Series; lang: Lang }) {
  const share = Math.round(Math.max(0, Math.min(100, Number(series.values[0] ?? 0))));
  const text = `${series.label[lang]}: ${share} ${i18nText(lang, 'charts.in100')}`;
  return (
    <figure className="chart"><Caption series={series} lang={lang} />
      <svg viewBox="0 0 110 110" width="40%" role="img" aria-label={text}>
        {Array.from({ length: 100 }, (_, i) => <rect key={i} x={1 + (i % 10) * 11} y={1 + Math.floor(i / 10) * 11} width={9} height={9} rx={1.5} className={i < share ? 'bar accent' : 'bar'} opacity={i < share ? 1 : 0.3} />)}
      </svg>
    </figure>
  );
}

/** A share of a whole as one 100 % bar (core/bar100.ts): close grays, the focus in the accent, the three largest named
 *  above as a staircase with thin leaders, the focus below. */
function Bar100({ series, lang, minFont = 9 }: { series: Series; lang: Lang; minFont?: number }) {
  const v = nums(series.values).map((x) => x ?? 0), names = series.x.map((x, i) => series.xl?.[lang]?.[i] ?? String(x));
  const pct = (x: number) => `${Math.round(x)}${i18nText(lang, 'charts.percentSign')}`;
  const L = bar100Layout(v, names, series.current, pct, minFont, 300, 3, series.note?.[lang] ?? '');
  const text = `${series.label[lang]}: ${names.map((n, i) => `${n} ${pct(v[i])}`).join(', ')}`;
  return (
    <figure className="chart"><Caption series={{ ...series, note: null }} lang={lang} />
      <svg viewBox={`0 0 ${L.W} ${L.H.toFixed(1)}`} width="100%" role="img" aria-label={text}>
        {L.segs.map((g) => <rect key={g.i} x={g.x} y={L.barY} width={Math.max(0, g.w - 0.6)} height={L.barH} className={g.accent ? 'bar accent' : 'bar'} opacity={g.accent ? 1 : g.tone} />)}
        {L.labels.map((l) => (
          <g key={`l${l.i}`}>
            <line x1={l.leaderX} x2={l.leaderX} y1={l.leaderY1} y2={l.leaderY2} className="cursor" style={{ strokeDasharray: 'none', strokeWidth: 0.6 }} />
            <text x={l.x} y={l.y} textAnchor={l.anchor} className={l.accent ? 'chart-text ui accent' : 'chart-text ui strong'} style={{ fontSize: minFont }}>{l.text}</text>
          </g>
        ))}
        {L.note.map((n) => <text key={n.y} x={0} y={n.y} className="chart-text ui muted" style={{ fontSize: minFont * 0.85 }}>{n.text}</text>)}
      </svg>
    </figure>
  );
}

/** Form 4: two series side by side per category (a place and its twin, two moments). */
function Grouped({ series, lang, focus, steps, minFont = 9 }: { series: Series; lang: Lang; focus: string | null; steps: ReturnType<typeof useSteps>; minFont?: number }) {
  const a = nums(series.values), b = nums(series.values2 ?? []), n = a.length;
  const max = Math.max(1e-9, ...a.map((x) => x ?? 0), ...b.map((x) => x ?? 0));
  // With printed values the rows are taller (a pair and its two labels never touch the next),
  // the year stands at the left as the row's label, the bars start after it, and a two-colour key names the series.
  // The label column measured from its text (core/grouped-layout.ts), none on a one-row chart whose range is in its title
  const G = groupedLayout(series, W, minFont);
  const vals = G.vals, fs = G.fs, k = G.k, size = vals && fs > 9 ? { fontSize: fs } : undefined;
  const rowH = G.rowH, top = G.top, left = G.left, bw = G.bw, rowLabels = series.rowLabels !== false;
  const dimA = series.uatFocus === 'b' ? 0.35 : 1, dimB = series.uatFocus === 'a' ? 0.35 : 1, textA = dimA < 1 ? 0.65 : 1, textB = dimB < 1 ? 0.65 : 1, grow = series.grow ?? 1, keyH = vals && series.keys && !series.directLabels ? 16 * k : 0, h = 6 + n * rowH + keyH;
  const text = `${series.label[lang]}: ${series.x.map((k, i) => `${k} ${fmt(a[i], series.unit, lang)} / ${fmt(b[i], series.unit, lang)}`).join(', ')}`;
  // Series a stays a FILLED green with its dark edge even when dimmed (only its fill fades); series b is light and HATCHED
  const hatchId = `hatch-b-${useId().replace(/[^\w-]/g, '')}`, hatch = !!series.colors?.hatch && !!series.colors?.b;
  const bStyle = series.colors?.b ? { fill: hatch ? `url(#${hatchId})` : series.colors.b, fillOpacity: 1, ...(series.colors.bStroke ? { stroke: series.colors.bStroke, strokeWidth: 1.3 } : {}) } : undefined;
  const aStyle = series.colors?.aStroke ? { stroke: series.colors.aStroke, strokeWidth: 1.3, strokeOpacity: 1 } : undefined;
  return (
    <figure className="chart"><Caption series={series} lang={lang} />
      <svg viewBox={`0 0 ${W} ${h}`} width="100%" role="img" aria-label={`${text}. ${KEYS[lang]}`} {...steps.keys}>
        {hatch && <defs><pattern id={hatchId} width={4} height={4} patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width={4} height={4} fill={series.colors!.b} /><line x1={0} y1={0} x2={0} y2={4} stroke={series.colors!.bStroke ?? '#478f36'} strokeWidth={1.6} /></pattern></defs>}
        {a.map((v, i) => (
          <g key={String(series.x[i])} transform={`translate(0 ${top + i * rowH})`} onMouseEnter={() => focusUnit(String(series.x[i]))} onMouseLeave={() => focusUnit(null)}>
            {vals ? (
              <>
                {rowLabels && <text x={2} y={14 * k} style={size} className={`chart-text ui ${focus === String(series.x[i]) || steps.at === i ? 'accent' : 'muted'}`}>{String(series.x[i])}</text>}
                <rect x={left} y={2} width={G.len(v)} height={9 * k} className="bar accent" rx="1" style={{ ...aStyle, fillOpacity: dimA }} />
                <rect x={left} y={14 * k} width={G.len(b[i])} height={9 * k} className="bar" rx="1" style={bStyle} opacity={dimB} />
                {series.showValues && grow >= 1 && <text x={left + G.len(v) + 4} y={10 * k} style={size} opacity={textA} className="chart-text ui">{series.directLabels && series.keys && i === 0 ? `${series.keys.a[lang]} ` : ''}{fmt(v === null ? v : Math.round(v), series.unit, lang)}</text>}
                {series.showValues && grow >= 1 && <text x={left + G.len(b[i]) + 4} y={22 * k} style={size} opacity={textB} className="chart-text ui muted">{series.directLabels && series.keys && i === 0 ? `${series.keys.b[lang]} ` : ''}{fmt(b[i] === null ? b[i] : Math.round(b[i] as number), series.unit, lang)}</text>}
              </>
            ) : (
              <>
                <rect x={4} y={1} width={Math.max(1, ((v ?? 0) / max) * bw)} height={6} className="bar accent" rx="1" />
                <rect x={4} y={8} width={Math.max(1, ((b[i] ?? 0) / max) * bw)} height={6} className="bar" rx="1" />
                <text x={bw + 10} y={11} className={focus === String(series.x[i]) || steps.at === i ? 'chart-text accent' : 'chart-text muted'}>{String(series.x[i])}</text>
              </>
            )}
          </g>
        ))}
        {vals && series.keys && !series.directLabels && (
          <g transform={`translate(${left} ${6 + n * rowH + 2})`}>
            <rect x={0} y={0} width={9 * k} height={9 * k} className="bar accent" rx="1" />
            <text x={14 * k} y={8 * k} style={size} className="chart-text ui">{series.keys.a[lang]}</text>
            <rect x={W / 2 - 10 * k} y={0} width={9 * k} height={9 * k} className="bar" rx="1" style={bStyle} />
            <text x={W / 2 + 4 * k} y={8 * k} style={size} className="chart-text ui muted">{series.keys.b[lang]}</text>
          </g>
        )}
      </svg>
      <span className="visually-hidden" aria-live="polite">{steps.at !== null ? `${series.x[steps.at]} ${fmt(a[steps.at], series.unit, lang)} / ${fmt(b[steps.at], series.unit, lang)}` : ''}</span>
      {series.label2 && <p className="mono small muted">{series.label2[lang]}</p>}
    </figure>
  );
}

/** Form 6: two points per row joined by a line (before / after, measured / modelled). */
function Dumbbell({ series, lang }: { series: Series; lang: Lang }) {
  if (series.axis) return <AxisDumbbell series={series} lang={lang} />;
  const a = nums(series.from ?? []), b = nums(series.values), n = b.length;
  const all = [...a, ...b].filter((x): x is number => x !== null), lo = Math.min(0, ...all), hi = Math.max(...all, 1e-9);
  // A permanent key on top, in the series' own ink (inline styles: they win over the classes, in the
  // app and in the clip's rasterised SVG), the `from` end hollow, the other filled, as the scene before it.
  const key = series.legend ? 14 : 0;
  // With a key, each end's value printed beside its dot, the larger to its right, the smaller to its left, as
  // the 9 / 7 scene prints its bars' values; the names moved right to make room.
  const vals = !!series.legend;
  const rowH = 14, h = 8 + key + n * rowH, bw = W - (vals ? 160 : 130), X = (v: number) => (vals ? 22 : 6) + ((v - lo) / (hi - lo)) * (vals ? bw - 16 : bw);
  const ink = series.ink;
  const hollow = ink ? { fill: 'none', stroke: ink, strokeWidth: 1.4 } : undefined, solid = ink ? { fill: ink, fillOpacity: 1 } : undefined;
  const text = `${series.label[lang]}${series.legend ? ` (${series.legend.from[lang]} / ${series.legend.to[lang]})` : ''}: ${series.x.map((k, i) => `${k} ${fmt(a[i], series.unit, lang)} / ${fmt(b[i], series.unit, lang)}`).join(', ')}`;
  return (
    <figure className="chart"><Caption series={series} lang={lang} />
      <svg viewBox={`0 0 ${W} ${h}`} width="100%" role="img" aria-label={text}>
        {series.legend && (
          <g transform="translate(0 4)" aria-hidden="true">
            <circle cx={9} cy={4} r={3} className="bar" style={hollow} /><text x={16} y={7} className="chart-text">{series.legend.from[lang]}</text>
            <text x={16 + series.legend.from[lang].length * 5.6 + 4} y={7} className="chart-text muted">/</text>
            <circle cx={16 + series.legend.from[lang].length * 5.6 + 18} cy={4} r={3} className="bar accent" style={solid} />
            <text x={16 + series.legend.from[lang].length * 5.6 + 25} y={7} className="chart-text">{series.legend.to[lang]}</text>
          </g>
        )}
        {b.map((v, i) => (v === null || a[i] === null || (series.rows !== undefined && i >= series.rows) ? null : (
          <g key={String(series.x[i])} transform={`translate(0 ${6 + key + i * rowH})`}>
            <line x1={X(a[i]!)} y1={4} x2={X(v)} y2={4} className="line" style={ink ? { stroke: ink, strokeOpacity: 0.5 } : undefined} />
            <circle cx={X(a[i]!)} cy={4} r={2.5} className="bar" style={hollow} /><circle cx={X(v)} cy={4} r={2.5} className="bar accent" style={solid} />
            {vals && (() => { const lo2 = Math.min(a[i]!, v), hi2 = Math.max(a[i]!, v); return (<>
              <text x={X(lo2) - 5} y={7} textAnchor="end" className="chart-text strong">{fmt(lo2, series.unit, lang)}</text>
              <text x={X(hi2) + 5} y={7} className="chart-text strong">{fmt(hi2, series.unit, lang)}</text>
            </>); })()}
            <text x={bw + (vals ? 30 : 12)} y={7} className="chart-text muted">{String(series.x[i])}</text>
          </g>
        )))}
      </svg>
    </figure>
  );
}

/** One comparison read off a shared axis: per row the `from` value (the study) a gray dot inside a light band of
 *  ±`band`, the `to` value (the model) a dot in its own colour; the values written only on the rows of `valuesOn`; the
 *  axis' ticks every `step` with their numbers. Text 10 units (>= 18 px on the kit's card). */
function AxisDumbbell({ series, lang }: { series: Series; lang: Lang }) {
  // A dot plot reads positions, so the axis is the data's own range (axis.min..max, ticks every step), the plot spans
  // the card's width beside the names' column, rows about twice the text's height, dots and the band large enough to
  // see; its own, wider view box (VW) so the text keeps >= 18 px on the kit's card.
  const VW = 420;
  const a = nums(series.from ?? []), b = nums(series.values), n = b.length, ax = series.axis!;
  const fs = 14.8, rowH = 21.5, top = 4, nameW = 132, plotL = nameW + 12, plotR = VW - 14, axisH = 23;
  const X = (v: number) => plotL + ((Math.max(ax.min, Math.min(ax.max, v)) - ax.min) / (ax.max - ax.min)) * (plotR - plotL);
  const extra = (i: number) => (series.valuesOn?.includes(String(series.x[i])) ? 15 : 0);
  const ys: number[] = []; { let y = top; for (let i = 0; i < n; i++) { ys.push(y); y += rowH + extra(i); } }
  const plotB = n ? ys[n - 1] + rowH + extra(n - 1) : top;
  const h = plotB + axisH;
  const c = series.endColors ?? { from: '#9aa3ad', to: '#ff4fd8' }, band = series.band ?? 0;
  const ticks: number[] = []; for (let v = ax.min; v <= ax.max + 1e-9; v += ax.step) ticks.push(v);
  const names = series.xl?.[lang] ?? series.x.map(String);
  const nm = series.endNames ?? { from: { en: 'study', ro: 'studiu' }, to: { en: 'model', ro: 'model' } };
  const text = `${series.label[lang]}: ${names.map((k, i) => `${k} ${nm.to[lang]} ${fmt(b[i], series.unit, lang)} / ${nm.from[lang]} ${fmt(a[i], series.unit, lang)}`).join(', ')}`;
  const ts = { fontSize: fs };
  return (
    <figure className="chart"><Caption series={series} lang={lang} />
      <svg viewBox={`0 0 ${VW} ${h}`} width="100%" role="img" aria-label={text}>
        {ticks.map((v) => <g key={v} aria-hidden="true">
          <line x1={X(v)} x2={X(v)} y1={top - 2} y2={plotB} stroke="currentColor" strokeOpacity={0.16} strokeWidth={0.8} />
          <text x={X(v)} y={plotB + 17} textAnchor="middle" className="chart-text muted" style={ts}>{fmt(v, null, lang)}</text>
        </g>)}
        {b.map((v, i) => (v === null || a[i] === null || (series.rows !== undefined && i >= series.rows) ? null : (
          <g key={String(series.x[i])} transform={`translate(0 ${ys[i]})`}>
            {series.bands?.[i] && <rect x={X(series.bands[i]![0])} y={rowH / 2 - 7} width={Math.max(4, X(series.bands[i]![1]) - X(series.bands[i]![0]))} height={14} rx={7} style={{ fill: c.band ?? c.to, fillOpacity: 0.3 }} />}
            {band > 0 && <rect x={X(a[i]! * (1 - band))} y={rowH / 2 - 7} width={X(a[i]! * (1 + band)) - X(a[i]! * (1 - band))} height={14} rx={7} style={{ fill: c.band ?? c.from, fillOpacity: 0.3 }} />}
            <circle cx={X(a[i]!)} cy={rowH / 2} r={5.5} style={{ fill: c.from }} />
            <circle cx={X(v)} cy={rowH / 2} r={5.5} style={{ fill: c.to }} />
            <text x={nameW} y={rowH / 2 + fs * 0.36} textAnchor="end" className="chart-text" style={ts}>{names[i]}</text>
            {series.valuesOn?.includes(String(series.x[i])) && <text x={(X(v) + X(a[i]!)) / 2} y={rowH + 12} textAnchor="middle" className="chart-text strong" style={{ fontSize: fs, fill: c.to }}>{`${nm.to[lang]} ${fmt(v, series.unit, lang)} · ${nm.from[lang]} ${fmt(a[i], series.unit, lang)}`}</text>}
          </g>
        )))}
      </svg>
    </figure>
  );
}

/** Each unit's cumulative value at `cursor` (a fractional index of x,
 *  between two epochs eased linearly; none: the last), the first ROWS ranked by it on one fixed scale (the largest
 *  final value), the `focus` unit always shown (after them when not among them) and drawn in the accent; the epoch
 *  named over the bars. Labels at `minFont` at least (the clip's 14 px at 1080p), so 9:16 reads it. */
export const RACE_ROWS = 6;
export function raceRows(series: Series, cursor?: number) {
  const units = series.units ?? [], n = series.x.length;
  const c = cursor === undefined ? n - 1 : Math.max(0, Math.min(n - 1, cursor)), i = Math.floor(c), f = c - i;
  const at = (v: (number | null)[]) => { const a = v[i] ?? 0, b = v[Math.min(n - 1, i + 1)] ?? a; return a + (b - a) * f; };
  const ranked = units.map((u) => ({ name: u.name, value: at(u.values), final: Math.max(...u.values.map((x) => x ?? 0)) })).sort((a, b) => b.value - a.value);
  const top = ranked.slice(0, RACE_ROWS), focus = series.focus ? ranked.findIndex((r) => r.name === series.focus) : -1;
  const rows = top.map((r, k) => ({ ...r, rank: k + 1, focus: r.name === series.focus }));
  if (focus >= RACE_ROWS) rows.push({ ...ranked[focus], rank: focus + 1, focus: true });
  const max = Math.max(1e-9, ...ranked.map((r) => r.final));
  return { rows, max, epoch: Math.min(n - 1, Math.round(c)) };
}
function Race({ series, lang, minFont = 9 }: { series: Series; lang: Lang; minFont?: number }) {
  const fs = Math.max(9, minFont), k = fs / 9, size = fs > 9 ? { fontSize: fs } : undefined;
  const { rows, max, epoch } = raceRows(series, series.morph ? undefined : series.cursor);
  const xs = series.x.map(Number);
  // With the map's groups, the label names the group the epoch falls in ("1975-2000"), as the
  // map's counter does, never a five-year epoch the map is not showing.
  const g = [...(series.groups ?? [])].sort((a, b) => a - b);
  const range = (i: number) => {
    if (i === 0) return `${i18nText(lang, 'charts.before')} ${xs[0]}`;
    if (!g.length) return `${xs[i - 1]}-${xs[i]}`;
    const hi = g.find((b) => b >= xs[i]) ?? xs[i], lo = [...g].reverse().find((b) => b < hi);
    return lo === undefined ? `${i18nText(lang, 'charts.before')} ${hi}` : `${lo}-${hi}`;
  };
  const mo = series.morph, e = mo ? mo.t * mo.t * (3 - 2 * mo.t) : 0, dots = mo ? Math.min(1, Math.max(0, (e - 0.55) / 0.45)) : 0;
  const W2 = 300, rowH = 15 * k, T = 18 * k, nameW = 92 * k, L = 4, R = W2 - 4, span = R - L - nameW - 34 * k;
  const n = Math.max(rows.length, mo ? mo.rows.length : 0), gapAt = mo ? Math.max(RACE_ROWS, mo.rows.length - 1) : RACE_ROWS;
  const H2 = T + n * rowH + (n > RACE_ROWS ? 4 * k : 0) + 4;
  const yAt = (q: number, last: number) => T + q * rowH + (q >= last ? 4 * k : 0);
  const X = (p: number) => L + nameW + (span * p) / 100;
  const pct = (v: number) => `${Math.round(v)}%`;
  type Row = { name: string; y: number; x0: number; x1: number; h: number; alpha: number; value: string; label: string; accent: boolean; lit: boolean; a?: number; b?: number };
  const out: Row[] = [];
  const target = mo ? new Map(mo.rows.map((r, q) => [r.name, { ...r, q }])) : new Map<string, never>();
  const raceIdx = new Map(rows.map((r, q) => [r.name, q]));
  const litOn = (nm: string) => !!mo?.lit?.includes(nm);
  rows.forEach((r, q) => {
    const yR = yAt(q, RACE_ROWS), w = Math.max(1, (span * r.value) / max), d = target.get(r.name);
    if (!d) { out.push({ name: r.name, y: yR, x0: L + nameW, x1: L + nameW + w, h: rowH * 0.62, alpha: Math.max(0, 1 - 2.5 * e), value: fmt(Math.round(r.value), null, lang), label: `${r.rank}. ${r.name}`, accent: r.focus, lit: false }); return; }
    const yD = yAt(d.q, gapAt), lo = Math.min(X(d.a), X(d.b)), hi = Math.max(X(d.a), X(d.b));
    out.push({ name: r.name, y: yR + (yD - yR) * e, x0: L + nameW + (lo - L - nameW) * e, x1: L + nameW + w + (hi - L - nameW - w) * e, h: rowH * 0.62 + (1.4 * k - rowH * 0.62) * e, alpha: 1, value: e < 0.5 ? fmt(Math.round(r.value), null, lang) : `${pct(d.a)} → ${pct(d.b)}`, label: e < 0.5 ? `${r.rank}. ${r.name}` : r.name, accent: r.focus || d.name === mo?.exception || litOn(r.name), lit: litOn(r.name), a: d.a, b: d.b });
  });
  for (const d of target.values()) {
    if (raceIdx.has(d.name)) continue;
    const lo = Math.min(X(d.a), X(d.b)), hi = Math.max(X(d.a), X(d.b));
    out.push({ name: d.name, y: yAt(d.q, gapAt), x0: lo, x1: hi, h: 1.4 * k, alpha: Math.max(0, 2.5 * e - 1.5), value: `${pct(d.a)} → ${pct(d.b)}`, label: d.name, accent: d.name === mo?.exception || litOn(d.name), lit: litOn(d.name), a: d.a, b: d.b });
  }
  const anyLit = !!mo?.lit?.length;
  const text = mo && e >= 0.5
    ? `${mo.label[lang]}: ${mo.rows.map((r) => `${r.name} ${pct(r.a)} / ${pct(r.b)}`).join(', ')}`
    : `${series.label[lang]}, ${range(epoch)}: ${rows.map((r) => `${r.rank}. ${r.name} ${fmt(Math.round(r.value), series.unit, lang)}`).join(', ')}`;
  return (
    <figure className="chart"><Caption series={series} lang={lang} />
      <svg viewBox={`0 0 ${W2} ${H2}`} width="100%" role="img" aria-label={text}>
        {e < 0.5 && <text x={L} y={11 * k} className="chart-text accent" style={size} opacity={1 - 2 * e}>{range(epoch)}</text>}
        {mo && e > 0.5 && <text x={L} y={11 * k} className="chart-text muted" style={size} opacity={2 * e - 1}>{`○ ${mo.legend[lang][0]}  ● ${mo.legend[lang][1]}${mo.sub ? `  · ${mo.sub[lang]}` : ''}`}</text>}
        {out.map((r) => {
          const fade = anyLit && !r.lit && !r.accent ? 0.45 : 1;
          return (
            <g key={r.name} opacity={r.alpha * fade}>
              <text x={L} y={r.y + rowH * 0.68} className={r.accent ? 'chart-text accent' : 'chart-text'} style={size}>{r.label}</text>
              <rect x={r.x0} y={r.y + rowH * 0.5 - r.h / 2} width={Math.max(1, r.x1 - r.x0)} height={r.h} className={r.accent ? 'bar accent' : 'bar'} />
              {r.a !== undefined && dots > 0 && <g opacity={dots}>
                <circle cx={X(r.a)} cy={r.y + rowH * 0.5} r={3 * k} className="dot-old" />
                <circle cx={X(r.b!)} cy={r.y + rowH * 0.5} r={3 * k} className={r.accent ? 'bar accent' : 'dot-new'} />
              </g>}
              <text x={Math.max(r.x1, r.a !== undefined && dots > 0 ? X(Math.max(r.a, r.b!)) + 3 * k : 0) + 3} y={r.y + rowH * 0.68} className={r.accent ? 'chart-text accent' : 'chart-text muted'} style={size}>{r.value}</text>
            </g>
          );
        })}
      </svg>
      <table className="visually-hidden">
        <caption>{series.label[lang]}</caption>
        <thead><tr><th scope="col">{i18nText(lang, 'charts.neighborhood')}</th>{series.x.map((_, i) => <th key={i} scope="col">{range(i)}</th>)}</tr></thead>
        <tbody>{(series.units ?? []).map((u) => <tr key={u.name}><th scope="row">{u.name}</th>{u.values.map((v, i) => <td key={i}>{fmt(v, series.unit, lang)}</td>)}</tr>)}</tbody>
      </table>
      {mo && <table className="visually-hidden">
        <caption>{mo.label[lang]}</caption>
        <thead><tr><th scope="col">{i18nText(lang, 'charts.neighborhood')}</th><th scope="col">{mo.legend[lang][0]}</th><th scope="col">{mo.legend[lang][1]}</th></tr></thead>
        <tbody>{mo.rows.map((r) => <tr key={r.name}><th scope="row">{r.name}</th><td>{pct(r.a)}</td><td>{pct(r.b)}</td></tr>)}</tbody>
      </table>}
    </figure>
  );
}


const DEGURBA: Record<'city' | 'town' | 'rural', Record<Lang, string>> = { city: { ro: 'oraș', en: 'city' }, town: { ro: 'oraș mic / suburbie', en: 'town / suburb' }, rural: { ro: 'rural', en: 'rural' } };
/** One card per neighbour, its small map (north up, its own scale) with the border it
 *  shares with the city in the accent, its residents in 2021, the change since 2011 with its two-point sparkline (one
 *  common scale of change for every card), its density and degree of urbanisation. */
function UnitCards({ series, lang }: { series: Series; lang: Lang }) {
  // Two columns of four, the card tall and narrow (the step's chartShare),
  // each cell its small map large on the left and its figures on the right, the sparkline long under them; the type at
  // least 16 / 14 / 12 px at 1080p once the card is drawn (11 / 10 / 9 units of a 300 wide drawing at ~1.8 px a unit).
  const units = series.units ?? [], cols = 2, cw = W / cols, ch = 103, h = Math.ceil(units.length / cols) * ch;
  const nf = { format: (v: number) => fmtNum(v, lang) };
  const maxUp = Math.max(1, ...units.map((u) => Math.abs(u.facts?.change ?? 0)));
  const text = `${series.label[lang]}: ${units.map((u) => `${u.name} ${u.facts ? `${nf.format(u.facts.pop)}, ${u.facts.change > 0 ? '+' : ''}${nf.format(u.facts.change)} %, ${nf.format(u.facts.density)} / km²${u.facts.degurba ? `, ${DEGURBA[u.facts.degurba][lang]}` : ''}` : ''}`).join('; ')}`;
  const name = { fontSize: 11 }, big = { fontSize: 10 }, small = { fontSize: 9 };
  return (
    <figure className="chart"><Caption series={series} lang={lang} />
      <svg viewBox={`0 0 ${W} ${h}`} width="100%" role="img" aria-label={text}>
        {units.map((u, k) => {
          const x0 = (k % cols) * cw + 2, y0 = Math.floor(k / cols) * ch + 2, s = 0.66, f = u.facts, tx = x0 + 72;
          const up = f ? f.change / maxUp : 0, sx = tx, sy = y0 + 84, sw = cw - 80;
          return (
            <g key={u.id ?? k}>
              {series.current === k && <rect x={x0 - 1.5} y={y0 - 1} width={cw - 2} height={ch - 4} rx={3} className="cursor" style={{ strokeDasharray: 'none', strokeWidth: 1.5, fill: 'none' }} />}
              <text x={x0} y={y0 + 10} className={series.current === k ? 'chart-text accent' : 'chart-text strong'} style={name}>{u.name}</text>
              <g transform={`translate(${x0} ${y0 + 16}) scale(${s})`}>
                <path d={u.shape} className="area" style={{ fillOpacity: 0.25 }} />
                <path d={u.shape} className="dot-old" style={{ strokeWidth: 1.5 / s }} />
                {u.border && <path d={u.border} className="line accent" style={{ strokeWidth: 6 / s, strokeLinecap: 'round' }} />}
              </g>
              {f && <>
                <text x={tx} y={y0 + 26} className="chart-text strong" style={big}>{nf.format(f.pop)}</text>
                <text x={tx} y={y0 + 40} className="chart-text accent" style={big}>{f.change > 0 ? '+' : ''}{nf.format(Math.round(f.change))} %</text>
                <text x={tx} y={y0 + 54} className="chart-text" style={small}>{nf.format(f.density)}/km²</text>
                {f.degurba && <text x={tx} y={y0 + 67} className="chart-text muted" style={small}>{DEGURBA[f.degurba][lang]}</text>}
                <line x1={sx} y1={sy} x2={sx + sw} y2={sy - up * 12} className="line accent" />
                <circle cx={sx} cy={sy} r={1.6} className="bar" /><circle cx={sx + sw} cy={sy - up * 12} r={2} className="bar accent" />
                <text x={sx} y={sy + 10} className="chart-text muted" style={small}>2011</text>
                <text x={sx + sw} y={sy + 10} className="chart-text muted" style={small} textAnchor="end">2021</text>
              </>}
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
