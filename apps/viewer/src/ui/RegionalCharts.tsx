// The regional analysis page's other forms (SPEC O3-O7, O10): the strip with the median, the scatter of two indicators,
// the small multiples on one scale, the change between two years, and the export of each chart (SVG, PNG). Every chart is
// an SVG with role="img", a title and a short description; the table stays the complete equivalent. No rank, no "n-th".
import { useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { classify } from '../core/choropleth/classify';
import { buildLegend } from '../core/choropleth/legend';
import { colorOf } from '../core/choropleth/paint';
import { outlineFor, rampById, rampColors } from '../core/choropleth/ramps';
import { correlate, pairText } from '../core/correlation';
import { scatter, step } from '../core/scatter-brush';
import type { Level, RegionalIndicator, Value } from '../core/regional/aggregate';
import { standaloneSvg } from '../core/regional/export';
import { change, median, nums, position, sharedDomains, unstable } from '../core/regional/stats';
import { formatValue, LEVEL_TEXT, mapModel, UNIT_TEXT, type Row } from '../core/regional/view';

import { text as i18nText } from '../i18n';
import { PROFILE } from '../core/profile';
import { licenceOutputsOn } from '../core/licence/outputs-flag';
import { WithheldNote } from './WithheldNote';
import { licenseGate, outputProfileOf, type OutputSource } from '@orizont3d/core/licence/output-gate';
type L = 'ro' | 'en';
export interface Shapes { viewBox: [number, number, number, number]; paths: Record<string, string> }

const T = {
  ro: {
    svg: 'Descarcă SVG', png: 'Descarcă PNG', median: 'mediana', unstable: 'sub 500 de locuitori (instabil)', focus: 'Unitatea în centru', none: 'niciuna',
    stripDesc: (n: number, med: string) => `Un punct pentru fiecare dintre cele ${n} unități cu date; mediana ${med}.`,
    ecological: 'Relația dintre unități nu descrie oamenii din ele și nu e o cauză (eroarea ecologică).', axes: 'Axele pornesc de la zero.',
    missing: (k: number) => `${k} unități fără una dintre cele două valori nu sunt desenate.`, needTwo: 'Alege doi indicatori numerici pentru dispersie.',
    keys: 'Săgețile stânga / dreapta trec de la un punct la altul.', point: 'Punct', sameScale: 'Aceeași scară pe panourile cu aceeași unitate de măsură.',
    blocked: 'nu se pune pe hartă (număr absolut sau clasă)', change: 'Schimbare', from: 'De la', to: 'La', abs: 'Diferență', rel: 'Relativ', pp: 'puncte procentuale',
    noPair: 'Pentru indicatorii aleși nu există o pereche de ani în catalog; schimbarea populației 2011-2021 apare cu „Populația stabilă 2011” și „Populația rezidentă 2021” în date.',
    differ: 'Definiții diferite: populația stabilă 2011 față de populația rezidentă 2021.', unit: 'Unitate',
  },
  en: {
    svg: 'Download SVG', png: 'Download PNG', median: 'median', unstable: 'under 500 residents (unstable)', focus: 'Unit in focus', none: 'none',
    stripDesc: (n: number, med: string) => `One dot for each of the ${n} units with data; median ${med}.`,
    ecological: 'The relation between units does not describe the people in them and is not a cause (the ecological fallacy).', axes: 'The axes start at zero.',
    missing: (k: number) => `${k} units without one of the two values are not drawn.`, needTwo: 'Pick two numeric indicators for the scatter.',
    keys: 'The left / right arrows step from one point to the next.', point: 'Point', sameScale: 'The same scale on the panels that share a unit of measure.',
    blocked: 'not painted (an absolute count or a class)', change: 'Change', from: 'From', to: 'To', abs: 'Difference', rel: 'Relative', pp: 'percentage points',
    noPair: 'The catalog has no pair of years for the indicators picked; the 2011-2021 population change appears with the 2011 stable and the 2021 resident population in the data.',
    differ: 'Different definitions: the 2011 stable population against the 2021 resident population.', unit: 'Unit',
  },
};
const LOCALE: Record<L, string> = { ro: 'ro-RO', en: 'en-US' };
const unitOf = (i: RegionalIndicator, lang: L) => UNIT_TEXT[i.unit]?.[lang] ?? i.unit;

// ---------------------------------------------------------------- export of one chart
function download(name: string, blob: Blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  URL.revokeObjectURL(a.href);
}
export function ChartExport({ target, name, caption, lang, sources, children }: { target: RefObject<SVGSVGElement | null>; name: string; caption: string; lang: L; /** C10b: the chart's sources (core/regional/export.ts chartSources) for the license gate of the files. */ sources: OutputSource[]; children: ReactNode }) {
  const t = T[lang];
  // C10b: the one license gate, path `image` (the SVG and the PNG). A public path: it acts on the answer only with
  // ?f=licente-iesiri (core/licence/outputs-flag.ts); without the flag the files go as before.
  const [act] = useState(() => licenceOutputsOn());
  const gate = licenseGate(sources, outputProfileOf(PROFILE), 'image');
  const held = act && !gate.ok;
  const noteId = `${name}-withheld`;
  const svgText = () => (target.current ? standaloneSvg(target.current.outerHTML, caption) : null);
  const asSvg = () => { const s = held ? null : svgText(); if (s) download(`${name}.svg`, new Blob([s], { type: 'image/svg+xml' })); };
  const asPng = () => {
    const s = held ? null : svgText();
    if (!s) return;
    const img = new Image();
    const url = URL.createObjectURL(new Blob([s], { type: 'image/svg+xml' }));
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 2000; c.height = Math.round((2000 * img.height) / Math.max(1, img.width));
      c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => { if (b) download(`${name}.png`, b); }, 'image/png');
    };
    img.src = url;
  };
  return (
    <figure className="ra-chart">
      {children}
      <figcaption className="ra-tools"><button type="button" className="chip" disabled={held} aria-describedby={held ? noteId : undefined} onClick={asSvg}>{t.svg}</button> <button type="button" className="chip" disabled={held} aria-describedby={held ? noteId : undefined} onClick={asPng}>{t.png}</button> <span className="ra-small">{caption}</span>{act && <WithheldNote id={noteId} lang={lang} result={gate} />}</figcaption>
    </figure>
  );
}

// ---------------------------------------------------------------- the strip (O3) and the focus (O8)
const W = 760, H = 120, PAD = 40;
export function StripChart({ i, rs, pop, focus, onFocus, caption, lang, sources, uid = 'ra-strip' }: { i: RegionalIndicator; rs: Row[]; pop: Record<string, number | null>; focus: string | null; onFocus: (c: string | null) => void; caption: string; lang: L; sources: OutputSource[]; uid?: string }) {
  const t = T[lang];
  const ref = useRef<SVGSVGElement>(null);
  const pts = rs.map((r) => ({ r, v: r.cells[i.id]?.value })).filter((p): p is { r: Row; v: number } => typeof p.v === 'number');
  const vs = pts.map((p) => p.v);
  const min = Math.min(...vs), max = Math.max(...vs);
  const x = (v: number) => (max === min ? W / 2 : PAD + ((v - min) / (max - min)) * (W - 2 * PAD));
  const med = median(vs);
  const f = pts.find((p) => p.r.code === focus) ?? null;
  const pos = f ? position(f.v, vs) : null;
  const medT = med === null ? '' : `${formatValue(med, i, lang)} ${unitOf(i, lang)}`.trim();
  return (
    <div>
      <label htmlFor={`${uid}-focus`}>{t.focus}</label>{' '}
      <select id={`${uid}-focus`} value={focus ?? ''} onChange={(e) => onFocus(e.target.value || null)}>
        <option value="">{t.none}</option>
        {[...rs].sort((a, b) => a.name.localeCompare(b.name, lang)).map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}
      </select>
      {!pts.length ? null : (
        <ChartExport target={ref} name={`banda-${i.id}`} caption={caption} lang={lang} sources={sources}>
          <svg ref={ref} viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`} className="ra-svg ra-strip">
            <title id={`${uid}-t`}>{`${i.label[lang]}, ${i.period ?? i.year ?? ''}`}</title>
            <desc id={`${uid}-d`}>{t.stripDesc(pts.length, medT)}{pos && f ? ` ${f.r.name}: ${formatValue(f.v, i, lang)}.` : ''}</desc>
            <line x1={PAD} x2={W - PAD} y1={H / 2} y2={H / 2} stroke="var(--border-default, #c9cdd2)" />
            {pts.map((p, k) => {
              const shaky = unstable(i, pop[p.r.code]);
              return <circle key={p.r.code} cx={x(p.v)} cy={H / 2 + ((k * 7) % 21) - 10} r={shaky ? 2.5 : 3.5} fill={shaky ? 'none' : 'var(--text-secondary, #4a5058)'} stroke="var(--text-secondary, #4a5058)" opacity={0.75} />;
            })}
            {med !== null && <><line x1={x(med)} x2={x(med)} y1={18} y2={H - 18} stroke="var(--text-primary, #14171a)" strokeDasharray="4 3" /><text x={x(med)} y={14} textAnchor="middle" fontSize="12" fill="var(--text-primary, #14171a)">{t.median} {medT}</text></>}
            {f && <><circle cx={x(f.v)} cy={H / 2} r={9} fill="none" stroke="var(--text-primary, #14171a)" strokeWidth={2.5} /><text x={x(f.v)} y={H - 4} textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--text-primary, #14171a)">{f.r.name}</text></>}
            <text x={PAD} y={H - 4} fontSize="11" fill="var(--text-secondary, #4a5058)">{formatValue(min, i, lang)}</text>
            <text x={W - PAD} y={H - 4} fontSize="11" textAnchor="end" fill="var(--text-secondary, #4a5058)">{formatValue(max, i, lang)}</text>
          </svg>
        </ChartExport>
      )}
      <p className="ra-small">○ {t.unstable}</p>
    </div>
  );
}

// ---------------------------------------------------------------- the scatter (O6)
const SW = 640, SH = 440, SP = 56;
export function ScatterChart({ a, b, rs, caption, lang, sources }: { a?: RegionalIndicator; b?: RegionalIndicator; rs: Row[]; caption: string; lang: L; sources: OutputSource[] }) {
  const t = T[lang];
  const ref = useRef<SVGSVGElement>(null);
  const [cur, setCur] = useState<string | null>(null);
  if (!a || !b || a.value_type !== 'number' || b.value_type !== 'number') return <p className="ra-note" role="note">{t.needTwo}</p>;
  const num = (v: Value | undefined) => (typeof v === 'number' ? v : null);
  const s = scatter(rs.map((r) => ({ id: r.code, name: r.name, x: num(r.cells[a.id]?.value), y: num(r.cells[b.id]?.value) })));
  const pair = correlate(s.points.map((p) => p.x), s.points.map((p) => p.y), 'spearman', 10);
  const px = (v: number) => SP + v * (SW - 2 * SP), py = (v: number) => SH - SP - v * (SH - 2 * SP);
  const p = s.points.find((q) => q.id === cur) ?? null;
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    setCur(step(s, cur, e.key === 'ArrowRight' ? 1 : -1)?.id ?? null);
  };
  const fmtN = (v: number) => new Intl.NumberFormat(LOCALE[lang], { maximumFractionDigits: 1 }).format(v);
  return (
    <div>
      <ChartExport target={ref} name={`dispersie-${a.id}-${b.id}`} caption={caption} lang={lang} sources={sources}>
        <svg ref={ref} viewBox={`0 0 ${SW} ${SH}`} role="img" aria-labelledby="ra-sc-t ra-sc-d" className="ra-svg ra-scatter" tabIndex={0} onKeyDown={onKey}>
          <title id="ra-sc-t">{`${a.label[lang]} / ${b.label[lang]}`}</title>
          <desc id="ra-sc-d">{`${pairText(pair, 'spearman', lang)}. ${t.ecological}`}</desc>
          <line x1={SP} x2={SW - SP} y1={SH - SP} y2={SH - SP} stroke="var(--text-secondary, #4a5058)" />
          <line x1={SP} x2={SP} y1={SP} y2={SH - SP} stroke="var(--text-secondary, #4a5058)" />
          <text x={SW / 2} y={SH - 14} textAnchor="middle" fontSize="12" fill="var(--text-primary, #14171a)">{`${a.label[lang]} (${unitOf(a, lang)}), 0 - ${fmtN(s.xMax)}`}</text>
          <text x={16} y={SH / 2} fontSize="12" textAnchor="middle" transform={`rotate(-90 16 ${SH / 2})`} fill="var(--text-primary, #14171a)">{`${b.label[lang]} (${unitOf(b, lang)}), 0 - ${fmtN(s.yMax)}`}</text>
          {s.points.map((q) => <circle key={q.id} cx={px(q.px)} cy={py(q.py)} r={q.id === cur ? 7 : 3.5} fill={q.id === cur ? 'none' : 'var(--text-secondary, #4a5058)'} stroke="var(--text-primary, #14171a)" strokeWidth={q.id === cur ? 2.5 : 0.5} opacity={0.8} />)}
          {p && <text x={Math.min(SW - SP, px(p.px) + 10)} y={py(p.py) - 10} fontSize="13" fontWeight="700" fill="var(--text-primary, #14171a)">{p.name}</text>}
        </svg>
      </ChartExport>
      <p className="ra-small ra-sc-live" aria-live="polite">{p ? `${t.point}: ${p.name}, ${fmtN(p.x)} ${unitOf(a, lang)}; ${fmtN(p.y)} ${unitOf(b, lang)}.` : t.keys}</p>
      <p className="ra-small">{pairText(pair, 'spearman', lang)}. {t.axes} {s.missing ? t.missing(s.missing) : ''}</p>
      <p className="ra-note" role="note">{t.ecological}</p>
    </div>
  );
}

// ---------------------------------------------------------------- small multiples (O4)
export function SmallMultiples({ inds, rs, shapes, level, lang }: { inds: RegionalIndicator[]; rs: Row[]; shapes: Shapes; level: Level; lang: L }) {
  const t = T[lang];
  const shown = new Map(rs.map((r) => [r.code, r]));
  const mappable = inds.filter((i) => i.map);
  const domains = sharedDomains(mappable.map((i) => ({ id: i.id, unit: i.unit, values: rs.map((r) => r.cells[i.id]?.value ?? null) })));
  // one classification per unit of measure, from all the panels that share it (the same scale on each)
  const byUnit = new Map<string, { breaks: number[]; colors: string[] } | null>();
  for (const i of mappable) {
    if (byUnit.has(i.unit)) continue;
    const pooled = mappable.filter((j) => j.unit === i.unit).flatMap((j) => nums(rs.map((r) => r.cells[j.id]?.value ?? null)));
    const c = classify(pooled, 'quantile', 5);
    byUnit.set(i.unit, c.ok ? { breaks: c.value.breaks, colors: rampColors(rampById('blues')!, c.value.breaks.length - 1) } : null);
  }
  return (
    <div>
      <p className="ra-small">{t.sameScale} {LEVEL_TEXT[level].on[lang]}.</p>
      <ul className="ra-multiples">
        {inds.slice(0, 4).map((i) => {
          const values = rs.map((r) => r.cells[i.id]?.value ?? null);
          const sc = byUnit.get(i.unit);
          if (!i.map || !sc || mapModel(i, values, lang).kind === 'blocked') return <li key={i.id}><h3>{i.label[lang]}</h3><p className="ra-small">{t.blocked}</p></li>;
          const legend = buildLegend(values as (number | null)[], sc.breaks, sc.colors, lang);
          const d = domains[i.id];
          return (
            <li key={i.id} data-domain={d ? d.join(',') : ''} data-breaks={sc.breaks.join(',')}>
              <h3>{i.label[lang]} <span className="ra-small">({unitOf(i, lang)}, {i.period ?? i.year ?? ''})</span></h3>
              <svg viewBox={shapes.viewBox.join(' ')} role="img" aria-label={`${i.label[lang]}: ${legend.summary}`} className="ra-svg">
                {Object.entries(shapes.paths).map(([code, p]) => {
                  const r = shown.get(code);
                  const v = r?.cells[i.id]?.value;
                  const fill = !r ? 'none' : typeof v === 'number' ? colorOf(legend, v) : '#bdbdbd';
                  return <path key={code} d={p} fill={fill} stroke={typeof v === 'number' ? outlineFor(fill).outline : 'var(--ra-line)'} strokeWidth={0.4} vectorEffect="non-scaling-stroke" />;
                })}
              </svg>
              <ul className="ra-legend">{legend.classes.map((c) => <li key={c.index}><span className="ra-swatch" style={{ background: c.color }} aria-hidden="true" />{c.text}</li>)}</ul>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------- the change between two years (O7)
export const CHANGE_PAIRS: { from: string; to: string; differ: boolean }[] = [{ from: 'd01.population_2011', to: 'd00.population_2021', differ: true }];

export function ChangeTable({ from, to, differ, rs, lang }: { from?: RegionalIndicator; to?: RegionalIndicator; differ: boolean; rs: Row[]; lang: L }) {
  const t = T[lang];
  if (!from || !to) return <p className="ra-note" role="note">{t.noPair}</p>;
  const f = (v: number, d = 0) => new Intl.NumberFormat(LOCALE[lang], { minimumFractionDigits: d, maximumFractionDigits: d, signDisplay: 'exceptZero' }).format(v);
  return (
    <div className="ra-scroll" tabIndex={0} role="region" aria-label={`${t.change}: ${from.label[lang]} / ${to.label[lang]}`}>
      {differ && <p className="ra-note" role="note">{t.differ}</p>}
      <table>
        <caption className="ra-sr">{t.change}</caption>
        <thead><tr><th scope="col">{t.unit}</th><th scope="col">{t.from} ({from.year})</th><th scope="col">{t.to} ({to.year})</th><th scope="col">{t.abs}</th><th scope="col">{t.rel}</th></tr></thead>
        <tbody>
          {rs.map((r) => {
            const a = r.cells[from.id]?.value, b = r.cells[to.id]?.value;
            if (typeof a !== 'number' || typeof b !== 'number') return <tr key={r.code}><th scope="row">{r.name}</th><td colSpan={4} className="ra-gap">{i18nText(lang, 'charts.noData')}</td></tr>;
            const c = change(to, a, b);
            return (
              <tr key={r.code}>
                <th scope="row">{r.name}</th><td className="ra-num">{formatValue(a, from, lang)}</td><td className="ra-num">{formatValue(b, to, lang)}</td>
                <td className="ra-num">{c.unit === 'pp' ? `${f(c.absolute, 1)} ${t.pp}` : f(c.absolute)}</td>
                <td className="ra-num">{c.relative === null ? '' : `${f(c.relative, 1)}%`}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
