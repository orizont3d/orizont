/** MapLibre's vertical field of view (radians): atan(0.75), about 36.87 degrees, as core/drive.ts's FOV. */
export const MAP_FOV = Math.atan(0.75);

export const noSkyPitch = (fov = MAP_FOV): number => 90 - (fov * 180) / Math.PI / 2 - 0.5;

/** The camera at street level tilted as far as the map allows, so the towers rise into the frame. */
export const LOOK_UP = { pitch: 85, zoom: 18.2 };
