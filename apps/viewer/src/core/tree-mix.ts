// A colour mix for the low-poly round trees, e.g. mostly green with some orange, red and
// yellow crowns. A look, not the species or the season: each tree takes one colour of the list by a hash of its own
// coordinates, so the same tree keeps its colour at every zoom and render. Pure.

export interface CrownShare { color: string; share: number }

/** "#3f8f3a:0.7, #e08a2a:0.1, #c9452b" -> the colours with their shares, normalised to 1 (a colour without a share
 *  counts 1; anything that is not #rrggbb, or a share that is not above 0, is dropped). Empty = no mix. */
export function parseCrownMix(text: string): CrownShare[] {
  const out: CrownShare[] = [];
  for (const part of text.split(',')) {
    const [c, s] = part.trim().split(':').map((x) => x.trim());
    if (!/^#[0-9a-fA-F]{6}$/.test(c ?? '')) continue;
    const share = s === undefined || s === '' ? 1 : Number(s);
    if (Number.isFinite(share) && share > 0) out.push({ color: c.toLowerCase(), share });
  }
  const sum = out.reduce((a, x) => a + x.share, 0);
  return out.map((x) => ({ color: x.color, share: x.share / sum }));
}

/** A tree's own 0..1 from its coordinates (rounded to ~0.1 m, so the same point from two tiles agrees). */
export function treeRand(lng: number, lat: number): number {
  let h = 2166136261;
  for (const v of [Math.round(lng * 1e6), Math.round(lat * 1e6)]) { h ^= v | 0; h = Math.imul(h, 16777619); h ^= h >>> 13; h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 100000) / 100000;
}

/** The crown's colour for a 0..1 lot: the mix's colours in order by their shares; null when there is no mix. */
export function crownColour(mix: CrownShare[], rand: number): string | null {
  if (!mix.length) return null;
  let acc = 0;
  for (const m of mix) { acc += m.share; if (rand < acc) return m.color; }
  return mix[mix.length - 1].color;
}
