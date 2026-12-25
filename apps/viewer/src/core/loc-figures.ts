// Area figures for the `loc` path ("38% of this area is tree cover"), counted in the browser from the class tiles of
// our own planet PMTiles. PURE: the area's geometry and a tile reader go in; shares, the pixel count, the resolution
// and the source come out, or null. No fetch, no map, no React: the reader is the caller's (app/loc-figures-read.ts
// reads a PMTiles file).
//
// Why the tiles and not the source COGs: the ESA WorldCover COGs send no CORS header, so a browser cannot read them.
// Our tiles are the realistic source, and they are REDUCED: the source is resampled by the most common class
// (`mode`) to the z10 grid (about 153 m a pixel at the equator, 105 m at 46 degrees north). A small patch of a class
// can vanish into its neighbour, so these are shares of dominant-class pixels, not of area on the ground. Every
// figure carries `reducedResolution: true`, the pixel size at the area's latitude, its set and version.
//
// How a share is counted:
//   - the area (a polygon or a multipolygon, lon / lat) is projected to the pixel grid of one zoom: the deepest zoom
//     the set holds whose tiles for the area's box number at most `maxTiles` (never below MIN_ZOOM);
//   - a pixel is in the area when its CENTER is inside (even-odd, half-open on x: the same pixel is never in two
//     neighbouring areas); each pixel counts with its ground area (cos^2 of its latitude), as a web mercator pixel
//     covers less ground away from the equator;
//   - the class of a pixel is read from its exact colour (the legend of the set). A colour not in the legend is not
//     guessed: past 1% of the area the figures are null;
//   - a transparent pixel, and a tile the set does not hold, are `blank`. For land cover blank means no data (open
//     sea: not in the shares); for built-up age it means no built cell (counted as "not built");
//   - the figures are null when the tiles are lossy, when under 95% of the area has data, when the area needs too
//     many tiles, or when a tile cannot be read. Null is never shown as zero.
import { readPng } from './loc-png';

export type TileBytes = Uint8Array | 'empty' | null;
/** `Uint8Array`: the tile. `'empty'`: the set covers this tile and holds nothing in it. `null`: outside the set, or not read. */
export type TileReader = (z: number, x: number, y: number) => Promise<TileBytes> | TileBytes;

export type Ring = [number, number][];
export type AreaGeometry = { type: 'Polygon'; coordinates: Ring[] } | { type: 'MultiPolygon'; coordinates: Ring[][] };

export interface FigureLegend { key: string; rgb: number }
export interface FigureSet {
  id: string;
  /** What each colour of the tiles means. */
  legend: readonly FigureLegend[];
  /** A transparent pixel and a tile the set lacks: `nodata` (left out of the shares) or `none` (counted, as `blank`). */
  blank: 'nodata' | 'none';
}
export interface FigureSource { name: string; citation: string; license: string; version?: string }

export const MIN_ZOOM = 8;
export const MAX_TILES = 16;
export const MIN_COVERAGE = 0.95;
export const MAX_UNKNOWN = 0.01;
export const TILE = 256;
/** The web mercator pixel at the equator, z0 (m). */
export const EQUATOR_M = 40075016.686 / TILE;

export type FiguresWhy = 'no-geometry' | 'too-large' | 'no-pixels' | 'lossy' | 'unsupported' | 'unreadable' | 'no-data' | 'partial' | 'legend-mismatch';

export interface LocFigures {
  set: string;
  source: FigureSource;
  /** Percent of the measured area (0-100, one decimal), per legend key (and `blank` for a `none` set); only keys present. */
  shares: Record<string, number>;
  /** The pixel count per key behind the shares (raw, not weighted). */
  counts: Record<string, number>;
  /** Pixels whose center is in the area; of them `measured` carry data. */
  pixels: number;
  measured: number;
  /** measured / pixels, by ground area (0-1). */
  coverage: number;
  zoom: number;
  tiles: number;
  /** Ground size of one pixel at the area's center latitude, meters (rounded). */
  pixelM: number;
  reducedResolution: true;
}
export type FiguresResult = { figures: LocFigures } | { none: FiguresWhy; detail?: string };

export interface FigureInput {
  geometry: AreaGeometry | null | undefined;
  set: FigureSet;
  read: TileReader;
  source: FigureSource;
  /** The deepest zoom the set holds (the registry's `maxzoom`). */
  maxzoom: number;
  maxTiles?: number;
}

// ---- web mercator pixel space ----
export const worldSize = (z: number) => TILE * 2 ** z;
export function lonLatToWorld(lon: number, lat: number, z: number): [number, number] {
  const n = worldSize(z), s = Math.sin((Math.max(-85.0511287798, Math.min(85.0511287798, lat)) * Math.PI) / 180);
  return [((lon + 180) / 360) * n, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n];
}
export function worldToLonLat(x: number, y: number, z: number): [number, number] {
  const n = worldSize(z);
  return [(x / n) * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI];
}
/** Ground meters of one pixel at a latitude and zoom. */
export const pixelMeters = (lat: number, z: number) => (EQUATOR_M / 2 ** z) * Math.cos((lat * Math.PI) / 180);

const ringsOf = (g: AreaGeometry): Ring[] => (g.type === 'Polygon' ? g.coordinates : g.coordinates.flat());
const finite = (r: Ring) => r.every((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]));

/** The tiles a box needs at a zoom. */
function tileRange(minX: number, minY: number, maxX: number, maxY: number, z: number) {
  const last = 2 ** z - 1;
  const x0 = Math.max(0, Math.floor(minX / TILE)), x1 = Math.min(last, Math.floor(maxX / TILE));
  const y0 = Math.max(0, Math.floor(minY / TILE)), y1 = Math.min(last, Math.floor(maxY / TILE));
  return { x0, x1, y0, y1, n: Math.max(0, x1 - x0 + 1) * Math.max(0, y1 - y0 + 1) };
}

/** Shares of the classes inside an area, or the reason there are none. */
export async function locFiguresOrWhy(input: FigureInput): Promise<FiguresResult> {
  const { geometry, set, read, source } = input;
  if (!geometry || (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon')) return { none: 'no-geometry' };
  const lonLat = ringsOf(geometry).filter((r) => r.length >= 4);
  if (!lonLat.length || !lonLat.every(finite)) return { none: 'no-geometry' };
  const maxTiles = input.maxTiles ?? MAX_TILES;

  // the deepest zoom whose tile count for the box is within the budget
  const lats = lonLat.flat().map((p) => p[1]);
  let zoom = Math.floor(input.maxzoom), box = { minX: 0, minY: 0, maxX: 0, maxY: 0 }, range = tileRange(0, 0, 0, 0, 0);
  for (; zoom >= MIN_ZOOM; zoom--) {
    const pts = lonLat.flat().map((p) => lonLatToWorld(p[0], p[1], zoom));
    box = { minX: Math.min(...pts.map((p) => p[0])), minY: Math.min(...pts.map((p) => p[1])), maxX: Math.max(...pts.map((p) => p[0])), maxY: Math.max(...pts.map((p) => p[1])) };
    range = tileRange(box.minX, box.minY, box.maxX, box.maxY, zoom);
    if (range.n <= maxTiles) break;
  }
  if (zoom < MIN_ZOOM) return { none: 'too-large', detail: `more than ${maxTiles} tiles even at zoom ${MIN_ZOOM}` };

  // the pixel rows of the area: for each row center, the spans of columns whose center is inside (even-odd)
  const rings = lonLat.map((r) => r.map((p) => lonLatToWorld(p[0], p[1], zoom)));
  const rowA = Math.max(range.y0 * TILE, Math.floor(box.minY)), rowB = Math.min((range.y1 + 1) * TILE - 1, Math.ceil(box.maxY));
  const spans = new Map<number, [number, number][]>();
  for (let row = rowA; row <= rowB; row++) {
    const y = row + 0.5, xs: number[] = [];
    for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, yi] = r[i], [xj, yj] = r[j];
      if (yi > y !== yj > y) xs.push(xi + ((y - yi) * (xj - xi)) / (yj - yi));
    }
    xs.sort((a, b) => a - b);
    const out: [number, number][] = [];
    // pixel column c is inside [xa, xb) when xa <= c + 0.5 < xb
    for (let k = 0; k + 1 < xs.length; k += 2) { const c0 = Math.ceil(xs[k] - 0.5), c1 = Math.ceil(xs[k + 1] - 0.5) - 1; if (c1 >= c0) out.push([c0, c1]); }
    if (out.length) spans.set(row, out);
  }
  if (!spans.size) return { none: 'no-pixels' };

  const byRgb = new Map(set.legend.map((l) => [l.rgb, l.key] as const));
  const counts: Record<string, number> = {}, weights: Record<string, number> = {};
  let pixels = 0, weightAll = 0, unknownW = 0;
  const pixelWeight = (row: number) => { const [, lat] = worldToLonLat(0, row + 0.5, zoom); const c = Math.cos((lat * Math.PI) / 180); return c * c; };
  for (let ty = range.y0; ty <= range.y1; ty++) {
    for (let tx = range.x0; tx <= range.x1; tx++) {
      let bytes: TileBytes;
      try { bytes = await read(zoom, tx, ty); } catch (e) { return { none: 'unreadable', detail: e instanceof Error ? e.message : String(e) }; }
      let key: Int32Array | null = null;
      if (bytes instanceof Uint8Array) {
        const png = readPng(bytes, TILE);
        if (!png.ok) return { none: png.why === 'lossy' || png.why === 'soft-alpha' ? 'lossy' : png.why === 'unsupported' ? 'unsupported' : 'unreadable', detail: `${png.why}: ${png.detail}` };
        key = png.pixels.key;
      }
      for (let row = Math.max(rowA, ty * TILE); row <= Math.min(rowB, ty * TILE + TILE - 1); row++) {
        const sp = spans.get(row);
        if (!sp) continue;
        const w = pixelWeight(row), r = row - ty * TILE;
        for (const [c0, c1] of sp) {
          for (let c = Math.max(c0, tx * TILE); c <= Math.min(c1, tx * TILE + TILE - 1); c++) {
            pixels++; weightAll += w;
            if (bytes === null) continue;   // not read: no data, whatever the set's blank means
            const rgb = key ? key[r * TILE + (c - tx * TILE)] : -1;
            if (rgb === -1) { if (set.blank === 'none') { counts.blank = (counts.blank ?? 0) + 1; weights.blank = (weights.blank ?? 0) + w; } continue; }
            const k = byRgb.get(rgb);
            if (k === undefined) { unknownW += w; continue; }
            counts[k] = (counts[k] ?? 0) + 1; weights[k] = (weights[k] ?? 0) + w;
          }
        }
      }
    }
  }
  if (!pixels || weightAll <= 0) return { none: 'no-pixels' };
  if (unknownW / weightAll > MAX_UNKNOWN) return { none: 'legend-mismatch', detail: `${((100 * unknownW) / weightAll).toFixed(1)}% of the area has a colour the legend of ${set.id} does not hold` };
  const weightMeasured = Object.values(weights).reduce((a, b) => a + b, 0);
  const coverage = Math.min(1, weightMeasured / weightAll);
  if (weightMeasured <= 0) return { none: 'no-data' };
  if (coverage < MIN_COVERAGE) return { none: 'partial', detail: `${(coverage * 100).toFixed(1)}% of the area has data` };
  const shares: Record<string, number> = {};
  for (const [k, w] of Object.entries(weights)) shares[k] = Math.round((1000 * w) / weightMeasured) / 10;
  const measured = Object.values(counts).reduce((a, b) => a + b, 0);
  const lat = (Math.min(...lats) + Math.max(...lats)) / 2;
  return { figures: { set: set.id, source, shares, counts, pixels, measured, coverage, zoom, tiles: range.n, pixelM: Math.round(pixelMeters(lat, zoom)), reducedResolution: true } };
}

/** The figures, or null (null over wrong). `locFiguresOrWhy` says why. */
export async function locFigures(input: FigureInput): Promise<LocFigures | null> {
  const r = await locFiguresOrWhy(input);
  return 'figures' in r ? r.figures : null;
}

// ---- the legends of the two raster sets ----
// The colours are the ones pipeline/planet_tiles.py paints (WorldCover: pipeline/sources/landcover_esa.py CLASSES;
// built-up age: EPOCH_COLOURS); a test reads both files and fails when a colour drifts.
const hex = (s: string) => parseInt(s.slice(1), 16);
export const WORLDCOVER_CLASSES = [
  ['tree', 10, '#006400'], ['shrub', 20, '#ffbb22'], ['grass', 30, '#ffff4c'], ['crop', 40, '#f096ff'], ['built', 50, '#fa0000'],
  ['bare', 60, '#b4b4b4'], ['snow', 70, '#f0f0f0'], ['water', 80, '#0064c8'], ['wetland', 90, '#0096a0'], ['mangrove', 95, '#00cf75'], ['moss', 100, '#fae6a0'],
] as const;
export const WORLDCOVER_SET: FigureSet = { id: 'esa-worldcover', blank: 'nodata', legend: WORLDCOVER_CLASSES.map(([key, , c]) => ({ key, rgb: hex(c) })) };

/** GHS-AGE codes 1-10 are the epochs 1975 to 2020 (pipeline/sources/growth_ghsl.py EPOCHS); the key is `y<year>`. */
export const GHSL_EPOCHS = [
  [1, 1975, '#3b0f70'], [2, 1980, '#51127c'], [3, 1985, '#6a1c81'], [4, 1990, '#832681'], [5, 1995, '#9c2e7f'],
  [6, 2000, '#b73779'], [7, 2005, '#d0416f'], [8, 2010, '#e75263'], [9, 2015, '#f4695c'], [10, 2020, '#fb8861'],
] as const;
export const GHSL_SET: FigureSet = { id: 'ghsl-age', blank: 'none', legend: GHSL_EPOCHS.map(([, y, c]) => ({ key: `y${y}`, rgb: hex(c) })) };
export const WORLDCOVER_KEYS: readonly string[] = WORLDCOVER_CLASSES.map((c) => c[0]);

/** The built-up figures from the epoch shares: the share of the area that is built, and the epoch by which half of the
 *  built ground was there. null when no built cell is in the area. */
export function builtFigures(f: LocFigures): { built_pct: number; half_year: number | null; by_epoch: Record<string, number> } {
  const by_epoch: Record<string, number> = {};
  let built = 0;
  for (const [, y] of GHSL_EPOCHS) { const s = f.shares[`y${y}`] ?? 0; if (s > 0) by_epoch[`y${y}_pct`] = s; built += s; }
  let half: number | null = null, acc = 0;
  if (built > 0) for (const [, y] of GHSL_EPOCHS) { acc += f.shares[`y${y}`] ?? 0; if (acc >= built / 2) { half = y; break; } }
  // the epoch shares are rounded one by one: with the blank share known, the built share is its complement
  const built_pct = f.shares.blank !== undefined ? Math.round((100 - f.shares.blank) * 10) / 10 : Math.min(100, Math.round(built * 10) / 10);
  return { built_pct, half_year: half, by_epoch };
}
