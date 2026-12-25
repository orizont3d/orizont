import { type Place } from '../../core/types';
import { wallClock } from '../../core/time';

/** The clock's seconds after midnight: its set time, or now in the place's zone. */
export function clockSeconds(place: Place, t?: string) {
  if (t && t.length >= 16) return Number(t.slice(11, 13)) * 3600 + Number(t.slice(14, 16)) * 60;
  const w = wallClock(new Date(), place.timezone);
  return w.hours * 3600 + w.minutes * 60;
}
