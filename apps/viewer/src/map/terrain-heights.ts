// The terrain's heights round a point, read from the place's own Terrarium tiles: the tiles covering a square of
// `km` round it at a zoom of ~150 m pixels, decoded once, and a lookup by lng / lat.
import { lngLatToTile, terrarium } from '../core/viewshed';

export async function terrainHeights(template: string, tileSize: number, lng: number, lat: number, km: number, maxzoom = 15, zoom?: number): Promise<(lng: number, lat: number) => number | null> {
  // 256 px tiles at zoom 10 or 512 px at zoom 9: ~150 m at 46 N, the 40 km horizon in a few dozen tiles.
  // `zoom` asks for a finer read (the voxel board: zoom 13, ~13 m pixels over one city).
  const z = Math.min(maxzoom, zoom ?? (tileSize >= 512 ? 9 : 10));
  const dLng = km / (111.32 * Math.cos((lat * Math.PI) / 180)), dLat = km / 110.54;
  const a = lngLatToTile(lng - dLng, lat + dLat, z), b = lngLatToTile(lng + dLng, lat - dLat, z);
  const tiles = new Map<string, { w: number; h: Float32Array }>();
  const jobs: Promise<void>[] = [];
  for (let x = Math.floor(a.x); x <= Math.floor(b.x); x++) for (let y = Math.floor(a.y); y <= Math.floor(b.y); y++) {
    jobs.push((async () => {
      try {
        const r = await fetch(template.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y)));
        if (!r.ok) return;
        // No colour management and no premultiplication: the bytes are heights, not colours.
        const bmp = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
        const c = new OffscreenCanvas(bmp.width, bmp.height), g = c.getContext('2d', { willReadFrequently: true })!;
        g.drawImage(bmp, 0, 0);
        const px = g.getImageData(0, 0, bmp.width, bmp.height).data, h = new Float32Array(bmp.width * bmp.height);
        for (let i = 0; i < h.length; i++) h[i] = terrarium(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
        tiles.set(`${x}/${y}`, { w: bmp.width, h });
      } catch { /* a missing tile leaves a gap the horizon skips */ }
    })());
  }
  await Promise.all(jobs);
  const n = 2 ** z;
  return (ln, la) => {
    const fx = ((ln + 180) / 360) * n, fy = ((1 - Math.asinh(Math.tan((la * Math.PI) / 180)) / Math.PI) / 2) * n;
    const t = tiles.get(`${Math.floor(fx)}/${Math.floor(fy)}`);
    if (!t) return null;
    const px = Math.min(t.w - 1, Math.floor((fx % 1) * t.w)), py = Math.min(t.w - 1, Math.floor((fy % 1) * t.w));
    return t.h[py * t.w + px];
  };
}
