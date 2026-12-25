//  On the map (core/coverage-tiles.ts): the `odclip://` protocol for a place source of kind `raster-clip` (an XYZ
// template or a WMS layer, with an optional coverage polygon). A tile wholly outside the coverage is never requested (an
// empty tile), a tile across its edge is cut along it, the no-data white is made transparent on the edge tiles. The
// coverage GeoJSON is read once, on the first tile; if it cannot be read the tiles come as served (counted as an error).
// Counts per source on `coverageStats` (requests, skipped, clipped, keyed, errors), for the lab page and the bench.
import type { AddProtocolAction } from 'maplibre-gl';
import { keyOutWhite, lonLatToTilePx, ringsOf, tileWhere, wmsUrl, xyzUrl, type Ring } from '../core/coverage-tiles';

export interface ClipDef {
  /** An XYZ template, or a WMS base URL when `wms` names the layer. */
  url: string;
  wms?: string;
  /** The tile size asked from a WMS (256 or 512). */
  size: number;
  /** The coverage polygon's GeoJSON URL; none = no cut, only the white keyed (when `keyWhite`). */
  coverage?: string;
  /** The server fills its no-data with white: made transparent on the edge tiles (and every tile without a coverage). */
  keyWhite?: boolean;
}

export const PROTOCOL = 'odclip';
export const clipTiles = (key: string) => `${PROTOCOL}://${encodeURIComponent(key)}/{z}/{x}/{y}`;

interface Counts { requests: number; skipped: number; clipped: number; keyed: number; errors: number }
const defs = new Map<string, ClipDef & { rings?: Promise<Ring[] | null> }>();
export const coverageStats = new Map<string, Counts>();

let empty: Promise<ImageBitmap> | null = null;
const emptyTile = () => (empty ??= createImageBitmap(new ImageData(1, 1)));

async function cut(buf: ArrayBuffer, rings: Ring[] | null, z: number, x: number, y: number, key: boolean, st: Counts) {
  const img = await createImageBitmap(new Blob([buf]));
  const c = new OffscreenCanvas(img.width, img.height), g = c.getContext('2d', { willReadFrequently: key })!;
  if (rings) {
    g.beginPath();
    for (const r of rings) r.forEach(([lon, lat], i) => { const [px, py] = lonLatToTilePx(lon, lat, z, x, y, img.width); if (i) g.lineTo(px, py); else g.moveTo(px, py); });
    g.closePath();
    g.clip('evenodd');
  }
  g.drawImage(img, 0, 0);
  img.close();
  if (key) { const d = g.getImageData(0, 0, c.width, c.height); if (keyOutWhite(d.data)) st.keyed++; g.putImageData(d, 0, 0); }
  return createImageBitmap(c);
}

/** Registers a source's definition (once per key). The protocol itself is added by MapView (`clipProtocol`), so this
 *  module imports nothing of MapLibre's at run time (style-layers.ts is also loaded lazily, and a value import here would
 *  split MapLibre out of the entry). */
export function registerClip(key: string, def: ClipDef) {
  if (!defs.has(key)) defs.set(key, { ...def });
  if (!coverageStats.has(key)) coverageStats.set(key, { requests: 0, skipped: 0, clipped: 0, keyed: 0, errors: 0 });
}

/** The `odclip://` handler: `addProtocol(PROTOCOL, clipProtocol)`. */
export const clipProtocol: AddProtocolAction = async (params, abort) => {
  const [k, z, x, y] = params.url.slice(PROTOCOL.length + 3).split('/');
  const key = decodeURIComponent(k), def = defs.get(key), st = coverageStats.get(key);
  if (!def || !st) throw new Error(`odclip: unknown source ${key}`);
  const [zi, xi, yi] = [+z, +x, +y];
  if (def.coverage && !def.rings) def.rings = fetch(def.coverage).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))).then((g) => ringsOf(g)).catch(() => { st.errors++; return null; });
  const rings = def.rings ? await def.rings : null;
  const where = rings?.length ? tileWhere(zi, xi, yi, rings) : 'near';
  if (where === 'outside') { st.skipped++; return { data: await emptyTile() }; }
  const edge = where !== 'inside';
  const url = def.wms ? wmsUrl(def.url, def.wms, zi, xi, yi, def.size, edge && !!rings) : xyzUrl(def.url, zi, xi, yi);
  st.requests++;
  let buf: ArrayBuffer;
  try {
    const res = await fetch(url, { signal: abort.signal });
    if (!res.ok) throw new Error(`${res.status} ${key} ${z}/${x}/${y}`);
    buf = await res.arrayBuffer();
  } catch (err) { if ((err as Error).name !== 'AbortError') st.errors++; throw err; }
  // The polygon cuts every tile across it; a WMS edge tile comes as a transparent PNG (the server's own no-data already
  // transparent), so only an XYZ edge tile (or any tile without a coverage) has its white keyed.
  const clipHere = where === 'partial' && !!rings;
  const keyHere = edge && !!def.keyWhite && !(def.wms && rings);
  if (!clipHere && !keyHere) return { data: buf };
  if (clipHere) st.clipped++;
  return { data: await cut(buf, clipHere ? rings : null, zi, xi, yi, keyHere, st) };
};
