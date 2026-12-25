// LEAN water for the diorama (slop-newyork item 12, after the wave texture of slop-newyork, MIT): no texture
// downloaded and no shimmer. A wave field is baked once from a wind spectrum (a peak, a soft cut, more energy along the
// wind) with Gaussian noise and an inverse FFT; the texture stores the slopes (R, G), the slope squared (B) and the
// height (A). Its mip levels are averaged in float, so at any distance the texture gives the mean slope AND the mean
// of its square: their difference is the variance of the waves too small for the pixel, which the shader turns into
// roughness (LEAN mapping) instead of letting them alias. Pure here; three/lean-water.ts makes the texture and shader.

/** In-place inverse 2D FFT (unnormalised) of an n x n complex field, n a power of two. */
export function ifft2(re: Float64Array, im: Float64Array, n: number): void {
  const ar = new Float64Array(n), ai = new Float64Array(n);
  const line = () => {
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { let t = ar[i]; ar[i] = ar[j]; ar[j] = t; t = ai[i]; ai[i] = ai[j]; ai[j] = t; }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const half = len >> 1, wr = Math.cos((2 * Math.PI) / len), wi = Math.sin((2 * Math.PI) / len);
      for (let i = 0; i < n; i += len) {
        let cr = 1, ci = 0;
        for (let k = 0; k < half; k++) {
          const a = i + k, b = a + half;
          const tr = ar[b] * cr - ai[b] * ci, ti = ar[b] * ci + ai[b] * cr;
          ar[b] = ar[a] - tr; ai[b] = ai[a] - ti; ar[a] += tr; ai[a] += ti;
          const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
        }
      }
    }
  };
  for (let pass = 0; pass < 2; pass++) for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) { const k = pass === 0 ? r * n + c : c * n + r; ar[c] = re[k]; ai[c] = im[k]; }
    line();
    for (let c = 0; c < n; c++) { const k = pass === 0 ? r * n + c : c * n + r; re[k] = ar[c]; im[k] = ai[c]; }
  }
}

/** A small deterministic generator (mulberry32), so the same seed gives the same sea on every machine. */
export function mulberry(seed: number): () => number {
  let s = seed | 0;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export interface WaveField { n: number; /** RGBA float per texel: slope x, slope y, slope squared, height; each level half the last, down to 1 x 1. */ levels: Float32Array[] }

/** The baked wave field, slopes and heights normalised to an RMS of 1 (the shader scales them per layer). */
export function waveField(n = 256, seed = 0x2f6b9d1, peak = 5, cut = 56, windRad = 0.3): WaveField {
  const size = n * n, rnd = mulberry(seed);
  const gRe = new Float64Array(size), gIm = new Float64Array(size);
  for (let i = 0; i < size; i++) { const r = Math.sqrt(-2 * Math.log(Math.max(rnd(), 1e-9))), a = 2 * Math.PI * rnd(); gRe[i] = r * Math.cos(a); gIm[i] = r * Math.sin(a); }
  const sRe = new Float64Array(size), sIm = new Float64Array(size), hRe = new Float64Array(size), hIm = new Float64Array(size);
  const wu = Math.cos(windRad), wv = Math.sin(windRad);
  for (let y = 0; y < n; y++) {
    const ky = y < n / 2 ? y : y - n;
    for (let x = 0; x < n; x++) {
      const kx = x < n / 2 ? x : x - n, k = Math.hypot(kx, ky);
      if (k < 1 || k > n / 2 - 2) continue;
      const c = (kx * wu + ky * wv) / k;
      const amp = Math.sqrt((0.22 + c * c) * Math.exp(-1.25 * (peak / k) ** 2 - (k / cut) ** 2)) / (k * k);
      const i = y * n + x, m = ((n - y) % n) * n + ((n - x) % n); // H(-k) = conj H(k): a real field
      const aRe = (gRe[i] + gRe[m]) * amp, aIm = (gIm[i] - gIm[m]) * amp;
      hRe[i] = aRe; hIm[i] = aIm;
      sRe[i] = -kx * aIm - ky * aRe; // the two slopes as one complex field: dh/dx + i dh/dy
      sIm[i] = kx * aRe - ky * aIm;
    }
  }
  ifft2(sRe, sIm, n); ifft2(hRe, hIm, n);
  let s2 = 0, h2 = 0;
  for (let i = 0; i < size; i++) { s2 += sRe[i] * sRe[i] + sIm[i] * sIm[i]; h2 += hRe[i] * hRe[i]; }
  const sN = 1 / Math.sqrt(s2 / size), hN = 1 / Math.sqrt(h2 / size);
  let level = new Float32Array(size * 4);
  for (let i = 0; i < size; i++) { const sx = sRe[i] * sN, sy = sIm[i] * sN; level.set([sx, sy, sx * sx + sy * sy, hRe[i] * hN], i * 4); }
  const levels = [level];
  for (let w = n; w > 1; w >>= 1) {
    const h = w >> 1, next = new Float32Array(h * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) for (let c = 0; c < 4; c++) {
      const a = (2 * y * w + 2 * x) * 4 + c;
      next[(y * h + x) * 4 + c] = 0.25 * (level[a] + level[a + 4] + level[a + w * 4] + level[a + w * 4 + 4]);
    }
    levels.push(next); level = next;
  }
  return { n, levels };
}

/** The four layers of the sea: tile size (m), rotation (rad) and RMS slope, incommensurate so nothing repeats. */
export const WAVE_LAYERS: [number, number, number][] = [[61, 0, 0.052], [23.3, 1.93, 0.06], [8.7, 4.07, 0.064], [3.3, 2.71, 0.064]];
