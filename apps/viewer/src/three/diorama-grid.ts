// The terrain block of a diorama: Web Mercator tile maths, the Terrarium height decoding, and sampling a height
// grid over a lng / lat box from a mosaic of tiles. Pure, tested.

export type Box = [number, number, number, number]; // west, south, east, north

/** Fractional world pixel (x, y) of a point at zoom z for tiles of `size` pixels. */
export function worldPixel(lng: number, lat: number, z: number, size = 512): [number, number] {
  const n = 2 ** z * size;
  const x = (lng + 180) / 360 * n;
  const y = (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n;
  return [x, y];
}

/** The tiles (x, y) covering a box at zoom z. */
export function tilesFor(box: Box, z: number, size = 512): { x0: number; y0: number; x1: number; y1: number } {
  const [ax, ay] = worldPixel(box[0], box[3], z, size);
  const [bx, by] = worldPixel(box[2], box[1], z, size);
  return { x0: Math.floor(ax / size), y0: Math.floor(ay / size), x1: Math.floor(bx / size), y1: Math.floor(by / size) };
}

/** Terrarium: height in metres from an RGB pixel. */
export const terrarium = (r: number, g: number, b: number) => r * 256 + g + b / 256 - 32768;

/** Metres east / north of the box centre for a point (equirectangular, fine at the size of a diorama). */
export function localMetres(lng: number, lat: number, box: Box): [number, number] {
  const cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2;
  return [(lng - cx) * 111320 * Math.cos(cy * Math.PI / 180), (lat - cy) * 110574];
}

/**
 * A grid of heights over the box: `cols` x `rows` samples, bilinear in the mosaic of decoded tiles. `heightAt(px, py)`
 * returns the height at an integer world pixel (or NaN where the mosaic has none).
 */
export function sampleGrid(box: Box, cols: number, rows: number, z: number, heightAt: (px: number, py: number) => number, size = 512): Float32Array {
  const out = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) {
    const lat = box[3] - (j / (rows - 1)) * (box[3] - box[1]);
    for (let i = 0; i < cols; i++) {
      const lng = box[0] + (i / (cols - 1)) * (box[2] - box[0]);
      const [x, y] = worldPixel(lng, lat, z, size);
      const fx = Math.floor(x - 0.5), fy = Math.floor(y - 0.5), tx = x - 0.5 - fx, ty = y - 0.5 - fy;
      const h00 = heightAt(fx, fy), h10 = heightAt(fx + 1, fy), h01 = heightAt(fx, fy + 1), h11 = heightAt(fx + 1, fy + 1);
      out[j * cols + i] = (h00 * (1 - tx) + h10 * tx) * (1 - ty) + (h01 * (1 - tx) + h11 * tx) * ty;
    }
  }
  return out;
}

/** The circular diorama: the grid's triangles (`idx` into x, y, z `pos`) whose three corners lie within `r` of
 *  the centre on the ground (x, z). */
export function keepInDisc(pos: ArrayLike<number>, idx: number[], r: number): number[] {
  const r2 = r * r;
  const inside = (k: number) => pos[k * 3] ** 2 + pos[k * 3 + 2] ** 2 <= r2;
  const out: number[] = [];
  for (let t = 0; t < idx.length; t += 3) if (inside(idx[t]) && inside(idx[t + 1]) && inside(idx[t + 2])) out.push(idx[t], idx[t + 1], idx[t + 2]);
  return out;
}

/** A clean round edge: the triangles with a corner inside the disc are kept, and every
 *  corner outside it is moved in along its radius onto the circle, its height read there (`height(x, z)`), so the top
 *  ends on the circle instead of in the grid's staircase. Changes `pos` in place; gives back the triangles kept. */
export function snapToDisc(pos: Float32Array, idx: number[], r: number, height: (x: number, z: number) => number): number[] {
  const r2 = r * r;
  const inside = (k: number) => pos[k * 3] ** 2 + pos[k * 3 + 2] ** 2 <= r2;
  const out: number[] = [];
  const moved = new Set<number>();
  for (let t = 0; t < idx.length; t += 3) {
    const tri = [idx[t], idx[t + 1], idx[t + 2]];
    if (!tri.some(inside)) continue;
    out.push(...tri);
    for (const k of tri) {
      if (inside(k) || moved.has(k)) continue;
      const x = pos[k * 3], z = pos[k * 3 + 2], d = Math.hypot(x, z) || 1;
      pos[k * 3] = (x / d) * r; pos[k * 3 + 2] = (z / d) * r;
      const h = height(pos[k * 3], pos[k * 3 + 2]);
      if (Number.isFinite(h)) pos[k * 3 + 1] = h;
      moved.add(k);
    }
  }
  return out;
}

/** `n` points on the circle of `r` metres around the box's centre, as lng / lat, closed (the first point again). */
export function discRing(box: Box, r: number, n: number): [number, number][] {
  const cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2;
  const kx = 111320 * Math.cos((cy * Math.PI) / 180);
  return Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI * 2; return [cx + (Math.cos(a) * r) / kx, cy + (Math.sin(a) * r) / 110574] as [number, number]; });
}

/** Where the orthophoto lies: its stitched canvas's size and its top-left world pixel at zoom z (256 px tiles). */
export interface OrthoFrame { canvas: { width: number; height: number }; x0: number; y0: number; z: number }

/**
 * The top of the block: the height grid in local metres (x east, z south, y up through `y`), its uv into the stitched
 * orthophoto (zeros without one), and two triangles per cell.
 */
export function topGrid(box: Box, cols: number, rows: number, grid: ArrayLike<number>, y: (h: number) => number, ortho: OrthoFrame | null) {
  const pos = new Float32Array(cols * rows * 3), uv = new Float32Array(cols * rows * 2);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const lng = box[0] + (i / (cols - 1)) * (box[2] - box[0]), lat = box[3] - (j / (rows - 1)) * (box[3] - box[1]);
    const [e, n] = localMetres(lng, lat, box);
    const k = j * cols + i;
    pos.set([e, y(grid[k]), -n], k * 3);
    if (ortho) { const [px, py] = worldPixel(lng, lat, ortho.z, 256); uv.set([(px - ortho.x0) / ortho.canvas.width, (py - ortho.y0) / ortho.canvas.height], k * 2); }
  }
  const idx: number[] = [];
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
    const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  return { pos, uv, idx };
}

/** The four walls of a square block: from the top grid's edge vertices straight down to `floorY`, around. */
export function squareWalls(pos: ArrayLike<number>, cols: number, rows: number, floorY: number) {
  const wallPos: number[] = [], wallIdx: number[] = [];
  const edge = (ks: number[]) => {
    const start = wallPos.length / 3;
    for (const k of ks) { wallPos.push(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2], pos[k * 3], floorY, pos[k * 3 + 2]); }
    for (let s = 0; s < ks.length - 1; s++) { const a = start + s * 2; wallIdx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  };
  edge(Array.from({ length: cols }, (_, i) => i));
  edge(Array.from({ length: rows }, (_, j) => j * cols + cols - 1));
  edge(Array.from({ length: cols }, (_, i) => (rows - 1) * cols + cols - 1 - i));
  edge(Array.from({ length: rows }, (_, j) => (rows - 1 - j) * cols));
  return { wallPos, wallIdx };
}

/**
 * One round wall on the circle of radius r: its top on the ground read at each point (the grid's edge is within a
 * cell; a hole reads as `lo`), down to `floorY`.
 */
export function roundWall(box: Box, r: number, z: number, heightAt: (px: number, py: number) => number, y: (h: number) => number, lo: number, floorY: number) {
  const wallPos: number[] = [], wallIdx: number[] = [];
  const ring = discRing(box, r, 512);
  for (const [lng, lat] of ring) {
    const [e, n] = localMetres(lng, lat, box);
    const [px, py] = worldPixel(lng, lat, z);
    const v = heightAt(Math.floor(px), Math.floor(py));
    wallPos.push(e, y(Number.isFinite(v) ? v : lo), -n, e, floorY, -n);
  }
  for (let s = 0; s < ring.length - 1; s++) { const a = s * 2; wallIdx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  return { wallPos, wallIdx };
}
