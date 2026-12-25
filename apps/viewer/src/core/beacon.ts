// One warm light from a real source: a light the place's data records (a lit buoy in OSM's seamarks, for
// Manhattan), drawn as a soft glow at its real place, and, when it stands on water, its reflection as a short
// streak on the water from the light toward the camera, as a light's reflection always points at the eye. The
// streak is a drawing of that rule (fixed length, not traced); no light without a source.
export interface BeaconLook { enabled: boolean; size: number; reflect: boolean; length: number; opacity: number }
export const BEACON: BeaconLook = { enabled: false, size: 10, reflect: true, length: 320, opacity: 0.9 };

export interface Beacon { at: [number, number]; name: string; color: string; onWater: boolean; source: string }

const M_PER_DEG = 111320;

/** The streak's line: from the light's foot, `length` metres toward where the camera stands (lng, lat); none when the
 *  camera is right above the light (no direction to point at). */
export function streak(at: [number, number], camera: [number, number], length: number): [number, number][] | null {
  const kx = M_PER_DEG * Math.cos((at[1] * Math.PI) / 180);
  const dx = (camera[0] - at[0]) * kx, dy = (camera[1] - at[1]) * M_PER_DEG;
  const d = Math.hypot(dx, dy);
  if (d < 1) return null;
  const l = Math.min(length, d * 0.9);
  return [at, [at[0] + ((dx / d) * l) / kx, at[1] + ((dy / d) * l) / M_PER_DEG]];
}
