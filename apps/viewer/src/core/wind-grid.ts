// The wind as a FIELD ON A GRID (fx.windFlow.grid): a small lattice of model cells over a place, one frame per hour,
// read from static files written by pipeline/sources/wind_grid.py. Everything here is pure and runs without a
// browser: reading the PNG, scaling its bytes back to km/h, and the bilinear interpolation between the lattice points.
//
// Added for a regional grid: the lattice (lon / lat of every column and row, row 0 = north), the unit (km/h), and the
// blue channel as the mask of the points without a value (255 = no data).
//
// What is data and what is not:
// - DATA: u and v at each lattice point, one value per model cell and hour.
// - INTERPOLATED: every value between the points (bilinear in space, linear between two hours). The model resolves
//   nothing finer than its cell: no valley, no street. The legend says so (core/wind-flow-grid.ts windGridNote).
// - NULL: outside the lattice, and wherever one of the four neighbors has no value: nothing is drawn there.

/** One hour of a set, as index.json lists it. */
export interface WindGridFrameMeta {
  id: string; timeLocal?: string; timeUtc?: string; hourLocal: number;
  uMin: number; uMax: number; vMin: number; vMax: number;
  stats?: { points?: number; nulls?: number; meanKmh?: number; minKmh?: number; maxKmh?: number; meanVectorKmh?: number; meanVectorFrom?: number };
}

/** A set's index.json (its own manifest): the lattice, the source and the license, the rule that chose the day. */
export interface WindGridIndex {
  place?: string; set?: string; day?: string; unit?: string; timezone?: string;
  grid: { width: number; height: number; lon: number[]; lat: number[]; step?: number; bbox?: number[] };
  frames: WindGridFrameMeta[];
  source?: string; model?: string; resolution?: string; resolutionKm?: number; url?: string; attribution?: string; license?: string; tier?: string;
  extracted?: string; synthetic?: boolean;
  selection?: { rule?: string; period?: string[]; daysCompared?: number; daytimeMeanKmh?: number } | null;
  stats?: { frames?: number; meanKmh?: number; minKmh?: number; maxKmh?: number; nulls?: number };
}

/** One hour of the field: u and v in km/h per lattice point (row by row from the north), `ok` 1 where there is a value. */
export interface WindGridFrame { meta: WindGridFrameMeta; u: Float32Array; v: Float32Array; ok: Uint8Array; maxKmh: number }

export interface WindGrid { cols: number; rows: number; lon: number[]; lat: number[]; frames: WindGridFrame[]; index: WindGridIndex }

export interface PngPixels { width: number; height: number; channels: 3 | 4; data: Uint8Array }

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** zlib data, inflated by the platform (browsers and Node have DecompressionStream). */
export async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/**
 * The pixels of a PNG, byte for byte: 8 bits per channel, RGB or RGBA, no interlace (what the pipeline writes and
 * what the 2022 files are). Read here and not through a canvas, because a canvas may color-manage or premultiply
 * the bytes, and here a byte is a wind speed. Anything else is refused (an error, never a guess).
 */
export async function decodePng(bytes: Uint8Array, unzip: (d: Uint8Array) => Promise<Uint8Array> | Uint8Array = inflate): Promise<PngPixels> {
  if (bytes.length < 8 || SIGNATURE.some((b, i) => bytes[i] !== b)) throw new Error('not a PNG');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let width = 0, height = 0, channels = 0, at = 8;
  const parts: Uint8Array[] = [];
  while (at + 8 <= bytes.length) {
    const n = view.getUint32(at), kind = String.fromCharCode(bytes[at + 4], bytes[at + 5], bytes[at + 6], bytes[at + 7]);
    const body = bytes.subarray(at + 8, at + 8 + n);
    if (kind === 'IHDR') {
      width = view.getUint32(at + 8); height = view.getUint32(at + 12);
      const depth = body[8], color = body[9], interlace = body[12];
      if (depth !== 8 || (color !== 2 && color !== 6) || interlace !== 0) throw new Error('PNG: 8 bit RGB or RGBA without interlace expected');
      channels = color === 2 ? 3 : 4;
    } else if (kind === 'IDAT') parts.push(body);
    else if (kind === 'IEND') break;
    at += 12 + n;
  }
  if (!width || !height || !channels || !parts.length) throw new Error('PNG: no image');
  const packed = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) { packed.set(p, o); o += p.length; }
  const raw = await unzip(packed), stride = width * channels;
  if (raw.length !== (stride + 1) * height) throw new Error('PNG: the data does not match the size');
  const data = new Uint8Array(stride * height);
  for (let r = 0; r < height; r++) {
    const filter = raw[r * (stride + 1)], src = r * (stride + 1) + 1, dst = r * stride;
    for (let k = 0; k < stride; k++) {
      const x = raw[src + k], a = k >= channels ? data[dst + k - channels] : 0, b = r > 0 ? data[dst + k - stride] : 0, c = r > 0 && k >= channels ? data[dst + k - stride - channels] : 0;
      let val: number;
      if (filter === 0) val = x;
      else if (filter === 1) val = x + a;
      else if (filter === 2) val = x + b;
      else if (filter === 3) val = x + ((a + b) >> 1);
      else if (filter === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); val = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c); }
      else throw new Error('PNG: unknown filter');
      data[dst + k] = val & 255;
    }
  }
  return { width, height, channels: channels as 3 | 4, data };
}

/** A byte back into a value: min + byte / 255 x (max - min), the format's formula. */
export const unscale = (byte: number, min: number, max: number) => min + (byte / 255) * (max - min);

/** A frame from its pixels and its scale. Blue at 128 or more = no value there. Null when the scale is not numbers. */
export function frameFromPixels(meta: WindGridFrameMeta, px: PngPixels): WindGridFrame | null {
  if (![meta.uMin, meta.uMax, meta.vMin, meta.vMax, meta.hourLocal].every(finite)) return null;
  const n = px.width * px.height, u = new Float32Array(n), v = new Float32Array(n), ok = new Uint8Array(n);
  let maxKmh = 0;
  for (let i = 0; i < n; i++) {
    const k = i * px.channels;
    if (px.data[k + 2] >= 128) continue;
    u[i] = unscale(px.data[k], meta.uMin, meta.uMax); v[i] = unscale(px.data[k + 1], meta.vMin, meta.vMax); ok[i] = 1;
    const s = Math.hypot(u[i], v[i]);
    if (s > maxKmh) maxKmh = s;
  }
  return { meta, u, v, ok, maxKmh };
}

/** The set, checked: km/h, columns from west to east, rows from north to south, every frame of the lattice's size and
 *  in the order of the index. Anything else gives null (nothing is drawn from a file that is not understood). */
export function buildWindGrid(index: WindGridIndex | null | undefined, frames: (WindGridFrame | null)[]): WindGrid | null {
  const g = index?.grid;
  if (!index || !g || index.unit !== 'km/h' || !Array.isArray(g.lon) || !Array.isArray(g.lat) || !Array.isArray(index.frames)) return null;
  const cols = g.lon.length, rows = g.lat.length;
  if (cols < 2 || rows < 2 || cols !== g.width || rows !== g.height || !g.lon.every(finite) || !g.lat.every(finite)) return null;
  for (let i = 1; i < cols; i++) if (!(g.lon[i] > g.lon[i - 1])) return null;
  for (let j = 1; j < rows; j++) if (!(g.lat[j] < g.lat[j - 1])) return null;
  if (!frames.length || frames.length !== index.frames.length) return null;
  const out: WindGridFrame[] = [];
  for (const f of frames) { if (!f || f.u.length !== cols * rows) return null; out.push(f); }
  return { cols, rows, lon: g.lon, lat: g.lat, frames: out, index };
}

/** The set in a layer's local metres (x east, y north): the lattice's columns and rows where they fall. */
export interface WindField {
  cols: number; rows: number;
  /** x of every column (growing) and y of every row (row 0 = north: falling), local metres. */
  xs: Float64Array; ys: Float64Array;
  frames: WindGridFrame[];
  /** The fastest value of any frame, km/h. */
  maxKmh: number;
  /** Per frame, the range of its values: uMin, uMax, vMin, vMax (km/h), four numbers each. */
  ranges: Float64Array;
  index: WindGridIndex;
}

/** `toLocal` must be separable (x from the longitude alone, y from the latitude alone), as a Mercator frame is. */
export function fieldOf(grid: WindGrid, toLocal: (lng: number, lat: number) => [number, number]): WindField {
  const xs = Float64Array.from(grid.lon, (lon) => toLocal(lon, grid.lat[0])[0]), ys = Float64Array.from(grid.lat, (lat) => toLocal(grid.lon[0], lat)[1]);
  const ranges = new Float64Array(grid.frames.length * 4);
  grid.frames.forEach((fr, k) => {
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (let i = 0; i < fr.u.length; i++) if (fr.ok[i]) { u0 = Math.min(u0, fr.u[i]); u1 = Math.max(u1, fr.u[i]); v0 = Math.min(v0, fr.v[i]); v1 = Math.max(v1, fr.v[i]); }
    ranges.set(u1 >= u0 ? [u0, u1, v0, v1] : [0, 0, 0, 0], k * 4);
  });
  return { cols: grid.cols, rows: grid.rows, xs, ys, frames: grid.frames, maxKmh: grid.frames.reduce((m, f) => Math.max(m, f.maxKmh), 0), ranges, index: grid.index };
}

/** How far inside the lattice a point is, in metres (negative outside): for the fade at its edge. */
export const insideBy = (f: WindField, x: number, y: number) => Math.min(x - f.xs[0], f.xs[f.cols - 1] - x, f.ys[0] - y, y - f.ys[f.rows - 1]);

/**
 * u and v (km/h) of frame `k` at a point, bilinear between its four neighbors, into `out`. False (and `out` left
 * alone) outside the lattice or when one of the four has no value.
 */
export function sampleFrame(f: WindField, k: number, x: number, y: number, out: Float64Array | number[]): boolean {
  const fr = f.frames[k], C = f.cols, R = f.rows, xs = f.xs, ys = f.ys;
  if (!fr || !(x >= xs[0]) || !(x <= xs[C - 1]) || !(y <= ys[0]) || !(y >= ys[R - 1])) return false;
  // The columns are evenly spaced in a Mercator frame, the rows nearly: guess, then step to the right cell.
  let i = Math.min(C - 2, Math.max(0, Math.floor(((x - xs[0]) / (xs[C - 1] - xs[0])) * (C - 1))));
  while (i > 0 && x < xs[i]) i--;
  while (i < C - 2 && x > xs[i + 1]) i++;
  let j = Math.min(R - 2, Math.max(0, Math.floor(((ys[0] - y) / (ys[0] - ys[R - 1])) * (R - 1))));
  while (j > 0 && y > ys[j]) j--;
  while (j < R - 2 && y < ys[j + 1]) j++;
  const a = j * C + i, b = a + 1, c = a + C, d = c + 1;
  if (!fr.ok[a] || !fr.ok[b] || !fr.ok[c] || !fr.ok[d]) return false;
  const fx = (x - xs[i]) / (xs[i + 1] - xs[i]), fy = (ys[j] - y) / (ys[j] - ys[j + 1]);
  const top = 1 - fy, left = 1 - fx;
  out[0] = (fr.u[a] * left + fr.u[b] * fx) * top + (fr.u[c] * left + fr.u[d] * fx) * fy;
  out[1] = (fr.v[a] * left + fr.v[b] * fx) * top + (fr.v[c] * left + fr.v[d] * fx) * fy;
  return true;
}

const A = new Float64Array(2), B = new Float64Array(2);

/** The field at a point and a time: `h` counts the frames (2.25 = a quarter of the way from frame 2 to frame 3),
 *  linear between the two; held at the first and the last frame. False where either frame has no value. */
export function sampleField(f: WindField, h: number, x: number, y: number, out: Float64Array | number[]): boolean {
  const n = f.frames.length;
  if (!n || !Number.isFinite(h)) return false;
  const hh = Math.min(n - 1, Math.max(0, h)), k = Math.min(n - 1, Math.floor(hh)), w = hh - k;
  if (w < 1e-9 || k + 1 >= n) return sampleFrame(f, k, x, y, out);
  if (!sampleFrame(f, k, x, y, A) || !sampleFrame(f, k + 1, x, y, B)) return false;
  out[0] = A[0] + (B[0] - A[0]) * w; out[1] = A[1] + (B[1] - A[1]) * w;
  return true;
}

/** The frame of a local hour (0-23): its place in the list, -1 when the set does not have that hour. */
export const frameOfHour = (frames: { meta: WindGridFrameMeta }[], hour: number) => frames.findIndex((f) => f.meta.hourLocal === Math.round(hour));

/** The files of a set, under the data folder: data/wind-grid/<place>/<set>/index.json and <frame id>.png. */
const clean = (s: string) => s.replace(/[^a-z0-9-]/gi, '');
export const windGridDir = (placeId: string, set: string) => `data/wind-grid/${clean(placeId)}/${clean(set)}`;
export const windGridIndexPath = (placeId: string, set: string) => `${windGridDir(placeId, set)}/index.json`;
export const windGridFramePath = (placeId: string, set: string, id: string) => `${windGridDir(placeId, set)}/${clean(id)}.png`;
