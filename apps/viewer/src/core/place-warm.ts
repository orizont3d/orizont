// On the start globe nothing of a place is asked for (its manifest, neighbourhoods, landmarks, neighbours) until the
// visitor shows interest in it: a pointer over its point or its button, the focus on it, the search opened, or
// leaving the globe. Once warm, a place stays warm for the visit (its files are then fetched as before, and kept by
// the data layer's own cache).
import { useMemo, useSyncExternalStore } from 'react';
import type { Place } from './types';

const warm = new Set<string>();
const listeners = new Set<() => void>();
let version = 0;

/** The visitor showed interest in this place (idempotent). */
export function warmPlace(id: string): void {
  if (warm.has(id)) return;
  warm.add(id);
  version += 1;
  for (const l of listeners) l();
}
export const isWarm = (id: string): boolean => warm.has(id);
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const snapshot = () => version;

/** The place as the data hooks should read it: itself off the globe or once warm; on the globe before that, the same
 *  place with no sources (so no hook fetches one of its files), `null` for the manifest, and `live` false (the street
 *  index waits on it). */
export function usePlaceData(place: Place, onGlobe: boolean): { dataPlace: Place; manifestPlace: Place | null; live: boolean } {
  useSyncExternalStore(subscribe, snapshot, snapshot);
  const live = !onGlobe || warm.has(place.id);
  const cold = useMemo(() => ({ ...place, sources: {} }) as Place, [place]);
  return live ? { dataPlace: place, manifestPlace: place, live } : { dataPlace: cold, manifestPlace: null, live };
}
