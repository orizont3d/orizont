// The start globe centred in the space the panel leaves: the ring and the title centre
// there (ui/StartRing.tsx, panelEdge), so the globe does too. The camera's view is offset by half the panel's reach
// (setViewOffset: the picture moves, the scene does not, so the city names and the flight follow), and the globe is
// made smaller when the free space is too narrow for it to stay inside the ring. Measured four times a second (the
// panel folds, the window resizes, only=map); on a phone the panel is a sheet below and nothing changes.
import type { PerspectiveCamera } from "three";
import { panelEdge } from "../ui/StartRing";
import type { FrameState } from "./scene/frame";

/** The globe's radius on screen at zoom 1, as a share of the height (camera at 3 radii, 60 degree view). */
const GLOBE_R = 0.3;
/** The ring's horizontal radius, as a share of the free width (StartRing: rx 0.42), and how much of it the globe may take. */
const RING_RX = 0.42, FILL = 0.72;

/** The step to run each frame; `canvas` is where the panel's reach is measured from. */
export function createFreeSpaceView(canvas: HTMLCanvasElement): (f: FrameState) => void {
  const last = { t: -1, key: "" };
  return ({ camera, size, elapsed }) => {
    if (elapsed - last.t < 0.25) return;
    last.t = elapsed;
    const left = Math.min(panelEdge(canvas), size.width * 0.6);
    const free = size.width - left;
    const zoom = Math.min(1, (free * RING_RX * FILL) / (size.height * GLOBE_R));
    const key = `${size.width}x${size.height}:${left}:${zoom.toFixed(3)}`;
    if (key === last.key) return;
    last.key = key;
    const cam = camera as PerspectiveCamera;
    if (left > 0) cam.setViewOffset(size.width, size.height, -left / 2, 0, size.width, size.height);
    else cam.clearViewOffset();
    cam.zoom = zoom;
    cam.updateProjectionMatrix();
  };
}
