// The vehicle trajectories of the SUMO scenario (pipeline/sources/traffic_sumo.py, format SMT1), decoded and read as a
// pure function of time: `positionsAt(tracks, tau)` gives the same positions for the same tau, in Play and in the
// export (no clock, no random). A SCENARIO, NOT A MEASUREMENT. The file is gzip; the caller inflates it
// (DecompressionStream) and passes the bytes here.
//
// Layout (little-endian): b"SMT1", u32 vehicles, f64 lon0, f64 lat0, f32 q (metres per unit); per vehicle u32 n, i32 t0
// (tenths of a second), i32 x0, i32 y0 (units q east / north of the origin), then n-1 steps of (u16 dt tenths of a second,
// i16 dx, i16 dy). x = (lon - lon0) x 111320 x cos(lat0), y = (lat - lat0) x 111320.

export interface Track { t: Float64Array; x: Float64Array; y: Float64Array }
export interface TrackSet { lon0: number; lat0: number; q: number; tracks: Track[] }

const KY = 111_320;

export function decodeTracks(buf: ArrayBuffer): TrackSet {
  const v = new DataView(buf);
  const magic = String.fromCharCode(v.getUint8(0), v.getUint8(1), v.getUint8(2), v.getUint8(3));
  if (magic !== 'SMT1') throw new Error('not an SMT1 file');
  const count = v.getUint32(4, true);
  const lon0 = v.getFloat64(8, true);
  const lat0 = v.getFloat64(16, true);
  const q = v.getFloat32(24, true);
  let pos = 28;
  const tracks: Track[] = [];
  for (let i = 0; i < count; i++) {
    const n = v.getUint32(pos, true);
    let ct = v.getInt32(pos + 4, true);
    let cx = v.getInt32(pos + 8, true);
    let cy = v.getInt32(pos + 12, true);
    pos += 16;
    const t = new Float64Array(n), x = new Float64Array(n), y = new Float64Array(n);
    t[0] = ct / 10; x[0] = cx * q; y[0] = cy * q;
    for (let k = 1; k < n; k++) {
      ct += v.getUint16(pos, true);
      cx += v.getInt16(pos + 2, true);
      cy += v.getInt16(pos + 4, true);
      pos += 6;
      t[k] = ct / 10; x[k] = cx * q; y[k] = cy * q;
    }
    tracks.push({ t, x, y });
  }
  return { lon0, lat0, q, tracks };
}

/** Index of the last sample at or before tau (binary search); -1 when tau is before the first. */
function lastAtOrBefore(t: Float64Array, tau: number): number {
  let lo = 0, hi = t.length - 1;
  if (tau < t[0]) return -1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (t[mid] <= tau) lo = mid; else hi = mid - 1;
  }
  return lo;
}

/** The position of one track at tau (local metres), or null outside it. Linear between the kept points. */
export function positionAt(track: Track, tau: number): { x: number; y: number; heading: number } | null {
  const n = track.t.length;
  if (n < 2 || tau < track.t[0] || tau > track.t[n - 1]) return null;
  const i = Math.min(lastAtOrBefore(track.t, tau), n - 2);
  const dt = Math.max(track.t[i + 1] - track.t[i], 1e-9);
  const f = (tau - track.t[i]) / dt;
  const dx = track.x[i + 1] - track.x[i], dy = track.y[i + 1] - track.y[i];
  return { x: track.x[i] + f * dx, y: track.y[i] + f * dy, heading: Math.atan2(dy, dx) };
}

/** All vehicles on the road at tau, as [x, y, heading] triples packed in a Float32Array (for the instance matrices). */
export function positionsAt(set: TrackSet, tau: number): Float32Array {
  const out: number[] = [];
  for (const tr of set.tracks) {
    const p = positionAt(tr, tau);
    if (p) out.push(p.x, p.y, p.heading);
  }
  return Float32Array.from(out);
}

/** Local metres to lon / lat (the inverse of what the pipeline applied). */
export function toLonLat(set: TrackSet, x: number, y: number): [number, number] {
  return [set.lon0 + x / (KY * Math.cos((set.lat0 * Math.PI) / 180)), set.lat0 + y / KY];
}
