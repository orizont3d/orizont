// H3A1: the payload of one tile of the two H3 PMTiles files (`_global/h3-ccby-v1/planet.pmtiles`, `_global/h3-odbl-v1/planet.pmtiles`),
// the contract between the build (pipeline/h3_aggregates.py) and the browser reader (core/h3-figures.ts). PURE: bytes in, rows out.
// No h3-js here (the 48 KB library is loaded only on a click, by the reader); a cell id is a BigInt or its hex string.
//
// Layout of a tile, AFTER the PMTiles layer has undone the tile compression (gzip), little endian:
//   magic "H3A1" (4 B), u8 version = 1, u8 ncols, u32 nrows;
//   per column: u8 name length, utf8 name, u8 dtype (1 = u8, 2 = u16, 3 = u32, 4 = f32);
//   cell ids: u64 sorted ascending, stored as the first id (u64) then unsigned LEB128 varint deltas;
//   then each column as a contiguous array of nrows values, in column order.
// No data: u8 255, u16 65535, u32 4294967295 (f32: NaN). NEVER 0 for "no data": 0 is a real zero, and `valueAt` keeps
// the two apart (null over wrong). A tile holds every cell of resolutions 6 to 9 whose CENTER falls in that z10 tile.

export const MAGIC = 'H3A1';
export const VERSION = 1;
export const DTYPE = { u8: 1, u16: 2, u32: 3, f32: 4 } as const;
export type DtypeCode = (typeof DTYPE)[keyof typeof DTYPE];
export const NODATA = { 1: 255, 2: 65535, 3: 4294967295 } as const;
/** A tile with more rows than this is not an H3A1 tile of ours (a z10 tile holds some thousands). */
export const MAX_ROWS = 4_000_000;

export class H3FormatError extends Error {
  constructor(message: string) { super(`H3A1: ${message}`); this.name = 'H3FormatError'; }
}

export interface H3Column { name: string; dtype: DtypeCode }
export interface H3Tile {
  version: number;
  nrows: number;
  columns: H3Column[];
  /** Cell ids, strictly ascending. */
  ids: BigUint64Array;
  /** One array per column, in the file's own type; `valueAt` is the way to read a value. */
  data: Record<string, Uint8Array | Uint16Array | Uint32Array | Float32Array>;
}

/** The resolution of an H3 cell id (bits 52 to 55). */
export const resOfCell = (id: bigint): number => Number((id >> 52n) & 0xfn);
export const cellToHex = (id: bigint): string => id.toString(16);
export const hexToCell = (hex: string): bigint => BigInt(`0x${hex}`);

const DTYPE_BYTES: Record<number, number> = { 1: 1, 2: 2, 3: 4, 4: 4 };

/** Decodes a tile. Throws H3FormatError on anything that is not the contract (never a silent partial tile). */
export function decodeH3A1(bytes: Uint8Array): H3Tile {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let p = 0;
  const need = (n: number, what: string) => { if (p + n > bytes.byteLength) throw new H3FormatError(`truncated at ${what}`); };
  need(10, 'the header');
  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (magic !== MAGIC) throw new H3FormatError(`bad magic "${magic}"`);
  const version = bytes[4];
  if (version !== VERSION) throw new H3FormatError(`unknown version ${version}`);
  const ncols = bytes[5];
  const nrows = dv.getUint32(6, true);
  if (nrows > MAX_ROWS) throw new H3FormatError(`${nrows} rows`);
  p = 10;
  const columns: H3Column[] = [];
  const dec = new TextDecoder('utf-8', { fatal: true });
  for (let i = 0; i < ncols; i++) {
    need(1, 'a column name');
    const len = bytes[p++];
    need(len + 1, 'a column name');
    let name: string;
    try { name = dec.decode(bytes.subarray(p, p + len)); } catch { throw new H3FormatError('a column name is not utf-8'); }
    p += len;
    const dtype = bytes[p++];
    if (!(dtype in DTYPE_BYTES)) throw new H3FormatError(`column ${name}: dtype ${dtype}`);
    if (columns.some((c) => c.name === name)) throw new H3FormatError(`column ${name} twice`);
    columns.push({ name, dtype: dtype as DtypeCode });
  }
  const ids = new BigUint64Array(nrows);
  if (nrows > 0) {
    need(8, 'the first cell id');
    let id = dv.getBigUint64(p, true);
    p += 8;
    ids[0] = id;
    for (let r = 1; r < nrows; r++) {
      let delta = 0n, shift = 0n, more = true;
      while (more) {
        need(1, 'a cell id delta');
        const b = bytes[p++];
        delta |= BigInt(b & 0x7f) << shift;
        shift += 7n;
        more = (b & 0x80) !== 0;
        if (shift > 70n) throw new H3FormatError('a varint is too long');
      }
      if (delta === 0n) throw new H3FormatError('cell ids are not strictly ascending');
      id += delta;
      if (id > 0xffffffffffffffffn) throw new H3FormatError('a cell id overflows u64');
      ids[r] = id;
    }
  }
  const data: H3Tile['data'] = {};
  for (const c of columns) {
    const w = DTYPE_BYTES[c.dtype];
    need(w * nrows, `column ${c.name}`);
    if (c.dtype === DTYPE.u8) data[c.name] = bytes.slice(p, p + nrows);
    else {
      const arr = c.dtype === DTYPE.u16 ? new Uint16Array(nrows) : c.dtype === DTYPE.u32 ? new Uint32Array(nrows) : new Float32Array(nrows);
      for (let r = 0; r < nrows; r++) {
        const o = p + r * w;
        arr[r] = c.dtype === DTYPE.u16 ? dv.getUint16(o, true) : c.dtype === DTYPE.u32 ? dv.getUint32(o, true) : dv.getFloat32(o, true);
      }
      data[c.name] = arr;
    }
    p += w * nrows;
  }
  if (p !== bytes.byteLength) throw new H3FormatError(`${bytes.byteLength - p} bytes after the last column`);
  return { version, nrows, columns, ids, data };
}

/** The row of a cell id, or -1 (binary search over the ascending ids). */
export function findRow(tile: H3Tile, id: bigint): number {
  let lo = 0, hi = tile.nrows - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const v = tile.ids[mid];
    if (v === id) return mid;
    if (v < id) lo = mid + 1; else hi = mid - 1;
  }
  return -1;
}

/** The value of a column at a row, or null when the file says "no data" (255 / 65535 / 4294967295 / NaN) or has no such column. */
export function valueAt(tile: H3Tile, column: string, row: number): number | null {
  const col = tile.columns.find((c) => c.name === column);
  const arr = tile.data[column];
  if (!col || !arr || row < 0 || row >= tile.nrows) return null;
  const v = arr[row];
  if (col.dtype === DTYPE.f32) return Number.isNaN(v) ? null : v;
  return v === NODATA[col.dtype] ? null : v;
}

/** The z10 tile (x, y) a point falls in; the tile of a cell is the tile of its CENTER. */
export function z10Tile(lat: number, lon: number): { z: 10; x: number; y: number } {
  const n = 2 ** 10;
  const la = Math.max(-85.0511287798, Math.min(85.0511287798, lat));
  const s = Math.sin((la * Math.PI) / 180);
  const x = Math.floor(((lon + 180) / 360) * n);
  const y = Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n);
  return { z: 10, x: Math.max(0, Math.min(n - 1, x)), y: Math.max(0, Math.min(n - 1, y)) };
}
