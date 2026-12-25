// Landmarks (landmarks.geojson) and the places next door (neighbours.json), both from the pipeline.
import { useEffect, useState } from 'react';
import type { FeatureCollection } from 'geojson';
import { dataUrl } from '@orizont3d/data/data';
import { getData } from '@orizont3d/data/get-data';
import type { Place } from './types';

export interface Neighbour { id: string; name: string; type: string; lon: number; lat: number; bearing: number; km: number }

function useDataFile<T>(place: Place, sourceId: string): T | null {
  const [data, setData] = useState<{ id: string; data: T } | null>(null);
  useEffect(() => {
    const src = place.sources[sourceId];
    if (!src) return;
    let alive = true;
    void getData<T>(dataUrl(src.url)).then((d) => { if (alive && d) setData({ id: place.id, data: d }); });
    return () => { alive = false; };
  }, [place.id, place.sources, sourceId]);
  return data?.id === place.id ? data.data : null;
}

export const useLandmarks = (place: Place) => useDataFile<FeatureCollection>(place, 'landmarks');
export const useNeighbours = (place: Place) => useDataFile<Neighbour[]>(place, 'neighbours');
