// The ride along a route, synchronised with a 360 film: pure pieces, tested.
// - One clock of the app drives everything; the video follows it (drift correction) or is sent to it (seek).
// - The position comes from the time through the distance fraction, so it does not move while the rider stops.
// - The stage is one value: 'map' | 'split' | 'sphere'.

export interface TrackPoint { lng: number; lat: number; ele: number | null; t: number } // t in seconds from the start
export interface Track { points: TrackPoint[]; dist: number[]; total: number; duration: number }

const R = 6371008.8;
const rad = (d: number) => d * Math.PI / 180;
export function metres(a: { lng: number; lat: number }, b: { lng: number; lat: number }): number {
  const p1 = rad(a.lat), p2 = rad(b.lat);
  const h = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function makeTrack(points: TrackPoint[]): Track {
  const dist = [0];
  for (let i = 1; i < points.length; i++) dist.push(dist[i - 1] + metres(points[i - 1], points[i]));
  return { points, dist, total: dist[dist.length - 1], duration: points.length ? points[points.length - 1].t - points[0].t : 0 };
}

/** Where the rider is at a time (seconds from the start): interpolated between the two fixes around it. */
export function at(track: Track, t: number): { lng: number; lat: number; ele: number | null; d: number; i: number } {
  const p = track.points;
  if (!p.length) return { lng: 0, lat: 0, ele: null, d: 0, i: 0 };
  const T = Math.max(p[0].t, Math.min(p[p.length - 1].t, p[0].t + t));
  let lo = 0, hi = p.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (p[mid].t <= T) lo = mid; else hi = mid; }
  const a = p[lo], b = p[hi];
  const k = b.t > a.t ? (T - a.t) / (b.t - a.t) : 0;
  const ele = a.ele !== null && b.ele !== null ? a.ele + (b.ele - a.ele) * k : a.ele ?? b.ele;
  return { lng: a.lng + (b.lng - a.lng) * k, lat: a.lat + (b.lat - a.lat) * k, ele, d: track.dist[lo] + (track.dist[hi] - track.dist[lo]) * k, i: lo };
}

/** The point `ahead` metres further along the route (for the camera's heading), or the last one. */
export function aheadOf(track: Track, d: number, ahead: number): { lng: number; lat: number } {
  const target = Math.min(track.total, d + ahead);
  let i = 0;
  while (i < track.dist.length - 1 && track.dist[i + 1] < target) i++;
  const a = track.points[i], b = track.points[Math.min(i + 1, track.points.length - 1)];
  const seg = track.dist[Math.min(i + 1, track.dist.length - 1)] - track.dist[i];
  const k = seg > 0 ? (target - track.dist[i]) / seg : 0;
  return { lng: a.lng + (b.lng - a.lng) * k, lat: a.lat + (b.lat - a.lat) * k };
}

/** Compass bearing (degrees) from a to b. */
export function bearing(a: { lng: number; lat: number }, b: { lng: number; lat: number }): number {
  const y = Math.sin(rad(b.lng - a.lng)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lng - a.lng));
  return ((Math.atan2(y, x) * 180 / Math.PI) + 360) % 360;
}

/**
 * What the video should do this frame, given the clock's target and the video's position (seconds):
 * a jump of the target bigger than `jump` since the last frame is a SEEK (obeyed at once, even while buffering);
 * otherwise, while playing, a DRIFT correction only past `drift` and at most once per `interval`; nothing while buffering.
 */
export function videoAction(o: { target: number; lastTarget: number; position: number; playing: boolean; buffering: boolean; sinceLastFix: number },
  limits = { jump: 0.35, drift: 0.5, interval: 1, epsilon: 0.08 }): 'none' | 'seek' | 'correct' {
  if (Math.abs(o.target - o.lastTarget) > limits.jump) return 'seek';
  if (o.buffering) return 'none';
  const off = Math.abs(o.position - o.target);
  if (!o.playing) return off > limits.epsilon ? 'seek' : 'none';
  return off > limits.drift && o.sinceLastFix >= limits.interval ? 'correct' : 'none';
}

export type Stage = 'map' | 'split' | 'sphere';
/** The stage after a request, and whether the clock must be pinned to 1x (a 360 film cannot run faster). */
export function nextStage(current: Stage, request: 'toggle-sphere' | 'toggle-split' | 'close', hasVideo: boolean): { stage: Stage; pinRate: boolean } {
  let stage: Stage = current;
  if (!hasVideo) stage = 'map';
  else if (request === 'close') stage = 'map';
  else if (request === 'toggle-sphere') stage = current === 'sphere' ? 'map' : 'sphere';
  else stage = current === 'split' ? 'map' : 'split';
  return { stage, pinRate: stage !== 'map' };
}

/** A GPX text to track points (trkpt with lat / lon, ele and time), times in seconds from the first fix. */
export function parseGpx(text: string): TrackPoint[] {
  const out: TrackPoint[] = [];
  const re = /<trkpt[^>]*lat="([-\d.]+)"[^>]*lon="([-\d.]+)"[^>]*>([\s\S]*?)<\/trkpt>/g;
  let m: RegExpExecArray | null;
  let t0: number | null = null;
  while ((m = re.exec(text))) {
    const ele = /<ele>([-\d.]+)<\/ele>/.exec(m[3]);
    const time = /<time>([^<]+)<\/time>/.exec(m[3]);
    const ms = time ? Date.parse(time[1]) : NaN;
    if (t0 === null && !Number.isNaN(ms)) t0 = ms;
    out.push({ lat: Number(m[1]), lng: Number(m[2]), ele: ele ? Number(ele[1]) : null, t: t0 !== null && !Number.isNaN(ms) ? (ms - t0) / 1000 : out.length });
  }
  return out;
}

/**
 * Google Maps Timeline exported from the phone (since 2024 the Timeline lives on the device: Maps > Your Timeline >
 * Settings > Export Timeline data -> Timeline.json), and the older Takeout `Records.json`, to track points of one day
 * window [from, to] (ms). The points are sparse (a fix every minute or two): the ride says the route is reconstructed.
 */
export function parseTimeline(json: unknown, from: number, to: number): TrackPoint[] {
  const raw: { lat: number; lng: number; ms: number }[] = [];
  const geo = (s: string) => { const m = /(-?\d+(?:\.\d+)?)°?,\s*(-?\d+(?:\.\d+)?)/.exec(s.replace('geo:', '')); return m ? [Number(m[1]), Number(m[2])] : null; };
  const j = json as Record<string, unknown>;
  for (const seg of (j.semanticSegments as Record<string, unknown>[] | undefined) ?? []) {
    for (const p of (seg.timelinePath as { point: string; time: string }[] | undefined) ?? []) {
      const ll = geo(p.point);
      if (ll) raw.push({ lat: ll[0], lng: ll[1], ms: Date.parse(p.time) });
    }
  }
  for (const r of (j.rawSignals as Record<string, unknown>[] | undefined) ?? []) {
    const pos = r.position as { LatLng?: string; timestamp?: string } | undefined;
    const ll = pos?.LatLng ? geo(pos.LatLng) : null;
    if (ll && pos?.timestamp) raw.push({ lat: ll[0], lng: ll[1], ms: Date.parse(pos.timestamp) });
  }
  for (const l of (j.locations as { latitudeE7?: number; longitudeE7?: number; timestamp?: string }[] | undefined) ?? []) {
    if (l.latitudeE7 !== undefined && l.longitudeE7 !== undefined && l.timestamp) raw.push({ lat: l.latitudeE7 / 1e7, lng: l.longitudeE7 / 1e7, ms: Date.parse(l.timestamp) });
  }
  const day = raw.filter((p) => Number.isFinite(p.ms) && p.ms >= from && p.ms <= to).sort((a, b) => a.ms - b.ms);
  const t0 = day[0]?.ms ?? 0;
  return day.filter((p, i) => i === 0 || p.ms !== day[i - 1].ms).map((p) => ({ lat: p.lat, lng: p.lng, ele: null, t: (p.ms - t0) / 1000 }));
}

/** The start of an Insta360 recording from its file name (VID_20260731_171708_00_031.insv -> local 2026-07-31 17:17:08). */
export function insta360Start(name: string): { date: string; time: string } | null {
  const m = /(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})/.exec(name);
  return m ? { date: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[4]}:${m[5]}:${m[6]}` } : null;
}

export interface ProfilePoint { d: number; ele: number | null }

/** The elevation along the route at `n` + 1 evenly spaced distances (metres from the start), read from the fixes'
 *  `ele`; a stretch without elevation stays null (no guess). Empty for an empty route. */
export function elevationProfile(track: Track, n = 120): ProfilePoint[] {
  const p = track.points;
  if (p.length < 2 || track.total <= 0) return [];
  const out: ProfilePoint[] = [];
  let i = 0;
  for (let k = 0; k <= n; k++) {
    const d = (k / n) * track.total;
    while (i < p.length - 2 && track.dist[i + 1] < d) i++;
    const a = p[i], b = p[i + 1], seg = track.dist[i + 1] - track.dist[i];
    const f = seg > 0 ? (d - track.dist[i]) / seg : 0;
    out.push({ d, ele: a.ele !== null && b.ele !== null ? a.ele + (b.ele - a.ele) * f : null });
  }
  return out;
}

export interface Stop { t: number; d: number; seconds: number; lng: number; lat: number }

/** The stops of a recorded route: stretches where the rider moved slower than `speed` m/s for at least `minSeconds`
 *  (t = seconds from the start where the stop begins, d = metres along the route). A route at a steady speed has none. */
export function stops(track: Track, minSeconds = 60, speed = 1): Stop[] {
  const p = track.points, out: Stop[] = [];
  if (p.length < 2) return out;
  let start = -1;
  const close = (end: number) => {
    const seconds = p[end].t - p[start].t;
    if (seconds >= minSeconds) out.push({ t: p[start].t - p[0].t, d: track.dist[start], seconds, lng: p[start].lng, lat: p[start].lat });
    start = -1;
  };
  for (let i = 1; i < p.length; i++) {
    const dt = p[i].t - p[i - 1].t;
    const slow = dt > 0 && (track.dist[i] - track.dist[i - 1]) / dt < speed;
    if (slow && start < 0) start = i - 1;
    if (!slow && start >= 0) close(i - 1);
  }
  if (start >= 0) close(p.length - 1);
  return out;
}
