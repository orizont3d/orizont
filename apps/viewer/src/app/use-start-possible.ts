import { useEffect, useState } from 'react';
import { dataUrl } from '@orizont3d/data/data';
import { placeIds } from '../core/config';
import { GLOBE_F2, GLOBE_F2_FLAG } from '../core/globe-f2-flag';
import { loadPossible, possibleFromPlaces } from '../core/start-possible';
import { stories } from '../core/stories';

/** The count of places a map story could be made in, for the start screen. Only with `?f=glob-f2`: without it nothing
 *  is asked and the count stays null. null also while the index summary loads and when it cannot be read. */
export function useStartPossible(): number | null {
  const [m, setM] = useState<number | null>(null);
  useEffect(() => {
    if (!GLOBE_F2_FLAG.enabled) return;
    if (GLOBE_F2.possibleFrom === 'places') { setM(possibleFromPlaces(placeIds, stories)); return; }
    let alive = true;
    void loadPossible(dataUrl).then((n) => { if (alive) setM(n); });
    return () => { alive = false; };
  }, []);
  return m;
}
