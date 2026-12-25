// The real sky at the clock's hour: the cloud cover and the wind at 850 hPa from the place's Open-Meteo
// snapshot (pipeline/sources/clouds_openmeteo.py), turned into the sprite field's coverage, deck height and drift. Pure:
// the hour comes from the clock's `t` (an export passes the clip's), never from the wall clock.

/** clouds.json: an hourly grid in the place's local time, from `start`. */
export interface CloudSnapshot {
  start: string; hours: number;
  cover: (number | null)[]; low: (number | null)[]; mid: (number | null)[]; high: (number | null)[];
  wind_kmh: (number | null)[]; wind_from: (number | null)[];
  /** Air temperature at 2 m, degrees C. */
  temp_c?: (number | null)[];
  /** Rain and showers in the hour (mm), snowfall in the hour (cm), snow on the ground (m): snapshots on. */
  rain_mm?: (number | null)[]; showers_mm?: (number | null)[]; snow_cm?: (number | null)[]; snow_depth_m?: (number | null)[];
  /** The wind at 10 m, km/h and where it blows from. */
  wind10_kmh?: (number | null)[]; wind10_from?: (number | null)[];
}

/** The weather at the clock's hour: what fell in it, whether the streets are still wet, the snow lying. */
export interface RealWeather { hour: string; rainMm: number; snowCm: number; wet: boolean; snowDepthM: number }

/** Rain from 0.1 mm in an hour is rain; the streets stay wet for the two hours after it (a model, said so). */
export const RAIN_MM = 0.1, SNOW_CM = 0.05, WET_HOURS = 2;

export interface RealClouds {
  /** The hour used ('YYYY-MM-DDTHH:00'), for the credit line. */
  hour: string;
  coverage: number; altitude: number; drift: number; wind: number;
}

/** Height of the deck the sprites stand for: low clouds as before, a mid deck higher when it carries more. */
export const LOW_DECK_M = 1500, MID_DECK_M = 3500;

/** The index of the hour nearest local time `t` in the snapshot, or -1 (no clock, outside it). */
function hourIndex(snap: CloudSnapshot, t: string): number {
  const i = Math.round((minutes(t.length >= 16 ? t.slice(0, 16) : `${t.slice(0, 13)}:00`) - minutes(snap.start)) / 60);
  return i < 0 || i >= snap.hours ? -1 : i;
}

/** The wind at 10 m at the clock's hour: its speed and where it blows from; null without one (the flags then hang
 *  still, said so). */
export function wind10At(snap: CloudSnapshot | null | undefined, t: string | undefined): { kmh: number; from: number } | null {
  if (!snap?.wind10_kmh || !snap.wind10_from || !t || t.length < 13) return null;
  const i = hourIndex(snap, t);
  const kmh = i < 0 ? null : snap.wind10_kmh[i], from = i < 0 ? null : snap.wind10_from[i];
  return kmh === null || kmh === undefined || from === null || from === undefined ? null : { kmh, from };
}

/** The air temperature at the clock's hour, rounded to a degree; null without one (null over wrong). */
export function temperatureAt(snap: CloudSnapshot | null | undefined, t: string | undefined): number | null {
  if (!snap?.temp_c || !t || t.length < 13) return null;
  const i = hourIndex(snap, t);
  const v = i < 0 ? null : snap.temp_c[i];
  return v === null || v === undefined ? null : Math.round(v);
}

const minutes = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10), +iso.slice(11, 13), +iso.slice(14, 16)) / 60000;

/** The sky at local time `t` ('YYYY-MM-DDTHH:MM'): the nearest hour of the snapshot; null without a clock, outside the
 *  snapshot or where the cover is missing (null over wrong: the manual sky stays). */
export function cloudsAt(snap: CloudSnapshot | null | undefined, t: string | undefined): RealClouds | null {
  if (!snap || !t || t.length < 13) return null;
  const i = hourIndex(snap, t);
  if (i < 0) return null;
  const cover = snap.cover[i];
  if (cover === null || cover === undefined) return null;
  const low = snap.low[i] ?? 0, mid = snap.mid[i] ?? 0;
  const kmh = snap.wind_kmh[i], from = snap.wind_from[i];
  const at = new Date((minutes(snap.start) + i * 60) * 60000).toISOString().slice(0, 13);
  return {
    hour: `${at}:00`,
    coverage: Math.min(1, Math.max(0, cover / 100)),
    altitude: mid > low ? MID_DECK_M : LOW_DECK_M,
    // Open-Meteo gives where the wind blows FROM; the sprites drift where it blows TO.
    drift: kmh === null ? 0 : kmh / 3.6,
    wind: from === null ? 0 : (from + 180) % 360,
  };
}

/** The rain, the snow and the wet streets at local time `t`; null without a clock, outside the snapshot, or in a
 *  snapshot without precipitation (null over wrong: the manual look stays). A missing hour counts as dry. */
export function weatherAt(snap: CloudSnapshot | null | undefined, t: string | undefined): RealWeather | null {
  if (!snap?.rain_mm || !t || t.length < 13) return null;
  const i = hourIndex(snap, t);
  if (i < 0) return null;
  const rainOf = (k: number) => (k < 0 ? 0 : (snap.rain_mm?.[k] ?? 0) + (snap.showers_mm?.[k] ?? 0));
  const rainMm = rainOf(i);
  let wet = false;
  for (let k = i; k >= Math.max(0, i - WET_HOURS); k--) if (rainOf(k) >= RAIN_MM) wet = true;
  const at = new Date((minutes(snap.start) + i * 60) * 60000).toISOString().slice(0, 13);
  return { hour: `${at}:00`, rainMm, snowCm: snap.snow_cm?.[i] ?? 0, wet, snowDepthM: snap.snow_depth_m?.[i] ?? 0 };
}

/** Is there real fog at local time `t`? True for the WMO codes 45 / 48 or a visibility under 1 km; null when the
 *  snapshot does not carry them (an older snapshot) or the hour is outside it: no fog is invented. */
export function fogAt(snap: (CloudSnapshot & { code?: (number | null)[]; visibility_m?: (number | null)[] }) | null | undefined, t: string | undefined): boolean | null {
  if (!snap || !t || t.length < 13 || (!snap.code && !snap.visibility_m)) return null;
  const i = hourIndex(snap, t);
  if (i < 0) return null;
  const code = snap.code?.[i], vis = snap.visibility_m?.[i];
  if (code === undefined && vis === undefined) return null;
  return code === 45 || code === 48 || (typeof vis === 'number' && vis < 1000);
}

/** Is the sky really overcast at local time `t`? Cloud cover of 85 % or more; null outside the snapshot. */
export function overcastAt(snap: CloudSnapshot | null | undefined, t: string | undefined): boolean | null {
  if (!snap || !t || t.length < 13) return null;
  const i = hourIndex(snap, t);
  if (i < 0) return null;
  const cover = snap.cover[i];
  return cover === null || cover === undefined ? null : cover >= 85;
}
