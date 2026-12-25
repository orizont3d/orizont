// SPDX-License-Identifier: Apache-2.0
// The relief from an own PMTiles archive (terrarium, 512 px tiles) where it holds data, the open terrain tiles
// elsewhere. Each 256 px tile the map asks for is one exact quarter of the archive's tile a zoom up (no resampling),
// so the archive's last zoom gives the map one more. Set from the build (TERRAIN_PMTILES); off when not given.
import { addProtocol } from 'maplibre-gl';
import { PMTiles } from 'pmtiles';

const OPEN = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';

export function useOwnDem(archive: string | undefined) {
  if (!archive) return;
  const pm = new PMTiles(archive);
  let maxz = 12;
  pm.getHeader().then((h) => { maxz = h.maxZoom; }).catch(() => {});
  const nativeFetch = globalThis.fetch.bind(globalThis);
  const open = (z: number, x: number, y: number, signal?: AbortSignal) =>
    nativeFetch(OPEN.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y)), { signal }).then((r) => {
      if (!r.ok) throw new Error(`terrain tile ${z}/${x}/${y}: ${r.status}`);
      return r.arrayBuffer();
    });
  // one 256 px tile from the archive (a quarter of its tile a zoom up), or null where it holds none
  const own = async (z: number, x: number, y: number, signal?: AbortSignal): Promise<ArrayBuffer | null> => {
    if (z < 1 || z - 1 > maxz) return null;
    const t = await pm.getZxy(z - 1, x >> 1, y >> 1, signal).catch(() => undefined);
    if (!t?.data) return null;
    const bmp = await createImageBitmap(new Blob([t.data]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const half = bmp.width / 2;
    const c = new OffscreenCanvas(half, half), g = c.getContext('2d')!;
    g.imageSmoothingEnabled = false;
    g.drawImage(bmp, (x & 1) * half, (y & 1) * half, half, half, 0, 0, half, half);
    bmp.close();
    return (await c.convertToBlob({ type: 'image/png' })).arrayBuffer();
  };
  addProtocol('owndem', async (params, abort) => {
    const [z, x, y] = params.url.replace('owndem://', '').split('/').map(Number);
    return { data: (await own(z, x, y, abort.signal)) ?? (await open(z, x, y, abort.signal)) };
  });
  // the page's own readers of the open tiles (heights, sight lines) get the archive's tiles too
  const TILE = /^https:\/\/s3\.amazonaws\.com\/elevation-tiles-prod\/terrarium\/(\d+)\/(\d+)\/(\d+)\.png$/;
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const m = TILE.exec(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    if (m) { const d = await own(+m[1], +m[2], +m[3], init?.signal ?? undefined); if (d) return new Response(d, { headers: { 'Content-Type': 'image/png' } }); }
    return nativeFetch(input, init);
  };
  (globalThis as { __ownDem?: (u: string) => string }).__ownDem = (u) => (u === OPEN ? 'owndem://{z}/{x}/{y}' : u);
}
