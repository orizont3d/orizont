import { type Place } from '../../core/types';
import { cloudSnapshots, loadCloudSnapshot, realClouds } from './real-weather-flags';

/** The place's weather snapshot, loaded once (points 2, 33, 36); null where it has none. */
export const snapshotOf = (place: Place) => loadCloudSnapshot(place);

/** The weather at the clock's hour from the place's snapshot, once loaded; null otherwise. */
export function weatherNow(place: Place, t?: string) {
  return realClouds?.weatherAt(cloudSnapshots.get(place.id), t) ?? null;
}
