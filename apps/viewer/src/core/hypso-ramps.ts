// Classic hypsometric tints as named ramps: `fx.hypso.ramp` takes a scheme's name as well as a list of colours. Two
// schemes, both lighter with height, so they read the same with a colour vision deficiency and in grey (the atlas
// ramp that runs green, yellow, dark brown, white is not: its brown is darker than its yellow, and its green and
// brown fall together for a red-green deficiency).
//
// The principles are cited, the colour values are our own (set in OKLCH with even lightness steps; hypso-ramps.test.ts
// holds the lightness order, the steps and the distances under protanopia, deuteranopia and tritanopia):
// - 'higher-lighter': E. Imhof, Cartographic Relief Presentation (de Gruyter 1982; ESRI Press 2007), chapter 13: the
//   scale built on aerial perspective, "the higher, the lighter", from a grey blue-green in the valleys to a warm
//   white on the heights; it carries a hillshade well because the tint never darkens the lit slopes.
// - 'humid': T. Patterson and B. Jenny, "The Development and Rationale of Cross-blended Hypsometric Tints",
//   Cartographic Perspectives 69 (2011): tints that suggest the land cover of the climate rather than height alone;
//   theirs blend several regional ramps over the world, here only the humid one that fits Cluj (green lowlands, tan
//   uplands, a light grey top), with the lightness made to rise all the way.
// Neither is a reading of height in metres by itself: the altitude bar (ui/AltitudeBar.tsx) gives the numbers.

export const HYPSO_SCHEMES: Record<string, { ramp: string[]; after: string }> = {
  'higher-lighter': {
    ramp: ['#4b726c', '#5f8a72', '#81a071', '#adb276', '#cfc595', '#e7dcbf', '#f8f5ec'],
    after: 'Imhof, Cartographic Relief Presentation (1982), ch. 13',
  },
  humid: {
    ramp: ['#407750', '#5e8d53', '#88a05d', '#b3af78', '#d5c1a0', '#e8d9cc', '#f8f5ef'],
    after: 'Patterson and Jenny, Cartographic Perspectives 69 (2011)',
  },
};

/** The scheme's ramp, low to high; null when the name is not a scheme. */
export function schemeRamp(name: string): string[] | null {
  return HYPSO_SCHEMES[name.trim()]?.ramp ?? null;
}

/** sRGB 0..255 to linear 0..1 (a vertex colour is linear). */
const toLinear = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };

/** The model's ground coloured by height (fx.diorama.texture 'hypso'): for each height of the grid the ramp's colour
 *  between `min` and `max` (clamped; `gamma` as the map's tint), as linear RGB triples for a vertex colour attribute.
 *  A height that is not a number takes the lowest colour. `colourAt` is passed in (core/hypso.ts) to keep one ramp
 *  reading for the map, the bar and the model. */
export function hypsoVertexColours(grid: ArrayLike<number>, min: number, max: number, ramp: string[], colourAt: (ramp: string[], t: number) => string, gamma = 1): Float32Array {
  const out = new Float32Array(grid.length * 3);
  const span = max - min > 0 ? max - min : 1;
  // 256 colours along the ramp once, not one parse per vertex (a model has a million of them).
  const lut = new Float32Array(256 * 3);
  for (let k = 0; k < 256; k++) {
    const hex = colourAt(ramp, Math.pow(k / 255, 1 / Math.max(0.1, gamma)));
    lut[k * 3] = toLinear(parseInt(hex.slice(1, 3), 16)); lut[k * 3 + 1] = toLinear(parseInt(hex.slice(3, 5), 16)); lut[k * 3 + 2] = toLinear(parseInt(hex.slice(5, 7), 16));
  }
  for (let i = 0; i < grid.length; i++) {
    const v = grid[i], t = Number.isFinite(v) ? Math.max(0, Math.min(1, (v - min) / span)) : 0, k = Math.round(t * 255) * 3;
    out[i * 3] = lut[k]; out[i * 3 + 1] = lut[k + 1]; out[i * 3 + 2] = lut[k + 2];
  }
  return out;
}
