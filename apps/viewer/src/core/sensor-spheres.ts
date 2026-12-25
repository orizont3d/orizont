// Real sensors as translucent spheres: each air sensor of the place at its place, a little above the ground (the
// mounting height is not in the data: a drawing), its size from the value it measured (PM2.5, ug/m3). The data
// is the snapshot read with its date; no pulse, because nothing here is live. No sphere without a value.
export interface SensorSpheresLook { enabled: boolean; base: number; perUnit: number; opacity: number }
export const SENSOR_SPHERES: SensorSpheresLook = { enabled: false, base: 2.5, perUnit: 0.6, opacity: 0.42 };

/** The sphere's radius (m) for a PM2.5 reading; null when the sensor has no reading. */
export function sphereRadius(pm25: number | null | undefined, look: Pick<SensorSpheresLook, 'base' | 'perUnit'>): number | null {
  if (pm25 === null || pm25 === undefined || !Number.isFinite(pm25) || pm25 < 0) return null;
  return look.base + Math.sqrt(pm25) * look.perUnit * 3;
}
