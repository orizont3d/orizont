// The seed of a story made for a point (the instant story of any place): a hash of the point's cell and the template's
// version, so the same point gives the same story on every machine, and a new version of the template gives a new
// draw. The result is what core/story-gen/prng.ts rngOf takes: an integer from 1 to 2^31. FNV-1a, 32 bits (public
// domain, Fowler / Noll / Vo); no clock, no Math.random.

/** The 32-bit FNV-1a hash of a string's UTF-16 code units. */
export function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

/** The seed for a cell key (core/loc-point.ts snapCell().key, or any stable id) and a template version. */
export function seedOf(cell: string, version: number | string): number {
  return (fnv1a(`${cell}|v${version}`) % 2 ** 31) + 1;
}
