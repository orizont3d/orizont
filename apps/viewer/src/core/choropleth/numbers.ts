// Numeric parsing for a table column. The decimal convention is never guessed: "1.234" is 1.234 in one convention and 1234
// in the other, so the person states it (`dot` = 1,234.5; `comma` = 1.234,5). Without a stated convention only plain
// integers (no separator at all) are read, and every value with a separator is reported as ambiguous, not parsed.
// Missing values stay null ("no data"); they are never turned into zero.

export type DecimalConvention = 'dot' | 'comma';
export type CellStatus = 'value' | 'empty' | 'not-a-number' | 'ambiguous';
export interface Cell { value: number | null; status: CellStatus }

/** Texts that mean "no value" in spreadsheets and open-data tables. Compared case-insensitively. */
export const EMPTY_TOKENS = ['', '-', 'na', 'n/a', 'nan', 'null', 'none', 'nd', 'n.d.', '..', '...'];

const MINUS = /^[−‒]/; // typographic minus signs read as a plain minus
const DOT = new RegExp(`^[+-]?(?:\\d{1,3}(?:[,\\u0020\\u00a0\\u202f\\u2009']\\d{3})+|\\d+)(?:\\.\\d+)?$`);
const COMMA = new RegExp(`^[+-]?(?:\\d{1,3}(?:[.\\u0020\\u00a0\\u202f\\u2009']\\d{3})+|\\d+)(?:,\\d+)?$`);
const PLAIN = /^[+-]?\d+$/;

export function parseNumber(raw: string | null | undefined, convention: DecimalConvention | null): Cell {
  const t0 = (raw ?? '').trim();
  if (EMPTY_TOKENS.includes(t0.toLowerCase())) return { value: null, status: 'empty' };
  const t = t0.replace(MINUS, '-');
  if (convention === null) {
    if (PLAIN.test(t)) return { value: Number(t), status: 'value' };
    // Anything that has the shape of a number with a separator needs the person's choice.
    return /^[+-]?[\d.,    ']+$/.test(t) && /\d/.test(t) ? { value: null, status: 'ambiguous' } : { value: null, status: 'not-a-number' };
  }
  const re = convention === 'dot' ? DOT : COMMA;
  if (!re.test(t)) return { value: null, status: 'not-a-number' };
  const dec = convention === 'dot' ? '.' : ',';
  const [intPart, frac] = t.split(dec);
  const digits = intPart.replace(/[^\d+-]/g, '');
  const n = Number(frac === undefined ? digits : `${digits}.${frac}`);
  return Number.isFinite(n) ? { value: n, status: 'value' } : { value: null, status: 'not-a-number' };
}

export interface ColumnParse {
  cells: Cell[];
  counts: Record<CellStatus, number>;
  /** Up to 5 raw texts of the values that were not read, per status, for the report. */
  samples: Record<'not-a-number' | 'ambiguous', string[]>;
  /** True when a convention must be chosen before the column can be read. */
  needsConvention: boolean;
}

export function parseColumn(raw: (string | null | undefined)[], convention: DecimalConvention | null): ColumnParse {
  const counts: Record<CellStatus, number> = { value: 0, empty: 0, 'not-a-number': 0, ambiguous: 0 };
  const samples = { 'not-a-number': [] as string[], ambiguous: [] as string[] };
  const cells = raw.map((r) => {
    const c = parseNumber(r, convention);
    counts[c.status]++;
    if ((c.status === 'not-a-number' || c.status === 'ambiguous') && samples[c.status].length < 5) samples[c.status].push(String(r));
    return c;
  });
  return { cells, counts, samples, needsConvention: convention === null && counts.ambiguous > 0 };
}

/** A hint only, never applied: which convention the column's texts can be, when some text rules one out. */
export function hintConvention(raw: string[]): DecimalConvention | 'unclear' {
  let dot = 0, comma = 0;
  for (const r of raw) {
    const t = r.trim().replace(MINUS, '-');
    if (!/[.,]/.test(t)) continue;
    const d = DOT.test(t), c = COMMA.test(t);
    if (d && !c) dot++; else if (c && !d) comma++;
  }
  return dot > 0 && comma === 0 ? 'dot' : comma > 0 && dot === 0 ? 'comma' : 'unclear';
}
