// A stock counted on a date each year (trees.mapped_by_year: the OSM trees on 1 January, ohsome), drawn as a
// cumulative step line (ui/ChartMore.tsx Stock): its largest one-year rises named on the chart, and the point it has
// grown to while the trees bloom. Pure.

/** The `n` largest one-year rises, largest first: the index of the year that has them and the rise. A fall is never one. */
export function jumpsOf(values: (number | null)[], n = 2): { i: number; rise: number }[] {
  const out: { i: number; rise: number }[] = [];
  for (let i = 1; i < values.length; i++) {
    const a = values[i - 1], b = values[i];
    if (typeof a === 'number' && typeof b === 'number' && b > a) out.push({ i, rise: b - a });
  }
  return out.sort((x, y) => y.rise - x.rise || x.i - y.i).slice(0, n);
}

/** Where the stock first reaches the share k of its last value, as a fractional index (0 .. n-1); the chart grows to it. */
export function stockCursor(k: number, values: (number | null)[]): number {
  const v = values.map((x) => Number(x ?? 0)), n = v.length, last = v[n - 1];
  if (n < 2 || !(last > 0) || k >= 1) return Math.max(0, n - 1);
  const goal = Math.max(0, k) * last;
  if (goal <= v[0]) return 0;
  for (let i = 1; i < n; i++) if (v[i] >= goal) return i - 1 + (v[i] > v[i - 1] ? (goal - v[i - 1]) / (v[i] - v[i - 1]) : 1);
  return n - 1;
}

/** Where the step line's
 *  annotations stand. Each note is centred on its step, kept inside [L, R], and stays only if it keeps at least `gap`
 *  (one line height) from every note already placed; `notes` come largest first, so when two do not fit only the
 *  larger stays. Pure; the chart draws them in the free band above the series with a thin line down to the step. */
export interface NoteIn { key: number; x: number; w: number }
export interface NotePlaced { key: number; x0: number; x1: number; x: number }
export function placeNotes(notes: NoteIn[], L: number, R: number, gap: number): NotePlaced[] {
  const out: NotePlaced[] = [];
  for (const n of notes) {
    const x0 = Math.min(Math.max(L, n.x - n.w / 2), Math.max(L, R - n.w)), x1 = x0 + n.w;
    if (out.every((p) => x0 >= p.x1 + gap || x1 <= p.x0 - gap)) out.push({ key: n.key, x0, x1, x: n.x });
  }
  return out;
}

/** The share (0..1, in tenths) the bars have grown to `t` seconds after the chart appeared, eased out; -1 once whole (and for no growth asked). Pure. */
export function growShare(t: number, g?: { seconds: number; delay?: number }): number {
  if (!g || g.seconds <= 0) return -1;
  const k = (t - (g.delay ?? 0)) / g.seconds;
  if (k >= 1) return -1;
  if (k <= 0) return 0;
  return Math.round((1 - (1 - k) ** 3) * 10) / 10;
}
