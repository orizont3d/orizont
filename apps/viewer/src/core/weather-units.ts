// Units and their words. Pure. A value that is missing is said as "no data", never as 0. Temperature in degrees
// Celsius (ANM's unit), wind in m/s, rain in mm; Fahrenheit, km/h and mph only for display.
import type { Lang } from '@orizont3d/viewer/core/types';

export type TempUnit = 'C' | 'F';
export const NO_DATA: Record<Lang, string> = { ro: 'fără date', en: 'no data' };

const ok = (v: number | null | undefined): v is number => typeof v === 'number' && Number.isFinite(v);
export const cToF = (c: number) => (c * 9) / 5 + 32;
export const fToC = (f: number) => ((f - 32) * 5) / 9;
export const msToKmh = (ms: number) => ms * 3.6;
export const kmhToMs = (kmh: number) => kmh / 3.6;
export const msToMph = (ms: number) => ms * 2.2369362920544;
export const mmToIn = (mm: number) => mm / 25.4;

/** A number at `digits` decimals, no "-0". */
function fixed(v: number, digits: number, lang: Lang): string {
  const r = Number(v.toFixed(digits));
  const s = (Object.is(r, -0) ? 0 : r).toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: false });
  return s;
}

/** "7.5 °C" (or °F); null -> "no data". */
export function formatTemp(c: number | null | undefined, lang: Lang, unit: TempUnit = 'C', digits = 1): string {
  if (!ok(c)) return NO_DATA[lang];
  return `${fixed(unit === 'F' ? cToF(c) : c, digits, lang)} °${unit}`;
}

/** A difference of temperatures with its sign: "+0.9 °C"; null -> "no data". A difference of degrees needs no 32 offset in F. */
export function formatDelta(c: number | null | undefined, lang: Lang, unit: TempUnit = 'C', digits = 1): string {
  if (!ok(c)) return NO_DATA[lang];
  const v = unit === 'F' ? (c * 9) / 5 : c;
  const r = Number(v.toFixed(digits));
  return `${r > 0 ? '+' : r < 0 ? '-' : ''}${fixed(Math.abs(r), digits, lang)} °${unit}`;
}

/** Rain: "0 mm" under 0.05, else one decimal; null -> "no data". */
export function formatPrecip(mm: number | null | undefined, lang: Lang, unit: TempUnit = 'C'): string {
  if (!ok(mm)) return NO_DATA[lang];
  if (unit === 'F') return mmToIn(mm) < 0.005 ? '0 in' : `${fixed(mmToIn(mm), 2, lang)} in`;
  return mm < 0.05 ? '0 mm' : `${fixed(mm, 1, lang)} mm`;
}

/** Wind speed from m/s: km/h in Celsius places, mph in Fahrenheit ones; null -> "no data". */
export function formatWindSpeed(ms: number | null | undefined, lang: Lang, unit: TempUnit = 'C'): string {
  if (!ok(ms)) return NO_DATA[lang];
  return unit === 'F' ? `${Math.round(msToMph(ms))} mph` : `${Math.round(msToKmh(ms))} km/h`;
}

const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
/** The compass point of a bearing (degrees the wind blows FROM, clockwise from north). */
export const compass = (deg: number) => COMPASS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];

/** The direction the wind blows FROM, from its u (east) and v (north) components. */
export function windFromDegrees(u: number, v: number): number {
  if (u === 0 && v === 0) return 0;
  const d = (270 - (Math.atan2(v, u) * 180) / Math.PI) % 360;
  return d < 0 ? d + 360 : d;
}
