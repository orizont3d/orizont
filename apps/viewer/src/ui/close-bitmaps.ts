const isBitmap = (x: unknown): x is ImageBitmap => typeof ImageBitmap !== 'undefined' && x instanceof ImageBitmap;

/** Closes every ImageBitmap in `x` (objects, arrays and maps, a few levels down); returns how many. */
export function closeBitmaps(x: unknown, depth = 4, seen = new Set<unknown>()): number {
  if (!x || typeof x !== 'object' || seen.has(x) || depth < 0) return 0;
  seen.add(x);
  if (isBitmap(x)) { x.close(); return 1; }
  const kids = x instanceof Map ? [...x.values()] : Array.isArray(x) ? x : Object.values(x as Record<string, unknown>);
  return kids.reduce((n: number, k) => n + closeBitmaps(k, depth - 1, seen), 0);
}
