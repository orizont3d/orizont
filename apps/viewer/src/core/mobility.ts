// Every trip of the model (pipeline/sources/mobility_day.py: scheduled public transport runs and modeled walks,
// never tracked people) is a path with a start and an end second; the layer (three/mobility-layer.ts) draws where
// each one is at the clock's second and the stretch it has just covered. Light & dark is the thread: at night a trip
// is light on the dark (a firefly: a glowing head, a short afterglow); by day the same trip is dark on the light (an
// ink stroke of the same hue with a long tail, and its head casts a shadow away from the real Sun, long at dawn and
// dusk, short at noon). Between the two, at twilight, one turns into the other with the Sun's altitude. Pure
// functions of the clock and a seed: Play and the export draw the same frame.

export interface MobilityLook {
  enabled: boolean;
  /** The model's file under the place's data folder. */
  src: string;
  /** Which kinds are drawn. */
  walk: boolean; transit: boolean;
  /** The share of the trips drawn (thinned by index, the same ones every time). */
  share: number;
  /** The stretch behind the head, in clock seconds: at night (afterglow) and by day (ink). */
  trailNight: number; trailDay: number;
  /** How fast the tail dies (1 linear, 2 quick). */
  fade: number;
  /** The stroke's width in px: the night halo and the day ink. */
  widthNight: number; widthDay: number;
  /** The head's size in px, night (glow) and day (dot). */
  headNight: number; headDay: number;
  /** The colours of the two kinds: as light (night) and as ink (day), the same hue for the same kind. */
  walkNight: string; transitNight: string; walkDay: string; transitDay: string;
  /** Overall strength, 0..1.5. */
  intensity: number;
  /** The Sun's altitude (degrees) up to which the trips are light, and from which they are ink. */
  sunNight: number; sunDay: number;
  /** A firefly's breathing depth at night (0 = steady). */
  twinkle: number;
  /** By day, the head's shadow: the height (m) of the figure that casts it (not to scale), its longest reach (m), its strength. */
  shadowHeight: number; shadowMax: number; shadowOpacity: number;
  /** Metres above the ground. */
  lift: number;
}

export const MOBILITY: MobilityLook = {
  enabled: false, src: 'mobility-day.json', walk: true, transit: true, share: 1,
  trailNight: 480, trailDay: 1500, fade: 1.4, widthNight: 7, widthDay: 2.2, headNight: 15, headDay: 5,
  // Okabe-Ito pairs: orange for people on foot, blue for public transport; light at night, ink by day.
  walkNight: '#ffc247', transitNight: '#5cc8ff', walkDay: '#b34a00', transitDay: '#00518f',
  intensity: 1, sunNight: -6, sunDay: 3, twinkle: 0.45, shadowHeight: 30, shadowMax: 420, shadowOpacity: 0.34, lift: 2,
};

export const WALK = 0, TRANSIT = 1;
export interface Trip { path: number; t0: number; t1: number; kind: number }
export interface MobilityData {
  day: string; origin: [number, number]; q: number; paths: number[][]; trips: number[];
  counts?: { walk: number[]; transit: number[] }; profile?: number[]; meta?: Record<string, unknown>;
}

/** The model's trips, four numbers each in the file (path, start second, end second, kind). */
export function tripsOf(data: Pick<MobilityData, 'trips'>): Trip[] {
  const out: Trip[] = [];
  for (let i = 0; i + 3 < data.trips.length; i += 4) out.push({ path: data.trips[i], t0: data.trips[i + 1], t1: data.trips[i + 2], kind: data.trips[i + 3] });
  return out;
}

/** A path's points in degrees ([lng, lat] pairs) from the file's integers. */
export function pathLngLat(data: Pick<MobilityData, 'origin' | 'q'>, ints: number[]): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < ints.length; i += 2) out.push([data.origin[0] + ints[i] * data.q, data.origin[1] + ints[i + 1] * data.q]);
  return out;
}

const frac = (x: number) => x - Math.floor(x);
/** A trip's own number in 0..1 (k picks which): the same for the same trip, always. */
export const tripRnd = (i: number, k: number) => frac(Math.sin((i + 1) * 127.1 + k * 311.7) * 43758.5453);

/** Is trip `i` drawn at this `share` (0..1)? Thinned by its own number, so a smaller share is a subset of a larger one. */
export const keepTrip = (i: number, share: number) => share >= 1 || tripRnd(i, 0) < share;

/** Is the trip drawn under this look (its kind on, and kept by the share)? */
export const shownTrip = (t: Trip, i: number, look: Pick<MobilityLook, 'walk' | 'transit' | 'share'>) => (t.kind === WALK ? look.walk : look.transit) && keepTrip(i, look.share);

/** The trips starting in each hour of the day, for one kind (the model's hourly profile as it came out). */
export function startsPerHour(trips: Trip[], kind: number): number[] {
  const out = new Array<number>(24).fill(0);
  for (const t of trips) if (t.kind === kind) out[Math.floor(t.t0 / 3600) % 24]++;
  return out;
}

/** Is the trip on the way at `sec` (seconds of the day)? A run that ends past midnight is also on the way early the next day. */
export const onTheWay = (t: Trip, sec: number) => (t.t0 <= sec && sec < t.t1) || (t.t1 > 86400 && sec < t.t1 - 86400);

/** How many trips of a kind are on the way at `sec`. */
export function activeAt(trips: Trip[], sec: number, kind?: number): number {
  let n = 0;
  for (const t of trips) if ((kind === undefined || t.kind === kind) && onTheWay(t, sec)) n++;
  return n;
}

/** A trip's progress 0..1 along its path at `sec` (even speed between its two ends); null when it is not on the way. */
export function progressAt(t: Trip, sec: number): number | null {
  if (!onTheWay(t, sec)) return null;
  const s = sec < t.t0 ? sec + 86400 : sec;
  return Math.min(1, Math.max(0, (s - t.t0) / Math.max(1, t.t1 - t.t0)));
}

/** The cumulative lengths of a polyline in local metres (flat x y x y ...): one number per point, the first 0. */
export function cumulative(xy: ArrayLike<number>): Float32Array {
  const n = xy.length >> 1, out = new Float32Array(n);
  for (let i = 1; i < n; i++) out[i] = out[i - 1] + Math.hypot(xy[i * 2] - xy[i * 2 - 2], xy[i * 2 + 1] - xy[i * 2 - 1]);
  return out;
}

/** The point at share `k` (0..1) of a polyline's length (flat local metres, with its cumulative lengths). */
export function pointAt(xy: ArrayLike<number>, cum: ArrayLike<number>, k: number): [number, number] {
  const n = cum.length;
  if (n === 0) return [0, 0];
  const d = Math.min(1, Math.max(0, k)) * cum[n - 1];
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= d) lo = mid; else hi = mid; }
  const span = cum[hi] - cum[lo], f = span > 1e-6 ? (d - cum[lo]) / span : 0;
  return [xy[lo * 2] + (xy[hi * 2] - xy[lo * 2]) * f, xy[lo * 2 + 1] + (xy[hi * 2 + 1] - xy[lo * 2 + 1]) * f];
}

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** 0 = the trips are light (night), 1 = they are ink (day), by the Sun's altitude in degrees; twilight in between. */
export const dayShare = (altitude: number, look: Pick<MobilityLook, 'sunNight' | 'sunDay'>) => smooth(look.sunNight, Math.max(look.sunNight + 0.1, look.sunDay), altitude);

/** Reduced motion: the clock stands on the hour, so the map is one still frame per hour. */
export const stillSeconds = (sec: number) => Math.floor(sec / 3600) * 3600;

/** A firefly's glow at `sec` (0..1, 1 = whole): it breathes with a period of 9 to 20 clock minutes, each on its own
 *  phase; steady under reduced motion or with no twinkle. */
export function headGlow(i: number, sec: number, twinkle: number, reduced = false): number {
  if (reduced || twinkle <= 0) return 1;
  const period = 540 + tripRnd(i, 3) * 660;
  return 1 - twinkle * (0.5 + 0.5 * Math.sin((sec / period) * 6.283 + tripRnd(i, 4) * 6.283));
}

/** The head's shadow by day, in local metres (x east, y north): away from the Sun (azimuth from north, clockwise,
 *  degrees), the figure's height over the tangent of the altitude, never longer than `shadowMax`; none with the Sun down. */
export function shadowOffset(azimuth: number, altitude: number, look: Pick<MobilityLook, 'shadowHeight' | 'shadowMax'>): [number, number] {
  if (altitude <= 0 || look.shadowHeight <= 0) return [0, 0];
  const len = Math.min(look.shadowMax, look.shadowHeight / Math.tan((Math.max(0.5, altitude) * Math.PI) / 180));
  const az = (azimuth * Math.PI) / 180;
  return [-Math.sin(az) * len, -Math.cos(az) * len];
}

export interface MobilityFrame { /** The clock, seconds of the day. */ sec: number; /** 0 night .. 1 day. */ day: number; trail: number; width: number; head: number; shadow: [number, number]; still: boolean }

/** What the layer draws at a clock second under a Sun: everything a frame needs, from the look alone. */
export function mobilityFrame(sec: number, sun: { azimuth: number; altitude: number }, look: MobilityLook, reduced = false): MobilityFrame {
  const day = dayShare(sun.altitude, look), mix = (a: number, b: number) => a + (b - a) * day;
  return { sec: reduced ? stillSeconds(sec) : sec, day, trail: mix(look.trailNight, look.trailDay), width: mix(look.widthNight, look.widthDay), head: mix(look.headNight, look.headDay), shadow: shadowOffset(sun.azimuth, sun.altitude, look), still: reduced };
}

// The clip's own clock, to the frame (ui/clip-overlay/draw-clip-frame.ts sets it; the map's clock is to the minute).
let clipSec: number | null = null;
/** Set by the clip's frame: the clip's clock as seconds of the day (not rounded), or null outside a clip. */
export function setMobilityClip(sec: number | null) { clipSec = sec; }
/** The clock the layer draws: the clip's while it stands within 90 s of the map's (the same moment, finer), else the map's. */
export function mobilitySeconds(mapSec: number): number {
  if (clipSec === null) return mapSec;
  const d = Math.abs(clipSec - mapSec);
  return Math.min(d, 86400 - d) <= 90 ? clipSec : mapSec;
}
/** Zone-free milliseconds (core/sunrise-front.ts clipClockMs) to seconds of the day. */
export const secondsOfMs = (ms: number) => (((ms / 1000) % 86400) + 86400) % 86400;
