import { type Place } from '../../core/types';
import { wallClock } from '../../core/time';
import { cloudSnapshots, realClouds } from './real-weather-flags';

/** The wind at 10 m at the clock's hour from the place's snapshot, once loaded; null otherwise. */
export function wind10Now(place: Place, t?: string) {
  // Without a set time the clock shows now: the place's local hour.
  const now = () => { const w = wallClock(new Date(), place.timezone); return `${w.date}T${String(w.hours).padStart(2, '0')}:00`; };
  return realClouds?.wind10At(cloudSnapshots.get(place.id), t ?? now()) ?? null;
}
