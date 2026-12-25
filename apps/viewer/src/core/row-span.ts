
/** The outermost pixels of the row `frame` that differ from `sky` by more than `threshold` (the sum over r, g, b):
 *  null when none does. */
export function differingSpan(frame: Uint8ClampedArray, sky: Uint8ClampedArray, threshold = 24): { left: number; right: number } | null {
  const n = Math.min(frame.length, sky.length) >> 2;
  let left = -1, right = -1;
  for (let x = 0; x < n; x++) {
    const o = x * 4, d = Math.abs(frame[o] - sky[o]) + Math.abs(frame[o + 1] - sky[o + 1]) + Math.abs(frame[o + 2] - sky[o + 2]);
    if (d > threshold) { if (left < 0) left = x; right = x; }
  }
  return left < 0 ? null : { left, right };
}

/** The largest difference (the sum over r, g, b) between `frame` and `sky` over the pixels `from` to `to` px either
 *  side of `cx` (the ring round a disc): 0 when the ring is the sky itself. */
export function ringStray(frame: Uint8ClampedArray, sky: Uint8ClampedArray, cx: number, from: number, to: number): number {
  const n = Math.min(frame.length, sky.length) >> 2;
  let worst = 0;
  for (const side of [-1, 1]) {
    for (let r = Math.ceil(from); r <= to; r++) {
      const x = Math.round(cx + side * r);
      if (x < 0 || x >= n) continue;
      const o = x * 4, d = Math.abs(frame[o] - sky[o]) + Math.abs(frame[o + 1] - sky[o + 1]) + Math.abs(frame[o + 2] - sky[o + 2]);
      if (d > worst) worst = d;
    }
  }
  return worst;
}
