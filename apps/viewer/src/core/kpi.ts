// The big number of a clip: it counts up to its value in its own format, with an accent bar and a sparkline of
// the layer's series under it. Pure text and geometry here; ui/draw-cards.ts draws them.

/** Ease out (cubic): fast at first, settling on the value. */
export const easeOut = (k: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, k)), 3);

/** The text of `value` part-way through counting up (k 0..1): the first number in it, at its share, written with the
 *  same thousands separator and the same decimals; the rest of the text as is. k >= 1 (or no number) = the text itself. */
export function countUpText(value: string, k: number): string {
  if (k >= 1) return value;
  const m = /\d[\d., \s]*\d|\d/.exec(value);
  if (!m) return value;
  const raw = m[0];
  // The decimal mark is the last . or , followed by 1-2 digits only (31,250 = thousands; 12.5 / 12,5 = decimals).
  const dm = /([.,])(\d{1,2})$/.exec(raw);
  const decimalMark = dm && !(raw.split(dm[1]).length > 2) ? dm[1] : null;
  const decimals = decimalMark ? dm![2].length : 0;
  const intPart = decimalMark ? raw.slice(0, raw.lastIndexOf(decimalMark)) : raw;
  const sep = /[., \s]/.exec(intPart)?.[0] ?? '';
  const n = Number(intPart.replace(/[., \s]/g, '') + (decimalMark ? `.${dm![2]}` : ''));
  if (!Number.isFinite(n)) return value;
  const cur = n * easeOut(k);
  const fixed = cur.toFixed(decimals);
  const [i, d] = fixed.split('.');
  const grouped = sep ? i.replace(/\B(?=(\d{3})+(?!\d))/g, sep) : i;
  const text = d ? `${grouped}${decimalMark}${d}` : grouped;
  return value.slice(0, m.index) + text + value.slice(m.index + raw.length);
}

/** A sparkline's points in a box w x h (y down), from a series' values; nulls break the line (separate runs).
 *  Fewer than two values = no line. */
export function sparkRuns(values: (number | null)[], w: number, h: number): [number, number][][] {
  const known = values.filter((v): v is number => v !== null && Number.isFinite(v));
  if (known.length < 2) return [];
  const min = Math.min(...known), max = Math.max(...known), span = max - min || 1;
  const runs: [number, number][][] = [];
  let run: [number, number][] = [];
  values.forEach((v, i) => {
    if (v === null || !Number.isFinite(v)) { if (run.length > 1) runs.push(run); run = []; return; }
    run.push([(i / Math.max(1, values.length - 1)) * w, h - ((v - min) / span) * h]);
  });
  if (run.length > 1) runs.push(run);
  return runs;
}
