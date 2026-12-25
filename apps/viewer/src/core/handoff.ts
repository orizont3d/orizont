// The hand-over from the start globe (the original globe, Three.js) to the map's globe (MapLibre), and back at the clip's end
// (the stars showed through and the planet jumped at the switch). The two globes are
// matched on screen: the same outline radius (MapLibre's globe seen in its own perspective, not its nominal radius),
// the same centre (the start globe sits right of the panel, the map takes the same offset as padding), the same sky
// (the start's stars stay behind the map until it has flown down). The start globe's last frame stays opaque until
// the map has drawn that view (its style and tiles in), then cross-fades; only then the map flies on. Pure.
import { globeZoom } from './ending';
import { maplibreGlobe } from '@orizont3d/core/globe-camera';
export { HANDOFF } from './home-flight';

const DEG = Math.PI / 180;

/** The outline radius on screen (px) of a unit sphere seen from `distance` radii by a perspective camera of vertical
 *  field `fovDeg` and `zoom` (Three.js' camera.zoom narrows the view), on a canvas `heightPx` tall. */
export function sphereOutlinePx(distance: number, heightPx: number, fovDeg: number, zoom = 1): number {
  const focal = (heightPx / 2 / Math.tan((fovDeg / 2) * DEG)) * zoom;
  return focal * Math.tan(Math.asin(1 / distance));
}

/** The outline radius on screen (px) of MapLibre's globe at `zoom` over latitude `lat` on a canvas `canvasH` tall: its
 *  nominal radius worldSize / 2π / cos(lat), seen from 1.5 heights (field of view 36.87 degrees): r = cR / sqrt(c² +
 *  2cR). The inverse of core/ending.ts globeZoom. */
export function mapGlobeOutlinePx(zoom: number, canvasH: number, lat: number): number {
  return maplibreGlobe(zoom, lat, canvasH).outline;
}

/** The map's view that shows the same globe as the start globe's camera at `distance` radii over (lng, lat): the city
 *  at the centre, north up, the zoom whose outline matches the start globe's, and the padding that puts the centre
 *  where the start globe's centre stands (its view offset, `shiftPx` to the right). */
export function handoffCamera(lng: number, lat: number, distance: number, heightPx: number, fovDeg = 60, camZoom = 1, shiftPx = 0) {
  const zoom = globeZoom(sphereOutlinePx(distance, heightPx, fovDeg, camZoom), heightPx, lat);
  return { lng, lat, zoom, bearing: 0, pitch: 0, padding: { left: Math.max(0, 2 * shiftPx), right: Math.max(0, -2 * shiftPx), top: 0, bottom: 0 } };
}
