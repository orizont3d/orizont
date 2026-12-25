// A camera from a person's eye, as MapLibre takes it:
// the view's centre `look` metres along the gaze (on the ground when looking down, in the air at `elevation` when
// looking up, pitch over 90), and the zoom that puts the eye that far from it in a 1080 px tall frame (the clip's).
const RAD = Math.PI / 180;
/** MapLibre's vertical field of view (36.87 degrees). */
const FOV = 0.6435011087932844;
const REF_H = 1080;
export type EyeCamera = [number, number, number, number, number, number];

export function eyeCam(eye: [number, number], height: number, bearing: number, pitch: number, look?: number): EyeCamera {
  const L = look ?? (pitch < 89 ? height / Math.cos(pitch * RAD) : 40);
  const fwd = L * Math.sin(pitch * RAD), up = -L * Math.cos(pitch * RAD), b = bearing * RAD;
  const lat = eye[1] + (fwd * Math.cos(b)) / 110540, lng = eye[0] + (fwd * Math.sin(b)) / (111320 * Math.cos(eye[1] * RAD));
  const mpp = L / ((0.5 * REF_H) / Math.tan(FOV / 2));
  return [lng, lat, Math.log2((78271.51696 * Math.cos(lat * RAD)) / mpp), (bearing + 360) % 360, pitch, Math.max(0, height + up)];
}

/** A camera past the map's own limits (an eye at 1.6 m: zoom over 22; looking up: pitch over 85) widens them first. */
export function fitCamLimits(m: { getMaxZoom(): number; setMaxZoom(z: number): unknown; getMaxPitch(): number; setMaxPitch(p: number): unknown }, cam: readonly number[]) {
  if (cam[2] > m.getMaxZoom()) m.setMaxZoom(24);
  if (cam[4] > m.getMaxPitch()) m.setMaxPitch(Math.min(120, Math.ceil(cam[4]) + 5));
}
