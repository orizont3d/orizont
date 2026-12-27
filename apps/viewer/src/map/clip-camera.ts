// The clip's camera and lens on the map, set the same way by the Video's frame and by the reading.
import type { Map as MLMap } from 'maplibre-gl';
import { fitCamLimits } from '../core/eye-cam';

/** The view `cam` (`cameraAt`) on the map at once; `zoom`: what a scaled frame adds. The map keeps its padding. */
export function applyClipCamera(m: MLMap, cam: readonly number[], zoom = 0) {
  // An eye-level camera brings the view centre's elevation (a sixth number) and may pass the map's limits
  const elev = cam[5] as number | undefined;
  fitCamLimits(m, cam);
  if (m.getCenterClampedToGround() === (elev !== undefined)) m.setCenterClampedToGround(elev === undefined);
  m.jumpTo({ center: [cam[0], cam[1]], zoom: cam[2] + zoom, bearing: cam[3], pitch: cam[4], elevation: elev });
}

/** The step's lens; null (a story that names none) leaves the map's own. */
export function applyClipFov(m: MLMap, fov: number | null) {
  if (fov !== null && Math.abs(m.getVerticalFieldOfView() - fov) > 1e-6) m.setVerticalFieldOfView(fov);
}
