// The four hazard chart forms: a magnitude dot plot ('dots'), the P and S travel-time curves
// ('traveltime'), a circle of time with one dot per event ('radialTime') and a record section of real seismograms ('traces'). Own SVG with the chart classes of
// index.css (the clip rasterises the same markup, ui/chart-image.ts), every value also in a visually hidden table
// (the alternative to the drawing). Marks: text and marks against #040e14 (the theme's chart ground) are at least
// 6.2:1 (neutral dots), 6.6:1 (muted text), 6.8:1 (S), 7.7:1 (P), 11.2:1 (accent); nothing here is colored by anything
// but its data.
import { useEffect, useState, type ReactNode } from 'react';
import { fmtNum, type Series } from '@orizont3d/data/manifest';
import type { Lang } from '../core/types';
import { noteText } from '../core/species-names';
import { prefersReducedMotion } from '../core/motion';
import { todayLabel } from '../core/quake-pulses';
import {
  DEPTH_RANGE, DOT_BANDS, PULSE_PERIOD_MS, PULSE_STOP_MS, bandOf, decades, depthRadius, distanceAt, magAxis, magRadius, pulseRing,
  sMinusP, spanAngle, yearFraction, type DotKind, type QuakeDot,
} from '../core/hazard-charts';

import { text as i18nText } from '../i18n';
const W = 300;
// Mono text at 9 px is about 0.6 em wide per character.
const tw = (s: string, fs: number) => s.length * fs * 0.6;
const mag = (v: number, lang: Lang) => fmtNum(v, lang, { minimumFractionDigits: 1, maximumFractionDigits: 2 });
/** The drawing's labels show a magnitude to one decimal (5.2); the accessible table and the summary keep the exact value (5.23). */
const mag1 = (v: number, lang: Lang) => fmtNum(v, lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** A tall chart in a clip card tightens its row spacing (never its text) to fit the card's room (ui/tall-chart.ts); 1 = the app's. */
const rowKOf = (series: Series) => Math.min(1, Math.max(series.form === 'dots' ? 0.85 : 0.6, (series as { rowK?: number }).rowK ?? 1));

const Caption = ({ series, lang }: { series: Series; lang: Lang }) => (
  <figcaption><span className="eyebrow">{series.label?.[lang] ?? ''}</span>{series.note && <small className="mono muted"> · {noteText(series.note[lang], lang)}</small>}</figcaption>
);
const Table = ({ caption, head, rows }: { caption: string; head: string[]; rows: ReactNode[][] }) => (
  <table className="visually-hidden">
    <caption>{caption}</caption>
    <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, k) => (k === 0 ? <th key={k} scope="row">{c}</th> : <td key={k}>{c}</td>))}</tr>)}</tbody>
  </table>
);

const BAND: Record<DotKind, Record<Lang, string>> = {
  final: { ro: 'Valori finale', en: 'Final values' },
  initial: { ro: 'Estimări inițiale', en: 'Initial estimates' },
  alert: { ro: 'Alerte automate pe telefon', en: 'Automatic phone alerts' },
};
const T = {
  axis: { ro: 'Magnitudine (axa nu pornește de la zero)', en: 'Magnitude (the axis does not start at zero)' },
  reported: { ro: 'din presă', en: 'reported' },
  agency: { ro: 'Sursă', en: 'Source' }, type: { ro: 'Tip', en: 'Type' }, value: { ro: 'Valoare', en: 'Value' }, band: { ro: 'Grup', en: 'Group' },
  status: { ro: 'Stare', en: 'Status' }, range: { ro: 'Interval', en: 'Range' },
  verified: { ro: 'verificat la sursă', en: 'verified at the source' }, press: { ro: 'raportat în presă', en: 'reported in the press' },
  city: { ro: 'Localitate', en: 'City' }, km: { ro: 'Distanță (km)', en: 'Distance (km)' }, p: { ro: 'P (s)', en: 'P (s)' }, s: { ro: 'S (s)', en: 'S (s)' }, sp: { ro: 'S minus P (s)', en: 'S minus P (s)' },
  date: { ro: 'Dată', en: 'Date' }, depth: { ro: 'Adâncime (km)', en: 'Depth (km)' }, magn: { ro: 'Magnitudine', en: 'Magnitude' },
  time: { ro: 'timp (s)', en: 'time (s)' }, dist: { ro: 'distanță (km)', en: 'distance (km)' },
  areaKey: { ro: 'Suprafața = magnitudinea', en: 'Area = magnitude' },
  // two short lines, so neither is cut in the card
  glowKey: { ro: 'mai luminos = mai puternic', en: 'brighter = stronger' },
  angleKey: { ro: 'Unghiul = data (în sensul acelor de ceas)', en: 'Angle = date (clockwise)' },
  depthKey: { ro: 'Raza = adâncimea', en: 'Radius = depth' },
  depthKey2: { ro: 'spre centru = mai puțin adânc', en: 'toward the center = shallower' },
  plusToday: { ro: '+1 azi-noapte', en: '+1 last night' },
  events: { ro: 'evenimente', en: 'events' },
};

/** Frame 5: why the numbers differ. One row per estimate on a magnitude axis, grouped in the bands, each dot labeled
 *  with its source, type and value; a range as a whisker; a press-only value hollow and marked. Never averaged. */
export function QuakeDots({ series, lang, minFont = 9 }: { series: Series; lang: Lang; minFont?: number }) {
  const dots = (series.dots ?? []) as QuakeDot[];
  // Never below 10 units (the card is drawn at 300 units wide), and never below the clip's own minimum.
  const fs = Math.max(10, minFont), k = fs / 9, size = { fontSize: fs };
  const { lo, hi, ticks } = magAxis(dots);
  const PAD = 8, GAP = 8 * k;
  const bands = DOT_BANDS.map((b) => ({ b, rows: bandOf(dots, b) })).filter((x) => x.rows.length);
  // The value is a short text after the mark; "reported" is a tag UNDER it (same size, muted), so it never eats plot width.
  const valText = (d: QuakeDot) => mag1(d.value, lang);
  const tagW = (d: QuakeDot) => Math.max(tw(valText(d), fs), d.status === 'P' ? tw(T.reported[lang], fs) : 0);
  const valRoom = Math.max(...dots.map(tagW), 0) + 7 * k + 9;
  // One left column for the labels, its width from the longest label; if the plot would take under 30 % of the width (45 % wrapped labels that had room), the labels wrap onto two lines (at the space nearest their middle).
  const split = (t: string): string[] => { const sp = [...t].map((c, i) => (c === ' ' ? i : -1)).filter((i) => i > 0); if (!sp.length) return [t]; const m = sp.reduce((a, b) => (Math.abs(b - t.length / 2) < Math.abs(a - t.length / 2) ? b : a)); return [t.slice(0, m), t.slice(m + 1)]; };
  // only the labels too wide for a plot of 30 % are wrapped (a card genuinely too narrow)
  const maxLabel = W - PAD - valRoom - GAP - PAD - 0.3 * W;
  const linesOf = (d: QuakeDot) => (tw(d.label[lang], fs) > maxLabel ? split(d.label[lang]) : [d.label[lang]]);
  const labelW = Math.max(0, ...dots.flatMap((d) => linesOf(d).map((t) => tw(t, fs))));
  const L = PAD + labelW + GAP;
  const R = W - 4 - valRoom + 7 * k;
  const X = (m: number) => L + ((m - lo) / (hi - lo)) * (R - L);
  const rowK = rowKOf(series), rowH = 2.4 * fs * rowK, head = 2 * fs, bandGap = 1.2 * fs * rowK;
  let y = 4 * k;
  const marks: ReactNode[] = [];
  const gridTop = y;
  for (const { b, rows } of bands) {
    marks.push(<text key={`h${b}`} x={PAD} y={y + head * 0.7} className="chart-text strong" style={size}>{BAND[b][lang]}</text>);
    y += head;
    rows.forEach((d, i) => {
      const cy = y + rowH / 2, x = X(d.value), press = d.status === 'P';
      const x0 = d.range ? X(d.range[0]) : x, x1 = d.range ? X(d.range[1]) : x;
      const cls = b === 'final' ? 'bar accent' : 'dot-sec', ring = b === 'final' ? 'ring' : 'ring2';
      marks.push(
        <g key={`${b}${i}`}>
          {linesOf(d).length > 1
            ? linesOf(d).map((t, n) => <text key={n} x={PAD} y={cy + (n ? 1 : 0) * fs - 0.15 * fs} className="chart-text" style={size}>{t}</text>)
            : <text x={PAD} y={cy + 0.35 * fs} className="chart-text" style={size}>{d.label[lang]}</text>}
          {d.range && <g><line x1={x0} x2={x1} y1={cy} y2={cy} className="whisker" /><line x1={x0} x2={x0} y1={cy - 3 * k} y2={cy + 3 * k} className="whisker" /><line x1={x1} x2={x1} y1={cy - 3 * k} y2={cy + 3 * k} className="whisker" /></g>}
          {press ? <circle cx={x} cy={cy} r={3.6 * k} className={ring} /> : <circle cx={x} cy={cy} r={3.6 * k} className={cls} />}
          <text x={Math.max(x, x1) + 7 * k} y={cy + (press ? -0.15 : 0.35) * fs} className="chart-text strong" style={size}>{valText(d)}</text>
          {press && <text x={Math.max(x, x1) + 7 * k} y={cy + 1 * fs} className="chart-text muted" style={size}>{T.reported[lang]}</text>}
        </g>,
      );
      y += rowH;
    });
    y += bandGap;
  }
  // tick labels never overlap: every half magnitude if each box (its measured width and a gap) fits, else whole magnitudes
  const gapT = tw('5.0', fs) + 0.6 * fs, shown = ticks.length > 1 && (R - L) / (ticks.length - 1) >= gapT ? ticks : ticks.filter((m) => Math.abs(m - Math.round(m)) < 1e-9);
  const tickText = (m: number) => (shown === ticks ? mag1(m, lang) : fmtNum(m, lang, { maximumFractionDigits: 0 }));
  // the axis note wraps within the card (two lines if needed)
  const noteLines: string[] = [];
  for (const word of T.axis[lang].split(' ')) { const last = noteLines.length - 1; if (last >= 0 && tw(`${noteLines[last]} ${word}`, fs) <= W - 2 * PAD) noteLines[last] += ` ${word}`; else noteLines.push(word); }
  const axisY = y, tickY = axisY + 1.3 * fs, noteY = tickY + 1.9 * fs, H = noteY + (noteLines.length - 1) * 1.25 * fs + 0.6 * fs;
  const summary = `${series.label?.[lang] ?? ''}: ${dots.map((d) => `${d.label[lang]} ${mag(d.value, lang)}${d.range ? ` (${mag(d.range[0], lang)}-${mag(d.range[1], lang)})` : ''}${d.status === 'P' ? `, ${T.reported[lang]}` : ''}`).join('; ')}`;
  return (
    <figure className="chart"><Caption series={series} lang={lang} />
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={summary}>
        {ticks.map((m) => <line key={`g${m}`} x1={X(m)} x2={X(m)} y1={gridTop} y2={axisY} className="grid" />)}
        <line x1={L} x2={R} y1={axisY} y2={axisY} className="cursor" opacity={0.35} />
        {shown.map((m) => <text key={`t${m}`} x={X(m)} y={tickY} textAnchor="middle" className="chart-text muted" style={size}>{tickText(m)}</text>)}
        {marks}
        {noteLines.map((t, n) => <text key={`n${n}`} x={PAD} y={noteY + n * 1.25 * fs} className="chart-text muted" style={size}>{t}</text>)}
      </svg>
      <Table
        caption={series.label?.[lang] ?? ''}
        head={[T.agency[lang], T.type[lang], T.value[lang], T.band[lang], T.status[lang], T.range[lang]]}
        rows={dots.map((d) => [d.agency, d.type, mag(d.value, lang), BAND[d.kind][lang], d.status === 'P' ? T.press[lang] : T.verified[lang], d.range ? `${mag(d.range[0], lang)}-${mag(d.range[1], lang)}` : '-'])}
      />
    </figure>
  );
}


/** Frame 7: the P and S curves, distance on x and time on y, each city a pair of marks joined by the S minus P gap in
 *  seconds. The curves are labeled directly. `cursor` (seconds) draws a time line and where each front is on it. */
export function TravelTime({ series, lang, minFont = 9 }: { series: Series; lang: Lang; minFont?: number }) {
  const km = series.x.map(Number), p = series.values.map((v) => v ?? 0), s = (series.values2 ?? []).map((v) => v ?? 0);
  const pts = [...(series.points ?? [])].sort((a, b) => a.km - b.km);
  const fs = Math.max(9, minFont), k = fs / 9, size = fs > 9 ? { fontSize: fs } : undefined;
  const maxKm = Math.max(1, ...km), maxT = Math.max(20, Math.ceil(Math.max(1, ...s, ...p) / 20) * 20);
  const L = 30 * k, R = W - 8, T0 = 8 * k, plotH = 120 * k, B = T0 + plotH;
  const X = (d: number) => L + (d / maxKm) * (R - L), Y = (t: number) => B - (t / maxT) * plotH;
  const path = (v: number[]) => km.map((d, i) => `${i ? 'L' : 'M'}${X(d).toFixed(1)} ${Y(v[i]).toFixed(1)}`).join('');
  // City names under the axis, on the first row where they do not overlap the previous name.
  const ends: number[] = [];
  const rows = pts.map((c) => {
    const w = tw(c.name[lang], fs), x0 = X(c.km) - w / 2;
    let r = ends.findIndex((e) => e <= x0 - 3);
    if (r < 0) r = ends.length;
    ends[r] = X(c.km) + w / 2;
    return r;
  });
  const H = B + 22 * k + Math.max(0, ends.length - 1) * (fs + 2);
  const xt = [0, 100, 200, 300, 400].filter((d) => d <= maxKm), yt = Array.from({ length: Math.floor(maxT / 20) + 1 }, (_, i) => i * 20);
  const cur = series.cursor;
  const fp = cur === undefined ? null : distanceAt(km, p, cur), fsw = cur === undefined ? null : distanceAt(km, s, cur);
  const unit = series.unit ?? 's';
  const text = `${series.label?.[lang] ?? ''}: ${pts.map((c) => `${c.name[lang]} ${fmtNum(c.km, lang)} km, P ${fmtNum(c.p, lang, { maximumFractionDigits: 1 })} s, S ${fmtNum(c.s, lang, { maximumFractionDigits: 1 })} s, S minus P ${sMinusP(c.p, c.s)} s`).join('; ')}`;
  return (
    <figure className="chart"><Caption series={series} lang={lang} />
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={text}>
        {yt.map((t) => <g key={`y${t}`}><line x1={L} x2={R} y1={Y(t)} y2={Y(t)} className="grid" /><text x={L - 4} y={Y(t) + 3} textAnchor="end" className="chart-text muted" style={size}>{t}</text></g>)}
        {xt.map((d) => <text key={`x${d}`} x={X(d)} y={B + 10 * k} textAnchor="middle" className="chart-text muted" style={size}>{d}</text>)}
        <text x={L - 4} y={T0 - 1} textAnchor="end" className="chart-text muted" style={size}>{unit}</text>
        <path d={path(p)} className="wave-p" /><path d={path(s)} className="wave-s" />
        <text x={X(maxKm)} y={Y(p[p.length - 1] ?? 0) + 11 * k} textAnchor="end" className="chart-text p strong" style={size}>{series.label?.[lang] ?? 'P'}</text>
        <text x={X(maxKm)} y={Y(s[s.length - 1] ?? 0) - 5 * k} textAnchor="end" className="chart-text s strong" style={size}>{series.label2?.[lang] ?? 'S'}</text>
        {pts.map((c, i) => {
          const x = X(c.km), gap = `${fmtNum(sMinusP(c.p, c.s), lang)} ${unit}`, mid = (Y(c.p) + Y(c.s)) / 2;
          return (
            <g key={c.id}>
              <line x1={x} x2={x} y1={B} y2={Y(c.p)} className="cursor" opacity={0.3} />
              <line x1={x} x2={x} y1={Y(c.p)} y2={Y(c.s)} className="gap" />
              <circle cx={x} cy={Y(c.p)} r={2.8 * k} className="dot-p" /><circle cx={x} cy={Y(c.s)} r={2.8 * k} className="dot-s" />
              <text x={x + 5 * k} y={mid + 3 * k} className="chart-text strong" style={size}>{gap}</text>
              <text x={x} y={B + 21 * k + rows[i] * (fs + 2)} textAnchor="middle" className="chart-text" style={size}>{c.name[lang]}</text>
            </g>
          );
        })}
        {cur !== undefined && cur >= 0 && cur <= maxT && (
          <g>
            <line x1={L} x2={R} y1={Y(cur)} y2={Y(cur)} className="cursor" />
            {fp !== null && <circle cx={X(fp)} cy={Y(cur)} r={3.4 * k} className="ring-p" />}
            {fsw !== null && <circle cx={X(fsw)} cy={Y(cur)} r={3.4 * k} className="ring-s" />}
            <text x={L + 3} y={Y(cur) - 3} className="chart-text strong" style={size}>{`${fmtNum(Math.round(cur), lang)} ${unit}`}</text>
          </g>
        )}
        <text x={R} y={H - 1} textAnchor="end" className="chart-text muted" style={size}>{T.dist[lang]}</text>
      </svg>
      <Table
        caption={`${series.label?.[lang] ?? ''}${series.note ? `. ${noteText(series.note[lang], lang)}` : ''}`}
        head={[T.city[lang], T.km[lang], T.p[lang], T.s[lang], T.sp[lang]]}
        rows={pts.map((c) => [c.name[lang], fmtNum(c.km, lang), fmtNum(c.p, lang, { maximumFractionDigits: 1 }), fmtNum(c.s, lang, { maximumFractionDigits: 1 }), String(sMinusP(c.p, c.s))])}
      />
    </figure>
  );
}

/** The latest event's ring. `phase` from the clip (deterministic); else the app's clock, stopped after 5 s (WCAG
 *  2.2.2) and, under reduced motion, never started: a still ring. */
function Pulse({ cx, cy, r, phase, cls = 'pulse' }: { cx: number; cy: number; r: number; phase?: number; cls?: string }) {
  const [t, setT] = useState(0);
  const still = phase === undefined && prefersReducedMotion();
  useEffect(() => {
    if (phase !== undefined || still || typeof requestAnimationFrame === 'undefined') return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const e = now - t0;
      if (e >= PULSE_STOP_MS) { setT(0); return; }
      setT((e % PULSE_PERIOD_MS) / PULSE_PERIOD_MS);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase, still]);
  if (still) return <circle cx={cx} cy={cy} r={r + 4} className={cls} data-still="true" />;
  const ring = pulseRing(phase ?? t, r);
  return <circle cx={cx} cy={cy} r={ring.r} className={cls} opacity={ring.opacity} />;
}

/** Frame 4: fifty years on a circle. Angle = date (clockwise from the top), radius = depth, area = magnitude. */
export function RadialTime({ series, lang, minFont = 9 }: { series: Series; lang: Lang; minFont?: number }) {
  const fs = Math.max(9, minFont), k = fs / 9, size = fs > 9 ? { fontSize: fs } : undefined;
  // the span reaches the latest event's own day: a span rounded just under it left last night's event out of the
  // chart altogether ("I cannot find the 2026 earthquake")
  const span0 = series.span ?? [1976, 2027], latestAt = series.latest ? yearFraction(series.latest) : NaN;
  const span: [number, number] = [span0[0], Number.isFinite(latestAt) && latestAt > span0[1] && latestAt - span0[1] < 0.01 ? latestAt : span0[1]], threshold = series.threshold ?? 5.3;
  const evs = (series.events ?? []).filter((e) => spanAngle(yearFraction(e[4]), span) !== null);
  const c = 112, R = 76, rIn = 30, rOut = 70, r4 = 1.4;
  const at = (a: number, r: number): [number, number] => [c + r * Math.sin(a), c - r * Math.cos(a)];
  const latest = [...evs].filter((e) => e[4] === series.latest).sort((a, b) => b[3] - a[3])[0];
  // In a clip the chart draws in step with the map (`cursor`: the year the map's sweep stands at): the events
  // up to that year, the place's own event ("today") only in the whole chart, and a hand at the year
  const cut = typeof series.cursor === 'number' ? series.cursor : null;
  const seen = (e: (typeof evs)[number]) => cut === null || (e !== latest && Number(e[4].slice(0, 4)) <= cut);
  // the colors of the map: the earlier earthquakes in the magnitude red, last night's alone in the "today" color
  const big = evs.filter((e) => e[3] >= threshold), small = evs.filter((e) => e[3] < threshold && e !== latest && seen(e));
  const bigDrawn = big.filter((e) => e !== latest && seen(e));
  const hand = cut !== null ? spanAngle(Math.min(span[1], Math.max(span[0], cut + 0.5)), span) : null;
  const dot = (e: (typeof evs)[number], cls: string) => {
    const [x, y] = at(spanAngle(yearFraction(e[4]), span)!, depthRadius(e[2], rIn, rOut));
    // last night's dot a little larger than its law's (it is the one the sweep stops at); the legend's circles are the law
    const r = magRadius(e[3], r4) * (cls === 'dot-today' ? 1.5 : 1), key = `${e[4]}${e[0]}${e[1]}${e[3]}`;
    // As the quakes on the map: the core at the area law's radius (the legend's), with a soft halo round it
    // (two faint discs, so the app's SVG and the clip's raster draw the same); the events under the threshold plain
    if (cls === 'dot-sec dim') return <circle key={key} cx={x} cy={y} r={r} className={cls} />;
    return <g key={key}><circle cx={x} cy={y} r={r * 2.3} className={`halo ${cls}`} /><circle cx={x} cy={y} r={r * 1.55} className={`halo ${cls}`} /><circle cx={x} cy={y} r={r} className={cls} /></g>;
  };
  const keyY = 2 * c + 8;
  const keyMags = [4, 5, 6, 7];
  const kx0 = 10;
  let kx = kx0 + tw(T.areaKey[lang], fs) + 8;
  // the legend's two sentences, wrapped to the drawing's width (a line was cut at the card's edge)
  // `wide` sets the legend BESIDE the circle, so the
  // drawing is a landscape and its text stays large in a band
  // `flat` (the low band of 4:5 and 9:16): the legend as wide as its longest sentence, so no line of it wraps and the drawing is low
  const flat = !!(series as { flat?: boolean }).flat;
  // `stackW` (5 and 9:16 note: the legend back UNDER the circle, the card narrower): the drawing wider than
  // the circle in its own units, the circle centered, the legend under it across the whole width (so its lines stay whole)
  const stackW = Math.max(2 * c, (series as { stackW?: number }).stackW ?? 2 * c);
  const legendRaw = [...((series as { glow?: boolean }).glow ? [T.glowKey[lang]] : []), T.angleKey[lang], `${T.depthKey[lang]} (${DEPTH_RANGE[0]}-${DEPTH_RANGE[1]} km)`, T.depthKey2[lang], T.areaKey[lang]];
  const wide = !!(series as { wide?: boolean }).wide, legendW = wide ? (flat ? Math.max(150 * k, ...legendRaw.map((t) => tw(t, fs))) : 150 * k) : stackW - kx0 - 6;
  // ("(în sensul / acelor de ceas)", "(60-200 / km)") a line never breaks inside a phrase in
  // brackets: the phrase is one piece where it fits the width on its own
  const pieces = (t: string): string[] => (t.match(/\([^)]*\)|\S+/g) ?? []).flatMap((p) => (p.includes(' ') && tw(p, fs) > legendW ? p.split(' ') : [p]));
  const wrap = (t: string): string[] => { const out: string[] = []; let line = ''; for (const word of pieces(t)) { const next = line ? `${line} ${word}` : word; if (line && tw(next, fs) > legendW) { out.push(line); line = word; } else line = next; } if (line) out.push(line); return out; };
  const glow = (series as { glow?: boolean }).glow ? wrap(T.glowKey[lang]) : [];
  const keyLines = [...glow, ...wrap(T.angleKey[lang]), ...wrap(`${T.depthKey[lang]} (${DEPTH_RANGE[0]}-${DEPTH_RANGE[1]} km)`), ...wrap(T.depthKey2[lang])];
  // the size key's circles on the row of its words where they fit the drawing, else on their own row under them (the
  // Romanian words are longer: the 5, 6 and 7 were cut at the card's edge)
  const keyRowW = keyMags.reduce((x, m) => x + 2 * magRadius(m, r4) + 3 + tw(String(m), fs) + 6, 0);
  const under = wide || kx + keyRowW > stackW - 4;
  const keyH = (18 + 12 * keyLines.length) * k + (under ? 16 * k : 0);
  const H = wide ? Math.max(2 * c + 8, keyH + 16) : keyY + keyH, VW = wide ? 2 * c + legendW + 22 : stackW;
  // in the wide form the size key's circles stand on their own row under its words
  if (under) kx = kx0;
  const label = series.label?.[lang] ?? '';
  const total = evs.length;
  // Once it is in the chart it is the one
  // that stands out: larger, the others dimmed, a leader to its date and magnitude outside the circle, and counted on
  // its own line under the count of the others ("28" and "+1 last night")
  const lit = !!latest && cut === null, others = big.filter((e) => e !== latest).length;
  const shownCount = fmtNum(latest ? others : big.length, lang);
  const todayText = latest ? `${todayLabel(`${latest[4].slice(0, 10)}T12:00:00Z`, lang)}, M${mag1(latest[3], lang)}` : '';
  const summary = `${label}: ${big.length} ${T.events[lang]} M ≥ ${mag(threshold, lang)}, ${total} ${T.events[lang]} in total, ${fmtNum(Math.floor(span[0]), lang, { useGrouping: false })}-${fmtNum(Math.floor(span[1]), lang, { useGrouping: false })}`;
  const [ax, ay] = latest ? at(spanAngle(yearFraction(latest[4]), span)!, depthRadius(latest[2], rIn, rOut)) : [0, 0];
  return (
    <figure className="chart"><Caption series={series} lang={lang} />
      <svg viewBox={`0 0 ${VW} ${H}`} width="100%" role="img" aria-label={summary}>
        <g transform={!wide && stackW > 2 * c ? `translate(${(stackW - 2 * c) / 2}, 0)` : undefined}>
        <circle cx={c} cy={c} r={R} fill="none" className="grid" />
        {[100, 150].map((d) => <circle key={d} cx={c} cy={c} r={depthRadius(d, rIn, rOut)} fill="none" className="grid" />)}
        {decades(span).map((y) => {
          const a = spanAngle(y, span)!, [x1, y1] = at(a, R), [x2, y2] = at(a, R + 4), [tx, ty] = at(a, R + 7), right = Math.sin(a) > 0.2, left = Math.sin(a) < -0.2;
          return (
            <g key={y}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} className="cursor" opacity={0.6} />
              <text x={tx} y={ty + 3} textAnchor={right ? 'start' : left ? 'end' : 'middle'} className="chart-text muted" style={size}>{y}</text>
            </g>
          );
        })}
        <g opacity={lit ? 0.6 : 1}>
          {[...small].sort((a, b) => b[3] - a[3]).map((e) => dot(e, 'dot-sec dim'))}
          {[...bigDrawn].sort((a, b) => b[3] - a[3]).map((e) => dot(e, 'dot-mag'))}
        </g>
        {hand !== null && <line x1={at(hand, rIn - 6)[0]} y1={at(hand, rIn - 6)[1]} x2={at(hand, R)[0]} y2={at(hand, R)[1]} className="cursor" />}
        {lit && (() => {
          // the leader from the dot straight out of the circle, the label over its end, kept inside the drawing
          const a = spanAngle(yearFraction(latest![4]), span)!, [lx, ly] = at(a, R + 12 * k), half = tw(todayText, fs) / 2 + 2;
          const tx = Math.min(2 * c - half, Math.max(half, lx)), up = Math.cos(a) >= 0;
          return (<g><line x1={ax} y1={ay} x2={lx} y2={ly} className="leader-today" /><text x={tx} y={up ? ly - 3 * k : ly + 9 * k} textAnchor="middle" className="chart-text today" style={size}>{todayText}</text></g>);
        })()}
        {lit && dot(latest!, 'dot-today')}
        {/* the highlight's border: a thin neutral ring with the red glow, a little larger than the dot; the same ring stands round the flame on the map */}
        {lit && <circle cx={ax} cy={ay} r={magRadius(latest![3], r4) * 1.5 + 3.5} className="ring-today" />}
        {latest && cut === null && <Pulse cx={ax} cy={ay} r={magRadius(latest[3], r4)} phase={series.pulse} cls="pulse today" />}
        <text x={c} y={c + 2} textAnchor="middle" className="chart-text strong" style={{ fontSize: 16 * k, fontWeight: 700 }}>{shownCount}</text>
        <text x={c} y={c + 3 + 10 * k} textAnchor="middle" className="chart-text" style={size}>{`M ≥ ${mag(threshold, lang)}`}</text>
        {/* smaller, muted, clear of the dots: in the free center where it fits under "M ≥", else under the circle */}
        {lit && latest![3] >= threshold && <text x={c} y={3 + 19 * k + 0.4 * fs <= rIn - 4 ? c + 3 + 19 * k : c + R + 13 * k + 8} textAnchor="middle" className="chart-text plus" style={{ fontSize: 0.85 * fs }}>{T.plusToday[lang]}</text>}
        </g>
        <g transform={wide ? `translate(${2 * c + 8}, ${Math.max(6, (H - keyH) / 2) - keyY})` : undefined}>
          <text x={kx0} y={keyY + 8 * k} className="chart-text" style={size}>{T.areaKey[lang]}</text>
          {keyMags.map((m) => {
            const r = magRadius(m, r4), x = kx + r, ky = keyY + (under ? 16 * k : 0);
            const g = (<g key={m}><circle cx={x} cy={ky + 6 * k} r={r} className="ring2" /><text x={x + r + 3} y={ky + 9 * k} className="chart-text muted" style={size}>{m}</text></g>);
            kx = x + r + 3 + tw(String(m), fs) + 6;
            return g;
          })}
          {keyLines.map((t, i) => <text key={i} x={kx0} y={keyY + (22 + 12 * i + (under ? 16 : 0)) * k} className="chart-text muted" style={size}>{t}</text>)}
        </g>
      </svg>
      <Table
        caption={`${label}. ${big.length} ${T.events[lang]} M ≥ ${mag(threshold, lang)} (${total} ${T.events[lang]} in the chart)`}
        head={[T.date[lang], T.magn[lang], T.depth[lang]]}
        rows={[...big].sort((a, b) => (a[4] < b[4] ? -1 : 1)).map((e) => [e[4], mag(e[3], lang), fmtNum(e[2], lang, { maximumFractionDigits: 0 })])}
      />
    </figure>
  );
}

/** For drawing: a trace reduced to `cols` pixel columns, keeping each column's lowest and highest sample in time order,
 *  so no peak is lost (a line through every one of 2,600 samples would only slow the clip's rasterizer). */
export function envelope(samples: number[], cols: number): [number, number][] {
  const n = samples.length, out: [number, number][] = [];
  if (n <= cols * 2) return samples.map((v, i) => [i, v]);
  for (let c = 0; c < cols; c++) {
    const a = Math.floor((c * n) / cols), b = Math.max(a + 1, Math.floor(((c + 1) * n) / cols));
    let lo = a, hi = a;
    for (let i = a; i < b; i++) { if (samples[i] < samples[lo]) lo = i; if (samples[i] > samples[hi]) hi = i; }
    if (lo <= hi) { out.push([lo, samples[lo]]); if (hi !== lo) out.push([hi, samples[hi]]); } else { out.push([hi, samples[hi]], [lo, samples[lo]]); }
  }
  return out;
}

const TR = {
  station: { ro: 'Stație', en: 'Station' }, km: { ro: 'Distanță (km)', en: 'Distance (km)' }, peak: { ro: 'Vârf real (unități)', en: 'True peak (counts)' },
  axis: { ro: 'timp de la producerea cutremurului (s)', en: 'time since the earthquake started (s)' },
  // "P" and "S" alone on the traces; the card's dek says once that they are the model's
  s: { ro: 'S', en: 'S' },
};

/** Frame 8: what the stations recorded. A record section: one trace per station, the nearest on top, time from the
 *  origin on x, the model P and S times as ticks on each trace. Each wiggle is scaled to its own peak (the note says
 *  so; the true peak is in the table). `cursor` (seconds) draws a time line across all traces for the clip. */
export function Traces({ series, lang, minFont = 9 }: { series: Series; lang: Lang; minFont?: number }) {
  const traces = [...(series.traces ?? [])].sort((a, b) => a.km - b.km);
  // The drawing wider in its own units (`wideK`), the type and the lanes as they are
  const W = 300 * Math.min(3, Math.max(1, (series as { wideK?: number }).wideK ?? 1));
  const fs = Math.max(9, minFont), k = fs / 9, size = fs > 9 ? { fontSize: fs } : undefined;
  const label = series.label?.[lang] ?? '';
  const end = (t: { t0: number; dt: number; samples: number[] }) => t.t0 + t.dt * (t.samples.length - 1);
  const tMin = Math.min(0, ...traces.map((t) => t.t0)), tMax = Math.max(1, ...traces.map(end));
  // The cursor's seconds label stands above the plot (room kept always, so the card's height does not change along the cursor)
  const L = 10, R = W - 10, top = 4 * k + 1.5 * fs;
  const X = (t: number) => L + ((t - tMin) / (tMax - tMin)) * (R - L);
  // `compact` = a low band: the traces about half as tall, one
  // row of text per station (its name at the right, the P and S letters over their ticks on the same row), rows close
  const compact = !!(series as { compact?: boolean }).compact;
  const nameH = 1.35 * fs, tickH = compact ? 0 : 1.25 * fs, amp = (compact ? 5.5 : 11) * k * rowKOf(series), lane = nameH + tickH + 2 * amp + (compact ? 4 : 10) * k;
  const axisY = top + traces.length * lane + 2 * k, H = axisY + 24 * k;
  const ticks: number[] = [];
  for (let t = Math.ceil(tMin / 20) * 20; t <= tMax + 1e-9; t += 20) ticks.push(t + 0);
  const km = (v: number) => fmtNum(v, lang, { maximumFractionDigits: 0 });
  const dec = (v: number) => fmtNum(v, lang, { maximumFractionDigits: 1 });
  // the S label stays inside the card: left of its tick when it would run past the right edge
  const sEnd = (t: { s: number }) => X(t.s) + 2 + tw(TR.s[lang], fs) > W - 2;
  const cur = series.cursor;
  const summary = `${label}: ${traces.map((t) => `${t.name[lang]} ${km(t.km)} km, P ${dec(t.p)} s, S ${dec(t.s)} s`).join('; ')}`;
  const cols = Math.max(2, Math.round(R - L));
  // a station named as its place is not said twice, and a label never runs past the drawing (the place alone then)
  const stationLabel = (t: { station: string; name: Record<Lang, string>; km: number }) => {
    const named = t.name[lang] === t.station ? '' : `, ${t.name[lang]}`, full = i18nText(lang, 'charts.stationKm', { station: t.station, named, km: km(t.km) });
    const place = `${t.name[lang]}, ${km(t.km)} km`;
    if (!compact) return tw(full, fs) <= R - L ? full : place;
    // (16 export: Cluj-Napoca's label touched its S tick) in the low band the label stands at the right of its
    // row: the longest form that stays clear of the row's S tick and letter (the station's code first, then the place alone)
    const free = R - (X((t as unknown as { s: number }).s) + 2 + tw(TR.s[lang], fs) + 0.6 * fs);
    return [full, `${t.station}${named}, ${km(t.km)} km`, place].find((x) => tw(x, fs) <= free) ?? place;
  };
  return (
    <figure className="chart"><Caption series={series} lang={lang} />
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={summary}>
        {ticks.map((t) => <g key={`t${t}`}><line x1={X(t)} x2={X(t)} y1={top} y2={axisY} className="grid" /><text x={X(t)} y={axisY + 10 * k} textAnchor="middle" className="chart-text muted" style={size}>{fmtNum(t + 0, lang)}</text></g>)}
        <line x1={X(0)} x2={X(0)} y1={top} y2={axisY} className="cursor" opacity={0.5} />
        <line x1={L} x2={R} y1={axisY} y2={axisY} className="cursor" opacity={0.35} />
        {traces.map((t, i) => {
          const y0 = top + i * lane, cy = y0 + nameH + tickH + amp, ty = y0 + nameH + tickH;
          const pts = envelope(t.samples, cols).map(([j, v], n) => `${n ? 'L' : 'M'}${X(t.t0 + j * t.dt).toFixed(1)} ${(cy - v * amp).toFixed(1)}`).join('');
          return (
            <g key={t.station}>
              <text x={compact ? R : L} y={y0 + nameH - 0.3 * fs} textAnchor={compact ? 'end' : 'start'} className="chart-text strong" style={size}>{stationLabel(t)}</text>
              <line x1={L} x2={R} y1={cy} y2={cy} className="grid" />
              <path d={pts} className="trace" />
              <line x1={X(t.p)} x2={X(t.p)} y1={ty - 2 * k} y2={ty + 2 * amp} className="tick-p" />
              <line x1={X(t.s)} x2={X(t.s)} y1={ty - 2 * k} y2={ty + 2 * amp} className="tick-s" />
              <text x={X(t.p) - 2} y={y0 + nameH + tickH - 0.25 * fs} textAnchor="end" className="chart-text p strong" style={size}>P</text>
              <text x={X(t.s) + (sEnd(t) ? -2 : 2)} y={y0 + nameH + tickH - 0.25 * fs} textAnchor={sEnd(t) ? 'end' : 'start'} className="chart-text s strong" style={size}>{TR.s[lang]}</text>
            </g>
          );
        })}
        {cur !== undefined && cur >= tMin && cur <= tMax && (
          <g>
            <line x1={X(cur)} x2={X(cur)} y1={top - 0.2 * fs} y2={axisY} className="cursor" />
            <text x={X(cur) + (X(cur) + 3 + tw(`+${fmtNum(Math.round(cur), lang)} ${series.unit ?? 's'}`, 0.85 * fs) > W - 2 ? -3 : 3)} y={top - 0.4 * fs} textAnchor={X(cur) + 3 + tw(`+${fmtNum(Math.round(cur), lang)} ${series.unit ?? 's'}`, 0.85 * fs) > W - 2 ? 'end' : 'start'} className="chart-text muted" style={{ fontSize: 0.85 * fs }}>{`+${fmtNum(Math.round(cur), lang)} ${series.unit ?? 's'}`}</text>
          </g>
        )}
        <text x={R} y={H - 0.25 * fs} textAnchor="end" className="chart-text muted" style={size}>{TR.axis[lang]}</text>
      </svg>
      <Table
        caption={`${label}${series.note ? `. ${noteText(series.note[lang], lang)}` : ''}`}
        head={[TR.station[lang], TR.km[lang], T.p[lang], T.s[lang], T.sp[lang], TR.peak[lang]]}
        rows={traces.map((t) => [`${t.name[lang]} (${t.station})`, dec(t.km), dec(t.p), dec(t.s), String(sMinusP(t.p, t.s)), fmtNum(t.peak_counts, lang)])}
      />
    </figure>
  );
}
