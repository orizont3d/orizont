// The camera's terrain proxy: its parameters only (fx.cameraGround.*), so the entry bundle does not carry the proxy
// itself, which loads with the drive.

/** The proxy's parameters (fx.cameraGround.*). */
export const CAMERA_GROUND = {
  enabled: true,
  /** Size of a grid cell, m. */
  cell: 120,
  /** Half-width of the max / min windows, in cells (2 = a 5 x 5 window: pits and spikes under ~300 m across vanish). */
  window: 2,
  /** Cells across the grid (odd); the grid is rebuilt when the point leaves its middle third. */
  cells: 15,
  /** Ease rate per second towards the proxy height (0 = none; 3 settles in about a second). */
  ease: 3,
};
export type CameraGroundParams = typeof CAMERA_GROUND;
