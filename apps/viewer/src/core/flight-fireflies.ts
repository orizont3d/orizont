export interface FlightFirefliesLook {
  enabled: boolean;
  /** Mean metres between two fireflies on a track (each gap 0.5 .. 1.5 of it, by its seed). */
  spacing: number;
  /** Mean speed along the track, m/s (each track 0.8 .. 1.2 of it). */
  speed: number;
  /** Size in pixels, each firefly 0.75 .. 1.25 of it. */
  size: number;
  color: string;
  /** Fireflies at most. */
  max: number;
  /** One firefly per recorded flight (track), crossing its track about once in `cross` seconds
   *  (0.8 .. 1.2 of it, by the track), from its own phase; 0 = the stream (spacing, speed). */
  cross?: number;
}
export const FLIGHT_FIREFLIES: FlightFirefliesLook = { enabled: false, spacing: 25000, speed: 1500, size: 16, color: '#dfeaff', max: 6000 };

const frac = (x: number) => x - Math.floor(x);
export const rnd = (seed: number, k: number) => frac(Math.sin(seed * 127.1 + k * 311.7) * 43758.5453);

export interface Track { pts: [number, number][]; cum: number[]; length: number; seed: number }
/** A polyline's cumulative lengths. */
export function trackOf(pts: [number, number][], seed: number): Track {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, cum, length: cum[cum.length - 1], seed };
}
/** The point `d` metres along a track. */
export function pointAt(t: Track, d: number): [number, number] {
  let i = 1; while (i < t.cum.length - 1 && t.cum[i] < d) i++;
  const a = t.cum[i - 1], b = t.cum[i], k = b > a ? (d - a) / (b - a) : 0;
  return [t.pts[i - 1][0] + (t.pts[i][0] - t.pts[i - 1][0]) * k, t.pts[i - 1][1] + (t.pts[i][1] - t.pts[i - 1][1]) * k];
}

export interface FlightFirefly { x: number; y: number; scale: number; phase: number; alpha: number }
/** The fireflies on the tracks at time `time` (s): on each track a stream of fireflies moving at the track's own speed
 *  the way its points go, with uneven gaps (0.5 .. 1.5 of the spacing; 16 gaps repeating per track, so a run never
 *  ends and nothing jumps), entering at the start and leaving at the end; the same time gives the same frame. */
/** `echo`: a short trail of `echo.n` fainter, smaller points every `echo.step` metres behind each firefly (100 % ->
 *  30 % of its size, alpha down to 10 %), on the track; none without it. */
export function flightFireflies(tracks: Track[], time: number, look: FlightFirefliesLook, echo?: { n: number; step: number }): FlightFirefly[] {
  const out: FlightFirefly[] = [];
  const N = 16;
  for (const t of tracks) {
    if (!(t.length > 0) || out.length >= look.max) continue;
    if (look.cross && look.cross > 0) {
      // one firefly on this flight: its own phase along the track, its own pace (the track in ~cross seconds)
      const v = (t.length / look.cross) * (0.8 + 0.4 * rnd(t.seed, 1));
      const d = (rnd(t.seed, 2) * t.length + time * v) % t.length;
      // No jump from the end back to the start: it fades out near the end and in near the start
      const edge = Math.max(1, t.length * 0.08), fade = Math.min(1, d / edge, (t.length - d) / edge);
      const [x, y] = pointAt(t, d), scale = 0.75 + 0.5 * rnd(t.seed, 100), phase = rnd(t.seed, 200) * Math.PI * 2;
      out.push({ x, y, scale, phase, alpha: fade });
      for (let e = 1; echo && e <= echo.n && out.length < look.max; e++) {
        const de = d - e * echo.step;
        if (de < 0) break;
        const [ex, ey] = pointAt(t, de), k = e / echo.n;
        out.push({ x: ex, y: ey, scale: scale * (1 - 0.7 * k), phase, alpha: (1 - 0.9 * k) * fade });
      }
      continue;
    }
    const v = look.speed * (0.8 + 0.4 * rnd(t.seed, 1));
    const gaps = Array.from({ length: N }, (_, k) => look.spacing * (0.5 + rnd(t.seed, 10 + k)));
    const part = [0]; for (const g of gaps) part.push(part[part.length - 1] + g);
    const P = part[N];
    const X = time * v + rnd(t.seed, 2) * P;          // how far firefly 0 has gone
    // firefly j sits at X - (floor(j / N) * P + part[j mod N]); only those on the track
    const jFrom = Math.floor((X - t.length) / P) * N, jTo = (Math.floor(X / P) + 1) * N;
    for (let j = Math.max(jFrom, -1e9); j <= jTo && out.length < look.max; j++) {
      const m = ((j % N) + N) % N, d = X - (Math.floor(j / N) * P + part[m]);
      if (d < 0 || d > t.length) continue;
      const [x, y] = pointAt(t, d), scale = 0.75 + 0.5 * rnd(t.seed, 100 + m), phase = rnd(t.seed, 200 + m) * Math.PI * 2;
      out.push({ x, y, scale, phase, alpha: 1 });
      for (let e = 1; echo && e <= echo.n && out.length < look.max; e++) {
        const de = d - e * echo.step;
        if (de < 0) break;
        const [ex, ey] = pointAt(t, de), k = e / echo.n;
        out.push({ x: ex, y: ey, scale: scale * (1 - 0.7 * k), phase, alpha: 1 - 0.9 * k });
      }
    }
  }
  return out;
}
