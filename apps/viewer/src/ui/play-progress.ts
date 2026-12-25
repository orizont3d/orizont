// The scroll position of the Play page as story progress (pure, tested).

/** Where the middle of the list sits between the centres of the cards, in steps (0 .. n-1, fractional). */
export function progressAt(mid: number, centres: number[]): number {
  if (!centres.length || mid <= centres[0]) return 0;
  const last = centres.length - 1;
  if (mid >= centres[last]) return last;
  const i = centres.findIndex((c, k) => k < last && mid >= c && mid < centres[k + 1]);
  return i + (mid - centres[i]) / (centres[i + 1] - centres[i]);
}
