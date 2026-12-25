// The Vrancea nest under the globe: each earthquake placed on the unit sphere at its real depth
// (6371 km = 1), so the nest hangs 60 to 200 km under the Carpathians; pure, for the Three.js layer and the tests.
import { toUnitSphere } from '../three/globe-math';

export const EARTH_KM = 6371;
/** [lng, lat, depth km, mag, 'YYYY-MM-DD'] as the pipeline writes them. */
export type QuakeRow = [number, number, number, number, string];

/** Positions (xyz per event, inside the sphere), magnitudes and depths, the depth scaled by `depthScale` (1 = real). */
export function nestGeometry(events: QuakeRow[], depthScale = 1): { positions: Float32Array; mags: Float32Array; depths: Float32Array } {
  const positions = new Float32Array(events.length * 3), mags = new Float32Array(events.length), depths = new Float32Array(events.length);
  events.forEach(([lng, lat, depth, mag], i) => {
    const r = Math.max(0.5, 1 - (depth * depthScale) / EARTH_KM);
    const [x, y, z] = toUnitSphere(lng, lat);
    positions.set([x * r, y * r, z * r], i * 3);
    mags[i] = mag; depths[i] = depth;
  });
  return { positions, mags, depths };
}
