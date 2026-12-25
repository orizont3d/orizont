// The relief recipe's terrain tile (N10): one real Terrarium tile of the place, for the inspector's strip and the clip's
// cartouche; and the three pictures (heights, + colour, + hillshade) as canvases.
import type { Place, Theme } from '../core/types';

/** One Terrarium tile (z12) around the place's centre as heights, or null without a terrain source / network. */
export async function loadTile(place: Place): Promise<{ heights: Float32Array; w: number; h: number; mpp: number } | null> {
  const src = place.sources.terrain;
  if (!src || src.kind !== 'raster-dem') return null;
  const { lngLatToTile, metresPerPixel, terrarium } = await import('../core/viewshed');
  const z = 12;
  const t = lngLatToTile(place.center[0], place.center[1], z);
  const url = src.url.replace('{z}', String(z)).replace('{x}', String(Math.floor(t.x))).replace('{y}', String(Math.floor(t.y)));
  try {
    const r = await fetch(url);
    if (!r.ok) return null;
    const bm = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(bm, 0, 0); bm.close();
    const px = ctx.getImageData(0, 0, c.width, c.height).data;
    const heights = new Float32Array(c.width * c.height);
    for (let i = 0; i < heights.length; i++) heights[i] = terrarium(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
    return { heights, w: c.width, h: c.height, mpp: metresPerPixel(place.center[1], z) };
  } catch { return null; }
}

/** The recipe's look in a theme: its ramp, and the hillshade's colours as on the map. */
export function recipeLook(theme: Theme) {
  const dark = theme.mode === 'dark';
  return { ramp: theme.palette.ramp, shadow: dark ? '#000000' : '#5b6170', highlight: dark ? '#3a4356' : '#ffffff', strength: dark ? 0.55 : 0.5 };
}

/** The three pictures of the place's tile for the clip (null without terrain or network). */
export async function recipeCanvases(place: Place, theme: Theme, sun: { azimuth: number; altitude: number }, exaggeration = 1): Promise<OffscreenCanvas[] | null> {
  const tl = await loadTile(place);
  if (!tl) return null;
  const { reliefSteps } = await import('../core/relief-recipe');
  return reliefSteps(tl.heights, tl.w, tl.h, tl.mpp, recipeLook(theme), sun, exaggeration).map((buf) => {
    const c = new OffscreenCanvas(tl.w, tl.h);
    c.getContext('2d')?.putImageData(new ImageData(buf, tl.w, tl.h), 0, 0);
    return c;
  });
}
