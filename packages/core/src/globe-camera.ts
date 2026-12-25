// Three copies (core/ending.ts, ui/clip-overlay/projection-morph-draw.ts globeViewOf, ui/clip-overlay/stereo-plane.ts
// mapView) computed the globe's radius and the camera's distance by hand; they all read this module now.
//
// MapLibre (maplibre-gl 6.13.0, src/):
// - the field of view: geo/transform_helper.ts, `_fovInRadians = 0.6435011087932844` (36.87 degrees) unless the map
//   is given its own `fov`;
// - the camera's distance from the center point: transform_helper.ts `cameraToCenterDistance = 0.5 / tan(fov / 2) *
//   height` (1.5 canvas heights at the default fov), the height the map canvas's own in CSS px;
// - the sphere's radius: geo/projection/globe_utils.ts `getGlobeRadiusPixels(worldSize, lat) = worldSize / (2 pi) /
//   planetScaleAtLatitude(lat)`, `planetScaleAtLatitude = cos(min(|lat|, MAX_VALID_LATITUDE))`, worldSize = 512 * 2 ** zoom;
// - the latitude cap: util/util.ts `MAX_VALID_LATITUDE = 85.051129`;
// - vertical_perspective_transform.ts _calcMatrices: the globe's center `globeRadiusPixels` behind the center point, so
//   the eye stands c + R from it, and the outline on screen (focal length c) is c R / sqrt(c^2 + 2 c R).
// core/globe-camera.test.ts checks these numbers against MapLibre's own GlobeTransform (built in node from the package's
// src), not against a transcription. Pure.

/** MapLibre's default field of view, radians (transform_helper.ts `_fovInRadians`). */
export const MAPLIBRE_FOV = 0.6435011087932844;
/** MapLibre's latitude cap (util/util.ts MAX_VALID_LATITUDE); the globe stops growing past it. */
export const MAX_VALID_LATITUDE = 85.051129;
/** MapLibre's tile size in px (worldSize = TILE * 2 ** zoom). */
const TILE = 512;

/** The camera's distance from the center point in canvas heights at a field of view (1.5 at MapLibre's default). */
export const cameraHeights = (fov: number = MAPLIBRE_FOV) => 0.5 / Math.tan(fov / 2);
/** The sphere's radius, CSS px of the map canvas, at `zoom` with the center at latitude `lat` (getGlobeRadiusPixels). */
export const globeRadiusPixels = (zoom: number, lat: number) => (TILE * 2 ** zoom) / (2 * Math.PI) / Math.cos((Math.min(Math.abs(lat), MAX_VALID_LATITUDE) * Math.PI) / 180);
/** The outline (px) of a sphere of radius `R` seen from `c` px above its nearest point, focal length `c`. */
export const outlineOf = (R: number, c: number) => (c * R) / Math.sqrt(c * c + 2 * c * R);
/** The sphere's radius whose outline is `r` px from a camera `c` px away (outlineOf read the other way). */
export const sphereOfOutline = (r: number, c: number) => (r * r + r * Math.hypot(r, c)) / c;

/** MapLibre's globe under a camera at `zoom` over latitude `lat`, the map canvas `mapH` CSS px tall, the frame that
 *  shows it `frameH` px tall (Play draws the frame over the map's whole height; the export's frame is the canvas):
 *  `R` the sphere's radius and `c` the camera's distance, both in map px; `px` frame px per map px; `outline` the
 *  globe's outline on the frame; `eye` the eye's distance from the globe's center in radii. With the camera looking
 *  straight down (pitch 0, any bearing), the outline is centered on the map canvas's center. */
export function maplibreGlobe(zoom: number, lat: number, mapH: number, frameH: number = mapH, fov: number = MAPLIBRE_FOV) {
  const R = globeRadiusPixels(zoom, lat), c = cameraHeights(fov) * mapH, px = frameH / mapH;
  return { R, c, px, outline: px * outlineOf(R, c), eye: 1 + c / R };
}

/** The zoom at which MapLibre's globe draws an outline `outlinePx` wide (map px) on a canvas `mapH` tall at latitude
 *  `lat` (maplibreGlobe read the other way). */
export function zoomForOutline(outlinePx: number, mapH: number, lat: number, fov: number = MAPLIBRE_FOV): number {
  const R = sphereOfOutline(outlinePx, cameraHeights(fov) * mapH);
  return Math.log2((R * 2 * Math.PI * Math.cos((Math.min(Math.abs(lat), MAX_VALID_LATITUDE) * Math.PI) / 180)) / TILE);
}

/** The camera looks straight down and north up (pitch within a degree, bearing within 0.01 degrees). */
export const straightDown = (cam: readonly number[]) => Math.abs(cam[4] ?? 0) <= 1 && Math.abs(((((cam[3] ?? 0) % 360) + 540) % 360) - 180) <= 0.01;
