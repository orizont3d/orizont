/// <reference lib="webworker" />
// The live viewshed's worker (N9): fetches the terrain tiles around the viewpoint, decodes Terrarium heights, runs the
// sweep and paints the two tones into a PNG the map drapes on its relief. One job at a time; a newer job's result
// replaces an older one's on the main thread by its id.
import { gridFor, hexToRgb, paint, terrarium, TILE_PX, viewshed } from '../core/viewshed';

export interface ViewshedJob {
  id: number;
  lng: number; lat: number;
  /** Eye height above the ground, m. */
  eye: number;
  radiusKm: number;
  maxPx: number;
  /** The Terrarium tile template ({z}/{x}/{y}). */
  tiles: string;
  seen: string; seenOpacity: number;
  unseen: string; unseenOpacity: number;
  refraction: number;
}

export type ViewshedReply =
  | { id: number; ok: true; blob: Blob; corners: [number, number][]; km2: number; share: number; z: number; mpp: number; ground: number; ms: number; missing: number }
  | { id: number; ok: false; error: string };

async function tileHeights(url: string): Promise<ImageBitmap | null> {
  try {
    const r = await fetch(url);
    if (!r.ok) return null;
    // No colour management and no premultiplication: the PNG's bytes are heights, not colours.
    return await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  } catch { return null; }
}

async function run(job: ViewshedJob): Promise<ViewshedReply> {
  const t0 = performance.now();
  const g = gridFor(job.lng, job.lat, job.radiusKm, job.maxPx);
  const canvas = new OffscreenCanvas(g.width, g.height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { id: job.id, ok: false, error: 'no 2d context' };
  const bitmaps = await Promise.all(g.tiles.map((t) => tileHeights(job.tiles.replace('{z}', String(t.z)).replace('{x}', String(t.x)).replace('{y}', String(t.y)))));
  let missing = 0;
  bitmaps.forEach((bm, i) => { if (bm) { ctx.drawImage(bm, g.tiles[i].col * TILE_PX, g.tiles[i].row * TILE_PX); bm.close(); } else missing++; });
  const px = ctx.getImageData(0, 0, g.width, g.height).data;
  const heights = new Float32Array(g.width * g.height);
  for (let i = 0; i < heights.length; i++) heights[i] = px[i * 4 + 3] === 0 ? NaN : terrarium(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
  const r = viewshed(heights, g.width, g.height, g.centre.x, g.centre.y, job.eye, g.mpp, g.rPx, job.refraction);
  const rgba = paint(r.mask, hexToRgb(job.seen), job.seenOpacity, hexToRgb(job.unseen), job.unseenOpacity);
  ctx.putImageData(new ImageData(rgba, g.width, g.height), 0, 0);
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  return { id: job.id, ok: true, blob, corners: g.corners, km2: r.km2, share: r.inside ? r.seen / r.inside : 0, z: g.z, mpp: g.mpp, ground: r.ground, ms: performance.now() - t0, missing };
}

self.onmessage = (e: MessageEvent<ViewshedJob>) => {
  run(e.data).then((reply) => self.postMessage(reply), (err: unknown) => self.postMessage({ id: e.data.id, ok: false, error: String(err) } satisfies ViewshedReply));
};
