// A smoothed terrain proxy for the camera (N6, after the Halo Wars camera described by Brendan Sullivan and retold by
// Arti Sergeev): the real ground sampled on a coarse grid around the vehicle, then closed morphologically (a maximum
// over the valleys, then a minimum over the peaks) so the camera rides a surface without the pits and spikes that make
// it bob over exaggerated relief; a bilinear read, and a per-second ease on top. The vehicle itself keeps the real
// ground (the car sits on the road, the plane lands on the runway): only the eye reads the proxy.

import { CAMERA_GROUND, type CameraGroundParams } from './camera-ground-look';
export { CAMERA_GROUND, type CameraGroundParams } from './camera-ground-look';

/** A square maximum filter of half-width r (separable: rows then columns). */
export function dilate(a: Float32Array, w: number, h: number, r: number): Float32Array {
  return pass(pass(a, w, h, r, Math.max, true), w, h, r, Math.max, false);
}
/** A square minimum filter of half-width r. */
export function erode(a: Float32Array, w: number, h: number, r: number): Float32Array {
  return pass(pass(a, w, h, r, Math.min, true), w, h, r, Math.min, false);
}
/** Morphological closing: the maximum, then the minimum. Fills pits narrower than the window, keeps wide valleys, and
 *  leaves peaks and plateaus where they are (a spike is kept by the max and shaved only if narrower than the window
 *  is wide: see the tests for what survives). */
export function close(a: Float32Array, w: number, h: number, r: number): Float32Array {
  return erode(dilate(a, w, h, r), w, h, r);
}
function pass(a: Float32Array, w: number, h: number, r: number, pick: (x: number, y: number) => number, rows: boolean): Float32Array {
  const out = new Float32Array(a.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = a[y * w + x];
    for (let k = -r; k <= r; k++) {
      const xx = rows ? x + k : x, yy = rows ? y : y + k;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      v = pick(v, a[yy * w + xx]);
    }
    out[y * w + x] = v;
  }
  return out;
}

interface Grid { lng0: number; lat0: number; dLng: number; dLat: number; n: number; heights: Float32Array }

export class TerrainProxy {
  private grid: Grid | null = null;
  private eased: number | null = null;
  private sample: (lng: number, lat: number) => number | null;
  p: CameraGroundParams;

  /** `sample` is the real ground above the sea at a point, or null where the map has no terrain loaded. */
  constructor(sample: (lng: number, lat: number) => number | null, p: CameraGroundParams = CAMERA_GROUND) {
    this.sample = sample; this.p = p;
  }

  /** The proxy ground at a point (bilinear in the closed grid); the real sample when the proxy is off. */
  at(lng: number, lat: number): number {
    if (!this.p.enabled) return this.sample(lng, lat) ?? 0;
    const g = this.ensure(lng, lat);
    const fx = Math.min(g.n - 1, Math.max(0, (lng - g.lng0) / g.dLng)), fy = Math.min(g.n - 1, Math.max(0, (lat - g.lat0) / g.dLat));
    const x0 = Math.min(g.n - 2, Math.floor(fx)), y0 = Math.min(g.n - 2, Math.floor(fy));
    const tx = fx - x0, ty = fy - y0;
    const h = g.heights;
    return (h[y0 * g.n + x0] * (1 - tx) + h[y0 * g.n + x0 + 1] * tx) * (1 - ty) + (h[(y0 + 1) * g.n + x0] * (1 - tx) + h[(y0 + 1) * g.n + x0 + 1] * tx) * ty;
  }

  /** The proxy ground eased over time (`dt` seconds since the last call); the first call lands directly. */
  track(lng: number, lat: number, dt: number): number {
    const target = this.at(lng, lat);
    if (this.eased === null || !this.p.ease) { this.eased = target; return target; }
    const k = 1 - Math.exp(-this.p.ease * Math.max(0, dt));
    this.eased += (target - this.eased) * k;
    return this.eased;
  }

  /** Forgets the grid and the ease (a new drive, a new place, new parameters). */
  reset(p?: CameraGroundParams) {
    if (p) this.p = p;
    this.grid = null; this.eased = null;
  }

  private ensure(lng: number, lat: number): Grid {
    const g = this.grid;
    if (g) {
      const fx = (lng - g.lng0) / g.dLng, fy = (lat - g.lat0) / g.dLat;
      const inner = g.n / 3;
      if (fx >= inner && fx <= g.n - 1 - inner && fy >= inner && fy <= g.n - 1 - inner) return g;
    }
    return (this.grid = this.build(lng, lat));
  }

  private build(lng: number, lat: number): Grid {
    const n = Math.max(5, this.p.cells | 1);
    const dLat = this.p.cell / 111320, dLng = this.p.cell / (111320 * Math.cos((lat * Math.PI) / 180));
    const lng0 = lng - dLng * ((n - 1) / 2), lat0 = lat - dLat * ((n - 1) / 2);
    const raw = new Float32Array(n * n);
    let known = 0, sum = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const s = this.sample(lng0 + i * dLng, lat0 + j * dLat);
      raw[j * n + i] = s === null ? NaN : s;
      if (s !== null) { known++; sum += s; }
    }
    // Cells without terrain yet take the mean of the known ones (no pit at the edge of the loaded tiles).
    const fill = known ? sum / known : 0;
    for (let i = 0; i < raw.length; i++) if (Number.isNaN(raw[i])) raw[i] = fill;
    return { lng0, lat0, dLng, dLat, n, heights: close(raw, n, n, this.p.window) };
  }
}
