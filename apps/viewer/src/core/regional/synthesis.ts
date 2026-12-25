// The written summary of a regional view (SPEC 3.1, O9): 3-6 sentences filled only from the table's rows, ro and en.
// Fixed templates; the allowed verbs are "is / has / rose / fell / is higher / lower / sits"; no cause, no adjective
// without a figure, no rank (FORBIDDEN is tested on every sentence). Each figure carries where it came from, so a test
// rebuilds it from the rows: a cell is the same formatted value as in the table, a median / MAD / count / r is
// recomputed. The units at the ends are named as a fact, never one below 500 residents (unstable).
import { correlate, NOT_CAUSE } from '../correlation';
import { indexById, type NullReason, type RegionalCatalog, type RegionalIndicator } from './aggregate';
import { mad, median, position, unstable } from './stats';
import { formatValue, NULL_TEXT, UNIT_TEXT, type Row } from './view';

type L = 'ro' | 'en';
export interface Figure { kind: 'cell' | 'median' | 'mad' | 'count' | 'r' | 'diff'; value: number; text: string; id?: string; code?: string }
export interface Sentence { text: string; figures: Figure[] }

/** Words and phrases a summary never uses (cause, judgment, rank), ro and en, matched without diacritics. */
export const FORBIDDEN = [
  'din cauza', 'datorita', 'duce la', 'explica', 'determina', 'rezulta ca', 'cel mai bun', 'cel mai rau', 'clasament', 'locul',
  'because', 'due to', 'leads to', 'explains', 'determines', 'results in', 'the best', 'the worst', 'ranking', 'rank', 'first place',
];
export const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const forbiddenIn = (text: string): string[] => FORBIDDEN.filter((w) => new RegExp(`(^|[^a-z])${w}([^a-z]|$)`).test(plain(text)));

const LOCALE: Record<L, string> = { ro: 'ro-RO', en: 'en-US' };
const fmt = (v: number, d: number, lang: L) => new Intl.NumberFormat(LOCALE[lang], { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
const unitOf = (i: RegionalIndicator, lang: L) => (UNIT_TEXT[i.unit]?.[lang] ?? i.unit);
/** Romanian puts "de" between a number ending in 20-99 (or 00) and its noun: 36 de unități, 6 unități. */
export const de = (n: number, lang: L) => (lang === 'ro' && ((n % 100 >= 20) || (n > 0 && n % 100 === 0)) ? 'de ' : '');
const withUnit = (s: string, i: RegionalIndicator, lang: L) => { const u = unitOf(i, lang); return u ? (u === '%' ? `${s}%` : `${s} ${u}`) : s; };

export interface SynthesisInput {
  cat: RegionalCatalog; rows: Row[]; ind: string[]; lang: L; groupText: string;
  /** 2021 residents per unit code (the unstable mark), and the unit in focus (its position against the median). */
  pop: Record<string, number | null>; focus: string | null;
}

export function synthesis({ cat, rows, ind, lang, groupText, pop, focus }: SynthesisInput): Sentence[] {
  const by = indexById(cat);
  const out: Sentence[] = [];
  const i = by[ind[0]];
  if (!i || !rows.length) return out;
  const cells = rows.map((r) => ({ r, v: r.cells[i.id]?.value }));
  const withVal = cells.filter((c): c is { r: Row; v: number } => typeof c.v === 'number');
  const m = rows.length, n = cells.filter((c) => c.v !== null && c.v !== undefined).length;
  const label = i.label[lang].toLocaleLowerCase(LOCALE[lang]);
  const year0 = i.period ?? (i.year ?? '');
  const year = year0 && !label.includes(String(year0)) ? year0 : '';
  const count = (v: number): Figure => ({ kind: 'count', value: v, text: String(v) });
  // 1. coverage
  out.push({
    text: lang === 'ro' ? `${n} din ${m} ${de(m, lang)}unități (${groupText}) au date pentru ${label}${year ? `, ${year}` : ''}.` : `${n} of ${m} units (${groupText}) have data for ${label}${year ? `, ${year}` : ''}.`,
    figures: [count(n), count(m)],
  });
  if (i.value_type === 'class') {
    const k: Record<string, number> = {};
    for (const c of cells) if (typeof c.v === 'string') k[c.v] = (k[c.v] ?? 0) + 1;
    const parts = Object.entries(k).sort((a, b) => b[1] - a[1]).map(([cl, x]) => `${x} ${lang === 'ro' ? '„' : '"'}${formatValue(cl, i, lang)}${lang === 'ro' ? '”' : '"'}`);
    if (parts.length) out.push({ text: lang === 'ro' ? `Clasele sunt: ${parts.join(', ')}.` : `The classes are: ${parts.join(', ')}.`, figures: Object.values(k).map(count) });
  } else if (withVal.length) {
    const vs = withVal.map((c) => c.v);
    const med = median(vs)!;
    const d = i.measure === 'count' && i.unit !== 'km2' ? 0 : 1;
    const ends = withVal.filter((c) => !unstable(i, pop[c.r.code]));
    const lo = ends.reduce<{ r: Row; v: number } | null>((a, c) => (!a || c.v < a.v ? c : a), null);
    const hi = ends.reduce<{ r: Row; v: number } | null>((a, c) => (!a || c.v > a.v ? c : a), null);
    const medFig: Figure = { kind: 'median', value: med, text: withUnit(fmt(med, d, lang), i, lang) };
    if (lo && hi && withVal.length > 1) {
      const loT = withUnit(formatValue(lo.v, i, lang), i, lang), hiT = withUnit(formatValue(hi.v, i, lang), i, lang);
      out.push({
        text: lang === 'ro' ? `Mediana este ${medFig.text}; valorile sunt între ${loT} (${lo.r.name}) și ${hiT} (${hi.r.name}).` : `The median is ${medFig.text}; the values are between ${loT} (${lo.r.name}) and ${hiT} (${hi.r.name}).`,
        figures: [medFig, { kind: 'cell', value: lo.v, text: formatValue(lo.v, i, lang), id: i.id, code: lo.r.code }, { kind: 'cell', value: hi.v, text: formatValue(hi.v, i, lang), id: i.id, code: hi.r.code }],
      });
    }
    const shaky = withVal.filter((c) => unstable(i, pop[c.r.code])).length;
    if (shaky) out.push({ text: lang === 'ro' ? `${shaky} ${de(shaky, lang)}unități au sub 500 de locuitori: valorile lor sunt instabile și nu sunt numite la capete.` : `${shaky} units have fewer than 500 residents: their values are unstable and are not named at the ends.`, figures: [count(shaky)] });
    // 2. the focus unit against the group's median, in MADs
    const f = focus ? withVal.find((c) => c.r.code === focus) : undefined;
    if (f && withVal.length > 2) {
      const p = position(f.v, vs)!;
      const md = mad(vs);
      const diffT = i.unit === '%' ? `${fmt(Math.abs(p.diff), d, lang)} ${lang === 'ro' ? 'puncte procentuale' : 'percentage points'}` : withUnit(fmt(Math.abs(p.diff), d, lang), i, lang);
      const madT = p.mads === null ? null : fmt(Math.abs(p.mads), 1, lang);
      const where = lang === 'ro' ? (p.side === 'above' ? 'peste mediană' : p.side === 'below' ? 'sub mediană' : 'la mediană') : (p.side === 'above' ? 'above the median' : p.side === 'below' ? 'below the median' : 'at the median');
      out.push({
        text: lang === 'ro'
          ? `${f.r.name} are ${withUnit(formatValue(f.v, i, lang), i, lang)} și se află ${p.side === 'at' ? where : `cu ${diffT} ${where}`}${madT ? ` (${madT} MAD)` : ''}.`
          : `${f.r.name} has ${withUnit(formatValue(f.v, i, lang), i, lang)} and sits ${p.side === 'at' ? where : `${diffT} ${where}`}${madT ? ` (${madT} MAD)` : ''}.`,
        figures: [{ kind: 'cell', value: f.v, text: formatValue(f.v, i, lang), id: i.id, code: f.r.code }, { kind: 'diff', value: Math.abs(p.diff), text: fmt(Math.abs(p.diff), d, lang) },
          ...(madT && md ? [{ kind: 'mad' as const, value: Math.abs(p.mads!), text: madT }] : [])],
      });
    }
    // 3. a change: how many rose, how many fell
    if (i.measure === 'change' || i.diverging_center === 0) {
      const up = vs.filter((v) => v > 0).length, down = vs.filter((v) => v < 0).length;
      out.push({ text: lang === 'ro' ? `Valoarea a crescut în ${up} ${de(up, lang)}unități și a scăzut în ${down}.` : `It rose in ${up} units and fell in ${down}.`, figures: [count(up), count(down)] });
    }
  }
  // 4. two indicators: Spearman, only with at least 10 pairs, and never a cause
  const j = by[ind[1]];
  if (j && i.value_type === 'number' && j.value_type === 'number') {
    const p = correlate(rows.map((r) => (typeof r.cells[i.id]?.value === 'number' ? r.cells[i.id].value as number : null)), rows.map((r) => (typeof r.cells[j.id]?.value === 'number' ? r.cells[j.id].value as number : null)), 'spearman', 10);
    if (p.r !== null) {
      const rT = fmt(p.r, 2, lang);
      out.push({ text: lang === 'ro' ? `Între ${label} și ${j.label.ro.toLocaleLowerCase('ro-RO')}, coeficientul Spearman este ${rT} pe ${p.n} ${de(p.n, lang)}perechi. ${NOT_CAUSE.ro}` : `Between ${label} and ${j.label.en.toLowerCase()}, the Spearman coefficient is ${rT} on ${p.n} pairs. ${NOT_CAUSE.en}`, figures: [{ kind: 'r', value: p.r, text: rT }, count(p.n)] });
    }
  }
  // 5. the gaps, with the most frequent reason
  const gaps = cells.filter((c) => c.v === null || c.v === undefined);
  if (gaps.length) {
    const why: Record<string, number> = {};
    for (const g of gaps) { const k = g.r.cells[i.id]?.reason ?? 'not_computed_yet'; why[k] = (why[k] ?? 0) + 1; }
    const top = Object.entries(why).sort((a, b) => b[1] - a[1])[0][0] as NullReason;
    out.push({ text: lang === 'ro' ? `${gaps.length} ${de(gaps.length, lang)}unități nu au date (${NULL_TEXT[top].ro}).` : `${gaps.length} units have no data (${NULL_TEXT[top].en}).`, figures: [count(gaps.length)] });
  }
  return out;
}
