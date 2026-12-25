// The north arrow's rule: shown whenever north is not straight up the frame for a reader who cannot see it: the
// camera is turned (bearing), tilted (pitch) or on the globe; hidden on a top-down frame with bearing 0, where "up
// is north" is the convention and an arrow would only be noise. One rule for Play and the clip.
export const NORTH_EPS_DEG = 1;
/** Below this zoom the map is the globe (the scale bar's rule, MapView), so north is not a single direction. */
export const GLOBE_BELOW_ZOOM = 5;

export function northArrowShown(cam: { bearing: number; pitch: number; zoom: number }, projection?: string): boolean {
  const turned = Math.abs(((cam.bearing % 360) + 540) % 360 - 180) > NORTH_EPS_DEG;
  return turned || cam.pitch > NORTH_EPS_DEG || cam.zoom < GLOBE_BELOW_ZOOM || projection === 'globe';
}
