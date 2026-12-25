// The scenario's vehicles of one moment, for the instanced cars (three/traffic-sumo-layer.ts). The positions are those
// of `positionsAt(set, tau)` (three/traffic-tracks.ts): the same vehicles at the same places for the same tau, in Play
// and in the export. Around it, what a layer needs every frame: no allocation (the caller's buffers), a heading that
// holds while a vehicle stands in a queue, a stable choice of which vehicles are left out when the device is slow (by
// each vehicle's own rank, never by the order they happen to be on the road), and a hard limit of instances. A
// SCENARIO, NOT A MEASUREMENT. Pure; tested.
import { type TrackSet } from './traffic-tracks';

export interface TrackIndex {
  set: TrackSet;
  /** Each track's own rank, 0..1, from its index alone (the same on every device and every run). */
  rank: Float32Array;
  /** The tracks' indices, lowest rank first: the vehicles are drawn in this order, so a limit drops the same ones. */
  order: Int32Array;
  /** First and last second of each track. */
  t0: Float64Array;
  t1: Float64Array;
  /** The whole set's first and last second, and the most vehicles on the road at once. */
  window: { t0: number; t1: number };
  peak: number;
}

/** A track's rank from its index: an integer hash (Math.imul, no trigonometry: identical on every engine). */
export function trackRank(i: number): number {
  let h = (i + 0x9e3779b9) | 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function indexTracks(set: TrackSet): TrackIndex {
  const n = set.tracks.length;
  const rank = new Float32Array(n), t0 = new Float64Array(n), t1 = new Float64Array(n);
  let lo = Infinity, hi = -Infinity;
  const events: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const t = set.tracks[i].t;
    rank[i] = trackRank(i);
    // A track of one point is never on the road (positionAt: null).
    t0[i] = t.length > 1 ? t[0] : Infinity;
    t1[i] = t.length > 1 ? t[t.length - 1] : -Infinity;
    if (t.length > 1) { lo = Math.min(lo, t0[i]); hi = Math.max(hi, t1[i]); events.push([t0[i], 1], [t1[i], -1]); }
  }
  // The leaving vehicle of a second is counted before the entering one would hide it: entries first.
  events.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  let on = 0, peak = 0;
  for (const [, d] of events) { on += d; if (on > peak) peak = on; }
  const order = Int32Array.from(Array.from({ length: n }, (_, i) => i).sort((a, b) => rank[a] - rank[b] || a - b));
  return { set, rank, order, t0, t1, window: { t0: Number.isFinite(lo) ? lo : 0, t1: Number.isFinite(hi) ? hi : 0 }, peak };
}

/** A segment shorter than this (metres, squared) gives no heading: the vehicle stands (the tracks are kept on a 0.2 m grid). */
const STILL2 = 0.09 * 0.09;

/** Floats per vehicle in the sample: x, y (the track set's local metres), heading (radians, east = 0, anticlockwise). */
export const SAMPLE_STRIDE = 3;

/**
 * The vehicles on the road at `tau`, written into `out` (x, y, heading per vehicle) and `ids` (the track's index), lowest
 * rank first. `keep` (0..1) leaves out the tracks whose rank is not under it; never more than `max` vehicles, nor than
 * the buffers hold. `back` moves each point that many metres back along its heading (the tracks follow a vehicle's
 * front bumper, a model's origin is its middle). Returns how many were written.
 */
export function sampleTracks(ix: TrackIndex, tau: number, out: Float32Array, ids: Int32Array, keep = 1, max = Infinity, back = 0): number {
  const cap = Math.min(max, Math.floor(out.length / SAMPLE_STRIDE), ids.length);
  const { order, rank, t0, t1 } = ix, tracks = ix.set.tracks;
  let n = 0;
  for (let o = 0; o < order.length && n < cap; o++) {
    const i = order[o];
    if (rank[i] >= keep) break;
    if (tau < t0[i] || tau > t1[i]) continue;
    const { t, x, y } = tracks[i], m = t.length;
    // The last sample at or before tau (binary search), kept off the last point.
    let lo = 0, hi = m - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (t[mid] <= tau) lo = mid; else hi = mid - 1; }
    const k = Math.min(lo, m - 2);
    const f = (tau - t[k]) / Math.max(t[k + 1] - t[k], 1e-9);
    let dx = x[k + 1] - x[k], dy = y[k + 1] - y[k];
    const px = x[k] + f * dx, py = y[k] + f * dy;
    // Standing: the heading of the last stretch it moved on (else the next one), so a queued car does not turn east.
    if (dx * dx + dy * dy < STILL2) {
      let j = k - 1;
      while (j >= 0 && (x[j + 1] - x[j]) ** 2 + (y[j + 1] - y[j]) ** 2 < STILL2) j--;
      if (j < 0) { j = k + 1; while (j < m - 1 && (x[j + 1] - x[j]) ** 2 + (y[j + 1] - y[j]) ** 2 < STILL2) j++; }
      if (j >= 0 && j < m - 1) { dx = x[j + 1] - x[j]; dy = y[j + 1] - y[j]; }
    }
    const heading = Math.atan2(dy, dx);
    const at = n * SAMPLE_STRIDE;
    out[at] = px - Math.cos(heading) * back;
    out[at + 1] = py - Math.sin(heading) * back;
    out[at + 2] = heading;
    ids[n++] = i;
  }
  return n;
}

/** How many vehicles are on the road at `tau` (all of them, no limit). */
export function activeAt(ix: TrackIndex, tau: number): number {
  let n = 0;
  for (let i = 0; i < ix.t0.length; i++) if (tau >= ix.t0[i] && tau <= ix.t1[i]) n++;
  return n;
}

/** The share of the vehicles to draw so that the busiest moment fits `max` instances at a quality level's share `keep`:
 *  the same share through the whole window (a vehicle is drawn for its whole trip or not at all). */
export function keepFor(ix: TrackIndex, keep: number, max: number): number {
  return ix.peak > 0 ? Math.min(keep, max / ix.peak) : keep;
}

/** The track set's local metres (equirectangular about lon0 / lat0, as the pipeline wrote them) to a layer's local
 *  metres about `centre` (Mercator metres there, as three/layer-camera.ts localFrame): exact, no allocation. */
export function trackFrame(set: Pick<TrackSet, 'lon0' | 'lat0'>, centre: { lng: number; lat: number }): (x: number, y: number, out: Float64Array | number[]) => void {
  const KY = 111_320, kx = KY * Math.cos((set.lat0 * Math.PI) / 180);
  const R = 6_371_008.8, rad = Math.PI / 180;
  // Mercator about the centre, in metres at the centre's latitude: the scale of a Mercator metre there is cos(lat).
  const c = Math.cos(centre.lat * rad);
  const my = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * rad) / 2));
  const y0 = my(centre.lat);
  return (x, y, out) => {
    const lng = set.lon0 + x / kx, lat = set.lat0 + y / KY;
    out[0] = (lng - centre.lng) * rad * R * c;
    out[1] = (my(lat) - y0) * R * c;
  };
}
