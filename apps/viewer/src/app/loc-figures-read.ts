// The reader of the area figures (core/loc-figures.ts): the class tiles of a raster PMTiles file of the planet sets,
// read by HTTP range requests from the data host (static files, no server of ours). One lazy chunk with the `loc`
// path (it is imported by app/loc-view.tsx only); the first screen does not load it.
//
// Nothing is asked of a layer that is not served: `locFiguresFor` reads only the resolutions of the cascade that
// resolved to a raster PMTiles file (`kind: 'pmtiles-raster'`), and today every planet set is `served: false`, so no
// request leaves the browser. The data host must allow range requests and CORS for the app's origin.
import { PMTiles } from 'pmtiles';
import { locFiguresOrWhy, GHSL_SET, WORLDCOVER_SET, type AreaGeometry, type FigureSet, type FiguresResult, type TileBytes, type TileReader } from '../core/loc-figures';
import type { LocPlace } from '../core/loc-place';

/** The two figure layers and the legend of each. A layer's set must be a raster PMTiles file painted by planet_tiles.py. */
export const FIGURE_LAYERS: Record<'landcover' | 'growth', FigureSet> = { landcover: WORLDCOVER_SET, growth: GHSL_SET };

/** What the reader needs of a PMTiles file (the `pmtiles` package's class fits it; a test stands in for it). */
export interface TileArchive {
  getHeader(): Promise<{ minZoom: number; maxZoom: number; minLon: number; minLat: number; maxLon: number; maxLat: number }>;
  getZxy(z: number, x: number, y: number): Promise<{ data: ArrayBuffer } | undefined>;
}
export type OpenArchive = (url: string) => TileArchive;
const openPmtiles: OpenArchive = (url) => new PMTiles(url) as unknown as TileArchive;

const lon2x = (lon: number, z: number) => Math.floor(((lon + 180) / 360) * 2 ** z);
const lat2y = (lat: number, z: number) => { const s = Math.sin((lat * Math.PI) / 180); return Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** z); };

/** A tile reader over one archive: null outside its zooms and its box, 'empty' for a tile it holds none of. */
export async function archiveReader(a: TileArchive): Promise<{ read: TileReader; maxzoom: number }> {
  const h = await a.getHeader();
  const read = async (z: number, x: number, y: number): Promise<TileBytes> => {
    if (z < h.minZoom || z > h.maxZoom) return null;
    if (x < lon2x(h.minLon, z) || x > lon2x(h.maxLon, z) || y < lat2y(h.maxLat, z) || y > lat2y(h.minLat, z)) return null;
    const t = await a.getZxy(z, x, y);
    return t ? new Uint8Array(t.data) : 'empty';
  };
  return { read, maxzoom: h.maxZoom };
}

export const FIGURES_TIMEOUT_MS = 8000;

/** The figures of a point's area for the layers that are served as raster PMTiles; a layer that is not is left out of
 *  the result (`undefined`: not tried), one that was tried and has no honest figure is `{ none }`. Never throws. */
export async function locFiguresFor(lp: LocPlace, open: OpenArchive = openPmtiles, timeoutMs = FIGURES_TIMEOUT_MS): Promise<Partial<Record<'landcover' | 'growth', FiguresResult>>> {
  const out: Partial<Record<'landcover' | 'growth', FiguresResult>> = {};
  const geometry = lp.boundary.geometry as AreaGeometry;
  await Promise.all((Object.keys(FIGURE_LAYERS) as (keyof typeof FIGURE_LAYERS)[]).map(async (layer) => {
    const r = lp.layers.find((x) => x.layer === layer);
    if (!r || r.source !== 'planet' || r.kind !== 'pmtiles-raster') return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<FiguresResult>((res) => { timer = setTimeout(() => res({ none: 'unreadable', detail: 'timed out' }), timeoutMs); });
    const work = (async (): Promise<FiguresResult> => {
      try {
        const { read, maxzoom } = await archiveReader(open(r.url));
        return await locFiguresOrWhy({ geometry, set: FIGURE_LAYERS[layer], read, maxzoom: Math.min(maxzoom, r.maxzoom),
          source: { name: r.name, citation: r.citation, license: r.license, ...(r.version ? { version: r.version } : {}) } });
      } catch (e) { return { none: 'unreadable', detail: e instanceof Error ? e.message : String(e) }; }
    })();
    out[layer] = await Promise.race([work, late]);
    clearTimeout(timer);
  }));
  return out;
}
