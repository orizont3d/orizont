// A thin outline from a small file of the app's own (apps/viewer/public/geo/), drawn over the map on a
// step that asks for it: Central Park's edge, so the share of it in view reads.
export const OUTLINE = {
  enabled: false,
  /** The file under the app's public folder (a GeoJSON of lines or polygons). */
  file: '',
  width: 1.4,
  opacity: 0.9,
  /** Its colour; empty = the theme's ink. */
  color: '',
};
export type OutlineLook = typeof OUTLINE;
