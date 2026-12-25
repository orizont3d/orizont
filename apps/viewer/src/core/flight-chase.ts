// The chase camera behind a REAL flight: a track of the day's air traffic (ADS-B, the aircraft's own code replaced
// by an anonymous one; an airline's public flight number kept) turned into a recording the export replays with its
// chase camera (core/drive.ts), a little above and behind the plane. The plane's place, height and speed are the
// track's, interpolated between its points; the heading is smoothed over two seconds (the camera's inertia). The
// clip says which flight and where the data comes from.
import type { Recording, Vehicle } from './drive';

/** [lng, lat, altitude m, ground speed m/s, seconds since UTC midnight] */
export type TrackPoint = [number, number, number | null, number | null, number];
export interface FlightTrack { id: string; day: string; kind: 'airline' | 'ga'; flight: string | null; pts: TrackPoint[] }

const RAD = Math.PI / 180;
const local = (o: [number, number], lng: number, lat: number): [number, number] => [(lng - o[0]) * Math.cos(o[1] * RAD) * 111320, (lat - o[1]) * 111320];
const metres = (a: TrackPoint, b: [number, number]) => Math.hypot((a[0] - b[0]) * Math.cos(b[1] * RAD) * 111320, (a[1] - b[1]) * 111320);

/** The track to follow: the one passing closest to `centre`, favouring low flight (below 4 km, near the city). */
export function pickTrack(tracks: FlightTrack[], centre: [number, number]): FlightTrack | null {
  let best: FlightTrack | null = null, score = Infinity;
  for (const t of tracks) {
    if (t.pts.length < 4) continue;
    for (const p of t.pts) {
      const s = metres(p, centre) + ((p[2] ?? 9000) > 4000 ? 20000 : 0);
      if (s < score) { score = s; best = t; }
    }
  }
  return best;
}

/** The track as a recording of `seconds` (real time) at `rate` frames a second, centred on its pass closest to
 *  `centre`; null when the track has too few timed points. */
export function recordingFromTrack(track: FlightTrack, centre: [number, number], seconds = 20, rate = 30): Recording | null {
  const pts = track.pts.filter((p, i, a) => i === 0 || p[4] > a[i - 1][4]);
  if (pts.length < 2) return null;
  const closest = pts.reduce((b, p) => (metres(p, centre) < metres(b, centre) ? p : b), pts[0]);
  const t0 = Math.max(pts[0][4], Math.min(pts[pts.length - 1][4] - seconds, closest[4] - seconds / 2));
  const t1 = Math.min(pts[pts.length - 1][4], t0 + seconds);
  const at = (t: number): [number, number, number, number] => {
    let i = 1;
    while (i < pts.length - 1 && pts[i][4] < t) i++;
    const a = pts[i - 1], b = pts[i], k = Math.min(1, Math.max(0, (t - a[4]) / Math.max(1e-6, b[4] - a[4])));
    const alt = (a[2] ?? b[2] ?? 0) + ((b[2] ?? a[2] ?? 0) - (a[2] ?? b[2] ?? 0)) * k;
    const gs = (a[3] ?? b[3] ?? 0) + ((b[3] ?? a[3] ?? 0) - (a[3] ?? b[3] ?? 0)) * k;
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, alt, gs];
  };
  const s0 = at(t0);
  const origin: [number, number] = [s0[0], s0[1]];
  const frames: Vehicle[] = [];
  for (let f = 0; f <= Math.round((t1 - t0) * rate); f++) {
    const t = t0 + f / rate;
    const [lng, lat, alt, gs] = at(t);
    const [ax, ay] = local(origin, ...(at(t - 1).slice(0, 2) as [number, number]));
    const [bx, by] = local(origin, ...(at(t + 1).slice(0, 2) as [number, number]));
    const [x, y] = local(origin, lng, lat);
    const heading = ((Math.atan2(bx - ax, by - ay) / RAD) + 360) % 360;
    frames.push({ x, y, alt, heading, speed: gs });
  }
  return { origin, kind: 'plane', rate, frames, route: pts.map((p) => [p[0], p[1]] as [number, number]) };
}

/** "Real flight DLH5PJ · ADS-B (adsb.lol) · 2026-10-14 14:05 UTC"; an aircraft without a public flight number is
 *  "anonymous". */
export function flightLabel(track: FlightTrack, startS: number, lang: 'ro' | 'en'): string {
  const hm = `${String(Math.floor(startS / 3600) % 24).padStart(2, '0')}:${String(Math.floor(startS / 60) % 60).padStart(2, '0')} UTC`;
  const name = track.kind === 'airline' && track.flight ? track.flight : (lang === 'ro' ? 'anonim' : 'anonymous');
  return lang === 'ro' ? `Zbor real ${name} · ADS-B (adsb.lol) · ${track.day} ${hm}` : `Real flight ${name} · ADS-B (adsb.lol) · ${track.day} ${hm}`;
}
