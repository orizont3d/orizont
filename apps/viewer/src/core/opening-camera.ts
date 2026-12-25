// 31 county seats had an overview camera below 12 in place.json, so the first view drew no building until the reader
// zoomed in. The rule: a place that offers the 3D buildings opens at zoom 12.5 at least, on its own centre, bearing
// and pitch. place.json keeps its overview zoom (the per-city stories are framed from it); only the opening view is
// raised. Pure.
import type { Place } from './types';

/** The first zoom of the buildings' tiles (pipeline: buildings.pmtiles minzoom). */
export const BUILDINGS_MIN_ZOOM = 12;
/** The opening zoom when the overview is below the buildings: half a level in, so the tiles are there at any pitch. */
export const OPENING_MIN_ZOOM = 12.5;

export function openingCamera(place: Pick<Place, 'camera' | 'modules' | 'sources'>): Place['camera'] {
  const has3d = place.modules.includes('cladiri-3d') && !!place.sources.buildings;
  return has3d && place.camera.zoom < BUILDINGS_MIN_ZOOM ? { ...place.camera, zoom: OPENING_MIN_ZOOM } : place.camera;
}
