// Sun events for the time control: the moment shown and the nearest sunrise / sunset, from suncalc.
import { getPosition, getTimes } from 'suncalc';
import { placeTime, wallClock } from './time';
import type { Lang, Place } from './types';

const T = {
  ro: { sunsetIn: 'apus în', sunsetAgo: 'apus', sunriseIn: 'răsărit în', sunriseAgo: 'răsărit', h: 'h', min: 'min', skyByHour: 'cerul urmează ora' },
  en: { sunsetIn: 'sunset in', sunsetAgo: 'sunset', sunriseIn: 'sunrise in', sunriseAgo: 'sunrise', h: 'h', min: 'min', skyByHour: 'the sky follows the hour' },
};

/** The moment shown: the story's local time, or now in the place's zone. */
export function current(place: Place, t?: string): { date: string; hours: number; minutes: number; instant: Date } {
  if (t) return { date: t.slice(0, 10), hours: Number(t.slice(11, 13)), minutes: Number(t.slice(14, 16)), instant: placeTime(t, place.timezone) };
  const now = new Date();
  return { ...wallClock(now, place.timezone), instant: now };
}

/** "sunset +12 min" / "sunrise in 2 h 05 min": the nearest sun event, from suncalc. */
export function sunLabel(place: Place, t: string | undefined, lang: Lang): string {
  const tr = T[lang];
  const { instant } = current(place, t);
  const times = getTimes(instant, place.center[1], place.center[0]);
  const events = ([[times.sunrise, tr.sunriseIn, tr.sunriseAgo], [times.sunset, tr.sunsetIn, tr.sunsetAgo]] as [Date | null, string, string][]).filter((e): e is [Date, string, string] => e[0] instanceof Date);
  const nearest = events.map(([d, before, after]) => ({ d, before, after, delta: (d.getTime() - instant.getTime()) / 60000 })).sort((a, b) => Math.abs(a.delta) - Math.abs(b.delta))[0];
  if (!nearest || Number.isNaN(nearest.delta)) return '';
  const abs = Math.abs(Math.round(nearest.delta));
  const span = abs >= 60 ? `${Math.floor(abs / 60)} ${tr.h} ${String(abs % 60).padStart(2, '0')} ${tr.min}` : `${abs} ${tr.min}`;
  return nearest.delta >= 0 ? `${nearest.before} ${span}` : `${nearest.after} +${span}`;
}


/** On a dark theme by day the map is dark but the sky (and the light) follow the real sun: say so next to the
 *  time, so a blue sky over a night map reads as the hour, not as a fault. Empty otherwise. */
export function skyNote(place: Place, t: string | undefined, mode: 'light' | 'dark', lang: Lang): string {
  if (mode !== 'dark') return '';
  const { instant } = current(place, t);
  return getPosition(instant, place.center[1], place.center[0]).altitude > 0 ? T[lang].skyByHour : '';
}

/** The real sun for the place at the moment shown: degrees above the horizon and from north, clockwise (suncalc 2). */
export function sunPlace(place: Place, t?: string): { altitude: number; azimuth: number } {
  const p = getPosition(current(place, t).instant, place.center[1], place.center[0]);
  return { altitude: p.altitude, azimuth: ((p.azimuth % 360) + 360) % 360 };
}

export interface SunTick { id: 'sunrise' | 'noon' | 'sunset'; hours: number; label: string }

/** Sunrise, solar noon and sunset of the day shown, as hours on the slider (none for a polar day / night). */
export function sunTicks(place: Place, t?: string): SunTick[] {
  const { instant } = current(place, t);
  const times = getTimes(instant, place.center[1], place.center[0]);
  const out: SunTick[] = [];
  for (const [id, d] of [['sunrise', times.sunrise], ['noon', times.solarNoon], ['sunset', times.sunset]] as const) {
    if (!(d instanceof Date) || Number.isNaN(d.getTime())) continue;
    const w = wallClock(d, place.timezone);
    out.push({ id, hours: w.hours + w.minutes / 60, label: `${String(w.hours).padStart(2, '0')}:${String(w.minutes).padStart(2, '0')}` });
  }
  return out;
}

export type LightId = 'sunrise' | 'morning' | 'noon' | 'golden' | 'sunset' | 'night';
export interface LightStop { id: LightId; hours: number; label: string }

/** The light of the day in one row (element 7): the real Sun's moments of the day shown, each a local time to jump
 *  to: sunrise, the morning's soft light (golden hour ends), solar noon, the evening's golden hour, sunset, night (the
 *  end of nautical dusk: a dark sky the same evening, where astronomical night would fall after midnight in summer).
 *  A moment the Sun does not reach that day (polar day / night, white nights) is left out. */
export function lightStops(place: Place, t?: string): LightStop[] {
  const { instant } = current(place, t);
  const times = getTimes(instant, place.center[1], place.center[0]);
  const at: [LightId, Date | null][] = [['sunrise', times.sunrise], ['morning', times.goldenHourEnd], ['noon', times.solarNoon], ['golden', times.goldenHour], ['sunset', times.sunset], ['night', times.nauticalDusk]];
  return at.filter((e): e is [LightId, Date] => e[1] instanceof Date && !Number.isNaN(e[1].getTime())).map(([id, d]) => {
    const w = wallClock(d, place.timezone);
    return { id, hours: w.hours + w.minutes / 60, label: `${String(w.hours).padStart(2, '0')}:${String(w.minutes).padStart(2, '0')}` };
  });
}

/** The stop the hour shown sits on (within 10 minutes), if any. */
export function activeStop(stops: LightStop[], hours: number): LightId | null {
  return stops.find((s) => Math.abs(s.hours - hours) <= 10 / 60)?.id ?? null;
}
