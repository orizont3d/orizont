// A correlation matrix of measures per unit, honest about its limits: Pearson and Spearman on the pairs where
// both values exist (pairwise deletion, the count of pairs given), nothing with fewer than `minPairs` pairs or a
// measure without variation (null, not 0), and the sentence "a correlation is not a cause". Pure.
export interface Pair { r: number | null; n: number }

const finite = (v: number | null | undefined): v is number => typeof v === 'number' && Number.isFinite(v);
function ranks(v: number[]): number[] {
  const idx = v.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]);
  const out = new Array(v.length).fill(0);
  for (let i = 0; i < idx.length;) { let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++; const r = (i + j) / 2 + 1; for (let k = i; k <= j; k++) out[idx[k][1]] = r; i = j + 1; }
  return out;
}
function pearson(a: number[], b: number[]): number | null {
  const n = a.length, ma = a.reduce((s, x) => s + x, 0) / n, mb = b.reduce((s, x) => s + x, 0) / n;
  let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2; }
  return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : null;
}

export function correlate(x: (number | null)[], y: (number | null)[], method: 'pearson' | 'spearman' = 'pearson', minPairs = 5): Pair {
  const a: number[] = [], b: number[] = [];
  x.forEach((v, i) => { if (finite(v) && finite(y[i])) { a.push(v); b.push(y[i] as number); } });
  if (a.length < minPairs) return { r: null, n: a.length };
  const r = method === 'spearman' ? pearson(ranks(a), ranks(b)) : pearson(a, b);
  return { r: r === null ? null : Math.max(-1, Math.min(1, r)), n: a.length };
}

/** The matrix of all pairs of the named measures; the diagonal is 1 where the measure varies. */
export function matrix(measures: { id: string; values: (number | null)[] }[], method: 'pearson' | 'spearman' = 'pearson', minPairs = 5): Pair[][] {
  return measures.map((p) => measures.map((q) => correlate(p.values, q.values, method, minPairs)));
}

export const NOT_CAUSE = { en: 'A correlation shows that two measures move together, not that one causes the other.', ro: 'O corelație arată că două măsuri se mișcă împreună, nu că una o cauzează pe cealaltă.' };

/** The pair in words for the text alternative: "r = 0.62 on 18 units (Spearman)" or "not enough pairs (3)". */
export function pairText(p: Pair, method: 'pearson' | 'spearman', lang: 'ro' | 'en'): string {
  const m = method === 'spearman' ? 'Spearman' : 'Pearson';
  if (p.r === null) return lang === 'ro' ? `nu se poate calcula (${p.n} perechi)` : `cannot be computed (${p.n} pairs)`;
  return lang === 'ro' ? `r = ${p.r.toFixed(2)} pe ${p.n} unități (${m})` : `r = ${p.r.toFixed(2)} on ${p.n} units (${m})`;
}
