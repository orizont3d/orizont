// Vector3 from "three", not "three/src/math/Vector3.js": the deep path bundles a second
// Vector3 class that React Three Fiber does not recognise as a position ("position" is read-only).
import { Vector3 } from "three";

/**
 * Converts lat/lng/radius to a world position. Zero allocation when `out` is provided.
 */
export function latLngToVector3(
  lat: number,
  lng: number,
  radius: number,
  out?: Vector3,
): Vector3 {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lng + 180) * (Math.PI / 180);
  const x = -(radius * Math.sin(phi) * Math.cos(theta));
  const y = radius * Math.cos(phi);
  const z = radius * Math.sin(phi) * Math.sin(theta);
  if (out) {
    out.set(x, y, z);
    return out;
  }
  return new Vector3(x, y, z);
}

/**
 * The inverse of latLngToVector3, for a point on the globe picked by a click or under the
 * crosshair. Any length (normalised here); longitude in [-180, 180).
 */
export function vector3ToLatLng(x: number, y: number, z: number): { lat: number; lng: number } {
  const r = Math.hypot(x, y, z) || 1;
  const lat = 90 - (Math.acos(Math.max(-1, Math.min(1, y / r))) * 180) / Math.PI;
  const theta = (Math.atan2(z, -x) * 180) / Math.PI;
  const lng = ((((theta - 180) % 360) + 540) % 360) - 180;
  return { lat, lng };
}
