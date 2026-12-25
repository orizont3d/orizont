// The H3 figures at a click: the cell that holds a point, and the sums over an area, read in the browser from the two
// H3 PMTiles files of OUR data host (`_global/h3-ccby-v1/planet.pmtiles` CC BY 4.0,
// `_global/h3-odbl-v1/planet.pmtiles` ODbL), with the `pmtiles` library, by `bytes=N-M` ranges only. No server of ours
// computes anything; no public service is asked. Each tile is the payload of core/h3a1.ts.
//
// The library `h3-js` (48 KB gzip) is loaded ONLY when a figure is asked for (a click), never with the first screen.
//
// Requests: a click costs, per file, the header with the root directory (1), a leaf directory (1) and the tile (1): 6 for
// the two files when the cells fall in one z10 tile (they nearly always do: a z10 tile is some 700 km2), 4 where the tile
// does not exist (ocean: the answer comes from the directory, no tile is asked). A second click in the same tile asks
// for nothing (directories and decoded tiles are kept). A cell belongs to the tile of its CENTER, so a click close to a
// tile's edge can need the next tile as well (+1 request per file).
//
// Honest by construction: a column the file does not hold, a tile it does not hold and a value it marks as no-data are
// all `null`, never 0. At resolutions 8 and 9 a cell missing from a tile that exists is an uninhabited cell (the contract
// stores only cells with people, built-up surface or a building): that is 0 people and 0 buildings, and is said so.
import { FetchSource, PMTiles, type Source } from 'pmtiles';
import type * as H3 from 'h3-js';
import { cellToHex, decodeH3A1, findRow, hexToCell, valueAt, z10Tile, type H3Tile } from './h3a1';
import { CELL_KM2, COLUMNS_OF, type H3File, type Values } from './h3-metrics';

export type { H3File };
export const H3_TIMEOUT_MS = 8000;
/** The resolutions read for a click: the small cell, the main cell, and the one that exists for every land cell. */
export const POINT_RES = [9, 8, 7] as const;
/** An area switches to res 7 above this (km2), and to res 6 above the next one. */
export const AREA_RES7_KM2 = 2000;
export const AREA_RES6_KM2 = 20000;
/** An area that needs more z10 tiles than this, or more cells, is not summed in a browser. */
export const MAX_AREA_TILES = 36;
export const MAX_AREA_CELLS = 60000;

export type FileState = 'ok' | 'no-tile' | 'error' | 'off';
export interface H3Files { ccby: string | null; odbl: string | null }
export type OpenSource = (url: string) => Source;
const fetchSource: OpenSource = (url) => new FetchSource(url);

type TileState = { kind: 'tile'; tile: H3Tile } | { kind: 'none' } | { kind: 'error'; message: string };

export interface H3Cell {
  res: number;
  /** H3 index, hex. */
  id: string;
  /** The cell's center. */
  lat: number; lon: number;
  /** Whether each file holds a row for the cell, and the state of the tile it was looked up in. */
  present: Record<H3File, boolean>;
  files: Record<H3File, FileState>;
  /** null = no data (never 0). */
  values: Values;
}

export type PointStatus = 'ok' | 'no-land' | 'unreachable' | 'off';
export interface H3Point {
  status: PointStatus;
  lat: number; lon: number;
  cells: H3Cell[];
  /** The main cell: res 8 when a file holds it, else res 7 (a land cell with nobody living in it), else null. */
  main: H3Cell | null;
  /** The small cell (res 9), when a file holds it. */
  small: H3Cell | null;
  /** The ring of cells round the main cell (its own res), for the list alternative. */
  neighbours: H3Cell[];
  /** Range requests this call made (header, directories and tiles of both files). */
  requests: number;
}

export interface H3Area {
  status: 'ok' | 'too-small' | 'too-large' | 'no-land' | 'unreachable' | 'off';
  res: number;
  areaKm2: number;
  /** Cells whose center is in the area. */
  cells: number;
  /** Of them, the ones a file holds a row for, per file. */
  rows: Record<H3File, number>;
  tiles: number;
  /** z10 tiles that do not exist (no land, or not in data): their cells are left out, not counted as zero. */
  tilesMissing: number;
  /** Sums (counts) and means (shares) over the cells; null = no cell has the value. */
  values: Values;
  /** How many cells the sums and the means rest on, by column. */
  basis: Record<string, number>;
  /** The shares are means over the cells the files hold: at res 8 these are only the inhabited cells. */
  sharesOverInhabitedOnly: boolean;
  requests: number;
}

// ---- geometry helpers (no h3-js) ----
type Ring = [number, number][];
export type AreaGeometry = { type: 'Polygon'; coordinates: Ring[] } | { type: 'MultiPolygon'; coordinates: Ring[][] };
const RAD = Math.PI / 180;
/** Area of a ring on the sphere, km2 (Chamberlain and Duquette's formula, the one geojson-area uses). */
function ringKm2(r: Ring): number {
  let s = 0;
  for (let i = 0; i < r.length - 1; i++) { const [x1, y1] = r[i], [x2, y2] = r[i + 1]; s += (x2 - x1) * RAD * (2 + Math.sin(y1 * RAD) + Math.sin(y2 * RAD)); }
  return Math.abs((s * 6378.137 * 6378.137) / 2);
}
const polygonsOf = (g: AreaGeometry): Ring[][] => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);
export function geometryKm2(g: AreaGeometry): number {
  return polygonsOf(g).reduce((a, p) => a + (p[0] ? ringKm2(p[0]) - p.slice(1).reduce((b, h) => b + ringKm2(h), 0) : 0), 0);
}
/** The resolution an area is summed at: 8, 7 above ~2 000 km2, 6 above ~20 000 km2. */
export const areaRes = (km2: number): 8 | 7 | 6 => (km2 > AREA_RES6_KM2 ? 6 : km2 > AREA_RES7_KM2 ? 7 : 8);

let h3Promise: Promise<typeof H3> | null = null;
/** h3-js, loaded the first time it is asked for (a click): its own chunk, never in the first screen. */
export const loadH3 = (): Promise<typeof H3> => (h3Promise ??= import('h3-js'));

const SUM_COLUMNS = ['pop', 'osm_bld', 'osm_bld_h', 'ov_bld', 'ov_bld_h', 'osm_tree', 'pt_stop', 'pt_line_m', 'road_m', 'poi'] as const;
/** Of the sums, the ones whose absent cell (res 8, 9) is 0 by the contract: a cell is stored when it has people, built-up surface or a building. */
const ZERO_WHEN_ABSENT = new Set<string>(['pop', 'osm_bld', 'osm_bld_h', 'ov_bld', 'ov_bld_h']);
const MEAN_COLUMNS = ['tree', 'green', 'crop', 'built', 'bare', 'water', 'canopy', 'bs_pct'] as const;

export class H3Reader {
  requests = 0;
  private archives = new Map<H3File, PMTiles>();
  private tiles = new Map<string, Promise<TileState>>();
  readonly files: H3Files;
  private open: OpenSource;
  private timeoutMs: number;
  constructor(files: H3Files, open: OpenSource = fetchSource, timeoutMs = H3_TIMEOUT_MS) { this.files = files; this.open = open; this.timeoutMs = timeoutMs; }

  private archive(file: H3File): PMTiles | null {
    const url = this.files[file];
    if (!url) return null;
    let a = this.archives.get(file);
    if (!a) {
      const inner = this.open(url);
      const counted: Source = { getKey: () => inner.getKey(), getBytes: (o, l, s, e) => { this.requests++; return inner.getBytes(o, l, s, e); } };
      a = new PMTiles(counted);
      this.archives.set(file, a);
    }
    return a;
  }

  /** The decoded tile of a file at z10 x y, kept; a tile the file does not hold is `none`; a file or tile that cannot be read is `error`. */
  private tile(file: H3File, x: number, y: number): Promise<TileState> {
    const key = `${file}/${x}/${y}`;
    let p = this.tiles.get(key);
    if (!p) {
      const a = this.archive(file);
      if (!a) return Promise.resolve({ kind: 'error', message: 'file not configured' });
      const signal = typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(this.timeoutMs) : undefined;
      p = (async (): Promise<TileState> => {
        try {
          const r = await a.getZxy(10, x, y, signal);
          return r ? { kind: 'tile', tile: decodeH3A1(new Uint8Array(r.data)) } : { kind: 'none' };
        } catch (e) {
          this.tiles.delete(key);
          return { kind: 'error', message: e instanceof Error ? e.message : String(e) };
        }
      })();
      this.tiles.set(key, p);
      if (this.tiles.size > 96) this.tiles.delete(this.tiles.keys().next().value as string);
    }
    return p;
  }

  private async cellData(h3: typeof H3, id: string, res: number): Promise<H3Cell> {
    const [lat, lon] = h3.cellToLatLng(id);
    const t = z10Tile(lat, lon);
    const big = hexToCell(id);
    const present: Record<H3File, boolean> = { ccby: false, odbl: false };
    const files: Record<H3File, FileState> = { ccby: 'off', odbl: 'off' };
    const values: Values = {};
    for (const f of ['ccby', 'odbl'] as const) for (const c of COLUMNS_OF[f]) values[c] = null;
    await Promise.all((['ccby', 'odbl'] as const).map(async (f) => {
      if (!this.files[f]) return;
      const s = await this.tile(f, t.x, t.y);
      if (s.kind === 'error') { files[f] = 'error'; return; }
      if (s.kind === 'none') { files[f] = 'no-tile'; return; }
      files[f] = 'ok';
      const row = findRow(s.tile, big);
      if (row < 0) return;
      present[f] = true;
      for (const c of COLUMNS_OF[f]) values[c] = valueAt(s.tile, c, row);
    }));
    return { res, id, lat, lon, present, files, values };
  }

  /** The figures of the cells that hold a point (res 9, 8 and 7), and the ring of cells round the main one. */
  async point(lat: number, lon: number, opts: { neighbours?: boolean } = {}): Promise<H3Point> {
    const before = this.requests;
    const empty = (status: PointStatus): H3Point => ({ status, lat, lon, cells: [], main: null, small: null, neighbours: [], requests: this.requests - before });
    if (!this.files.ccby && !this.files.odbl) return empty('off');
    const h3 = await loadH3();
    const cells = await Promise.all(POINT_RES.map((r) => this.cellData(h3, h3.latLngToCell(lat, lon, r), r)));
    const any = (c: H3Cell) => c.present.ccby || c.present.odbl;
    const states = cells.flatMap((c) => [c.files.ccby, c.files.odbl]).filter((s) => s !== 'off');
    if (states.length && states.every((s) => s === 'error')) return empty('unreachable');
    const small = cells.find((c) => c.res === 9 && any(c)) ?? null;
    const main = cells.find((c) => c.res === 8 && any(c)) ?? cells.find((c) => c.res === 7 && any(c)) ?? null;
    if (!main) return { ...empty('no-land'), cells };
    let neighbours: H3Cell[] = [];
    if (opts.neighbours !== false) {
      const ring = h3.gridDisk(main.id, 1).filter((id) => id !== main.id);
      neighbours = await Promise.all(ring.map((id) => this.cellData(h3, id, main.res)));
    }
    return { status: 'ok', lat, lon, cells, main, small, neighbours, requests: this.requests - before };
  }

  /** The sums and means over the cells whose center is in an area (a polygon or a multipolygon, lon / lat). */
  async area(geometry: AreaGeometry): Promise<H3Area> {
    const before = this.requests;
    const km2 = geometryKm2(geometry);
    const res = areaRes(km2);
    const out = (status: H3Area['status'], extra: Partial<H3Area> = {}): H3Area => ({ status, res, areaKm2: km2, cells: 0, rows: { ccby: 0, odbl: 0 }, tiles: 0, tilesMissing: 0, values: {}, basis: {}, sharesOverInhabitedOnly: res >= 8, requests: this.requests - before, ...extra });
    if (!this.files.ccby && !this.files.odbl) return out('off');
    const h3 = await loadH3();
    // A polygon cut by tile edges arrives in parts that overlap by the tile's buffer: the same cell is counted once.
    const cellSet = new Set<string>();
    for (const poly of polygonsOf(geometry)) {
      if (!poly[0] || poly[0].length < 4) continue;
      try { for (const id of h3.polygonToCells(poly, res, true)) cellSet.add(id); } catch { /* a degenerate part has no cells */ }
      if (cellSet.size > MAX_AREA_CELLS) return out('too-large', { cells: cellSet.size });
    }
    if (!cellSet.size) return out('too-small');
    const byTile = new Map<string, { x: number; y: number; ids: bigint[] }>();
    for (const id of cellSet) {
      const [la, lo] = h3.cellToLatLng(id);
      const t = z10Tile(la, lo);
      const k = `${t.x}/${t.y}`;
      let e = byTile.get(k);
      if (!e) byTile.set(k, (e = { x: t.x, y: t.y, ids: [] }));
      e.ids.push(hexToCell(id));
    }
    if (byTile.size > MAX_AREA_TILES) return out('too-large', { cells: cellSet.size, tiles: byTile.size });

    const sums: Record<string, { sum: number; n: number }> = {};
    const add = (c: string, v: number | null, w = 1) => { if (v === null) return; const s = (sums[c] ??= { sum: 0, n: 0 }); s.sum += v * w; s.n += w; };
    const rows: Record<H3File, number> = { ccby: 0, odbl: 0 };
    let missing = 0, errors = 0, read = 0;
    const entries = [...byTile.values()];
    // the cells of a tile that exists but are not in it (res 8, 9): nobody lives there and no building stands there
    const zeroCols = ZERO_WHEN_ABSENT;
    for (let i = 0; i < entries.length; i += 6) {
      await Promise.all(entries.slice(i, i + 6).map(async (e) => {
        const st = await Promise.all((['ccby', 'odbl'] as const).map(async (f) => [f, this.files[f] ? await this.tile(f, e.x, e.y) : null] as const));
        if (st.every(([, s]) => !s || s.kind === 'none')) { missing++; return; }
        if (st.some(([, s]) => s && s.kind === 'error')) errors++;
        read++;
        for (const [f, s] of st) {
          if (!s || s.kind !== 'tile') continue;
          for (const id of e.ids) {
            const row = findRow(s.tile, id);
            if (row < 0) { if (res >= 8) for (const c of COLUMNS_OF[f]) if (zeroCols.has(c)) add(c, 0); continue; }
            rows[f]++;
            for (const c of COLUMNS_OF[f]) {
              const v = valueAt(s.tile, c, row);
              if (c === 'bh_dm' || c === 'age_med') continue;
              add(c, v);
            }
          }
        }
      }));
    }
    if (!read || errors === entries.length) return out(errors ? 'unreachable' : 'no-land', { cells: cellSet.size, tiles: entries.length, tilesMissing: missing });
    const values: Values = {}, basis: Record<string, number> = {};
    for (const c of SUM_COLUMNS) { const s = sums[c]; values[c] = s ? s.sum : null; basis[c] = s ? s.n : 0; }
    for (const c of MEAN_COLUMNS) { const s = sums[c]; values[c] = s && s.n ? Math.round((s.sum / s.n) * 10) / 10 : null; basis[c] = s ? s.n : 0; }
    // heights and the median epoch need the rows again (weights, medians): a second pass over the kept tiles, no request
    const bh = { num: 0, den: 0 }; const epochs: number[] = [];
    for (const e of entries) for (const f of ['ccby'] as const) {
      const s = this.files[f] ? await this.tile(f, e.x, e.y) : null;
      if (!s || s.kind !== 'tile') continue;
      for (const id of e.ids) {
        const row = findRow(s.tile, id);
        if (row < 0) continue;
        const h = valueAt(s.tile, 'bh_dm', row), b = valueAt(s.tile, 'bs_pct', row), a = valueAt(s.tile, 'age_med', row);
        if (h !== null && b !== null && b > 0) { bh.num += h * b; bh.den += b; }
        if (a !== null && a > 0) epochs.push(a);
      }
    }
    values.bh_dm = bh.den ? Math.round(bh.num / bh.den) : null; basis.bh_dm = bh.den ? 1 : 0;
    epochs.sort((x, y) => x - y);
    values.age_med = epochs.length ? epochs[Math.floor((epochs.length - 1) / 2)] : null; basis.age_med = epochs.length;
    return out('ok', { cells: cellSet.size, rows, tiles: entries.length, tilesMissing: missing, values, basis });
  }
}

/** The cell id of a point at a resolution, hex (h3-js is loaded for it). */
export async function cellOf(lat: number, lon: number, res: number): Promise<string> { return (await loadH3()).latLngToCell(lat, lon, res); }
/** The outline of a cell as a closed GeoJSON ring (lon, lat), for the map. */
export async function cellRing(id: string): Promise<[number, number][]> {
  const ring = (await loadH3()).cellToBoundary(id, true) as [number, number][];
  return [...ring, ring[0]];
}
export { cellToHex, CELL_KM2 };
