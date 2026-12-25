// The outline of a place (boundary.geojson from the pipeline), as rings in lon / lat, for the small maps in the UI.
import { useEffect, useState } from 'react';
import { dataUrl } from '@orizont3d/data/data';
import { getData } from '@orizont3d/data/get-data';
import type { Place } from './types';
import type { Manifest } from '@orizont3d/data/manifest';

export type Ring = [number, number][];
export interface Outline { rings: Ring[]; bbox: [number, number, number, number] }

function rings(geometry: { type: string; coordinates: unknown }): Ring[] {
  if (geometry.type === 'Polygon') return [(geometry.coordinates as Ring[])[0]];
  if (geometry.type === 'MultiPolygon') return (geometry.coordinates as Ring[][]).map((poly) => poly[0]);
  return [];
}

/** Every n-th vertex is enough for a 70 px drawing; keeps the big rings light. */
const thin = (ring: Ring, max = 400): Ring => (ring.length <= max ? ring : ring.filter((_, i) => i % Math.ceil(ring.length / max) === 0));

/** The outline from a boundary.geojson (a Feature or a bare geometry), thinned; its bbox, or the place's without rings. */
export function outlineOf(f: { type: string; geometry?: { type: string; coordinates: unknown }; coordinates?: unknown }, fallback: [number, number, number, number]): Outline {
  const geometry = (f.type === 'Feature' ? f.geometry : f) as { type: string; coordinates: unknown } | undefined;
  const rs = geometry ? rings(geometry).map((r) => thin(r)) : [];
  const xs = rs.flat().map((c) => c[0]); const ys = rs.flat().map((c) => c[1]);
  const bbox: [number, number, number, number] = xs.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : fallback;
  return { rings: rs, bbox };
}

/** Whether to fetch the outline: only once the place's manifest is in and lists the boundary step (a place without
 *  one, such as a gorge, has no boundary.geojson: asking for it only logs a 404). null = not known yet. */
export const boundaryWanted = (manifest: Manifest | null): boolean | null => (manifest ? 'boundary' in manifest : null);

export function useBoundary(place: Place, manifest: Manifest | null): Outline | null {
  const [outline, setOutline] = useState<{ id: string; data: Outline } | null>(null);
  const wanted = boundaryWanted(manifest);
  useEffect(() => {
    if (!wanted) return;
    let alive = true;
    getData<Parameters<typeof outlineOf>[0]>(dataUrl(`data/${place.id}/boundary.geojson`))
      .then((f) => { if (alive && f) setOutline({ id: place.id, data: outlineOf(f, place.bbox) }); })
      .catch(() => { /* no outline: the small maps stay empty */ });
    return () => { alive = false; };
  }, [place.id, place.bbox, wanted]);
  return outline?.id === place.id ? outline.data : null;
}
