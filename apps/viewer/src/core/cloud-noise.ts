// The cloud's 3D noise: a tileable Perlin-Worley in R and Worley fBm at three frequencies in G, B, A (the recipe
// of the real-time cumulus clouds: the base shape in R, the erosion of the edges from the others). Precomputed
// once into a small 3D texture, deterministic: an integer hash, never Math.random. The shapes are decorative; only
// the cloud's colour, cover and height come from the noise estimate.

/** A fixed integer hash to [0, 1). */
export function hash3(x: number, y: number, z: number, seed = 0): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 2147483647) + Math.imul(seed | 0, 144665)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const wrap = (i: number, p: number) => ((i % p) + p) % p;

/** Tileable Worley (cellular) noise, 1 at a feature point falling to 0 one cell away; `p` cells per side. */
export function worley(x: number, y: number, z: number, p: number, seed = 0): number {
  const cx = Math.floor(x), cy = Math.floor(y), cz = Math.floor(z);
  let best = 9;
  for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const ix = cx + dx, iy = cy + dy, iz = cz + dz;
    const wx = wrap(ix, p), wy = wrap(iy, p), wz = wrap(iz, p);
    const fx = ix + hash3(wx, wy, wz, seed) - x, fy = iy + hash3(wx, wy, wz, seed + 1) - y, fz = iz + hash3(wx, wy, wz, seed + 2) - z;
    best = Math.min(best, fx * fx + fy * fy + fz * fz);
  }
  return 1 - Math.min(1, Math.sqrt(best));
}

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
function grad(ix: number, iy: number, iz: number, p: number, seed: number, x: number, y: number, z: number) {
  const k = Math.floor(hash3(wrap(ix, p), wrap(iy, p), wrap(iz, p), seed + 7) * 12);
  const g = GRADS[k];
  return g[0] * x + g[1] * y + g[2] * z;
}
const GRADS = [[1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1]];

/** Tileable gradient (Perlin) noise in about [-1, 1]; `p` cells per side. */
export function perlin(x: number, y: number, z: number, p: number, seed = 0): number {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const u = fade(fx), v = fade(fy), w = fade(fz);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (dx: number, dy: number, dz: number) => grad(ix + dx, iy + dy, iz + dz, p, seed, fx - dx, fy - dy, fz - dz);
  return lerp(
    lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v),
    lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v), w);
}

/** Worley fBm: three octaves, each twice as fine. */
export function worleyFbm(x: number, y: number, z: number, p: number, seed = 0): number {
  return 0.625 * worley(x, y, z, p, seed) + 0.25 * worley(2 * x, 2 * y, 2 * z, 2 * p, seed + 11) + 0.125 * worley(4 * x, 4 * y, 4 * z, 4 * p, seed + 23);
}

const remap = (v: number, a: number, b: number, c: number, d: number) => c + ((v - a) / (b - a)) * (d - c);

/**
 * The texture's bytes, RGBA, `size`^3 texels, x fastest: R = Perlin-Worley (the base shape: Perlin fBm remapped by
 * the Worley so the blobs are billowy), G / B / A = Worley fBm at 4, 8 and 16 cells per side (the erosion).
 */
export function cloudNoise3D(size = 32): Uint8Array {
  const out = new Uint8Array(size * size * size * 4);
  const byte = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 255);
  for (let z = 0; z < size; z++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const s = 1 / size, px = x * s, py = y * s, pz = z * s;
    const pf = 0.5 + 0.5 * (0.6 * perlin(4 * px, 4 * py, 4 * pz, 4) + 0.3 * perlin(8 * px, 8 * py, 8 * pz, 8, 3) + 0.1 * perlin(16 * px, 16 * py, 16 * pz, 16, 5));
    const w4 = worleyFbm(4 * px, 4 * py, 4 * pz, 4, 31);
    const pw = Math.max(0, Math.min(1, remap(pf, w4 - 1, 1, 0, 1)));
    const k = 4 * (x + size * (y + size * z));
    out[k] = byte(pw);
    out[k + 1] = byte(w4);
    out[k + 2] = byte(worleyFbm(8 * px, 8 * py, 8 * pz, 8, 47));
    out[k + 3] = byte(worleyFbm(16 * px, 16 * py, 16 * pz, 16, 59));
  }
  return out;
}
