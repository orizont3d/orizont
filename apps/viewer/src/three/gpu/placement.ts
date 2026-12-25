// Where the overlay's layers stand, in its local meters (x east, y north, z up; three/layer-camera.ts). Pure
// math on `three` (tested without a GPU, placement.test.ts).
import { Matrix4, Vector3 } from 'three';
import type { UpAxis } from '../../core/splats';
import type { GpuLayerSpec } from './layer-spec';

/** A capture's axes to east, north, up (the matrix of core/splats.ts `upright`). */
export function uprightMatrix(up: UpAxis = '-y', out = new Matrix4()): Matrix4 {
  if (up === '-y') return out.set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1);
  if (up === 'y') return out.set(1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1);
  return out.identity();
}

/** A splat's matrix: upright, then scale, heading (degrees clockwise from north), then at `at` (local meters) plus
 *  its offset east / north / up. */
export function splatMatrix(pose: GpuLayerSpec['pose'], at: [number, number, number], out = new Matrix4()): Matrix4 {
  const p = pose ?? {};
  const s = p.scale && p.scale > 0 ? p.scale : 1;
  const o = p.offset ?? [0, 0, 0];
  const turn = new Matrix4().makeRotationZ(-((p.heading ?? 0) * Math.PI) / 180);
  return out.makeTranslation(at[0] + o[0], at[1] + o[1], at[2] + o[2]).multiply(turn).multiply(new Matrix4().makeScale(s, s, s)).multiply(uprightMatrix(p.up));
}

/** Earth-centered (ECEF) to the overlay's local meters: the inverse of the east-north-up frame at the set's center
 *  (`enu`, ENU to ECEF, from 3d-tiles-renderer's ellipsoid), moved to where that center falls in the overlay (`at`,
 *  local meters, z = its height). */
export function ecefToLocal(enu: Matrix4, at: [number, number, number], out = new Matrix4()): Matrix4 {
  return out.makeTranslation(at[0], at[1], at[2]).multiply(new Matrix4().copy(enu).invert());
}

/** A tileset in earth-centered coordinates has its center thousands of kilometers from the origin; one in local
 *  coordinates (no georeference) does not, and needs an anchor. */
export const isGeoreferenced = (center: Vector3) => center.length() > 6.0e6;
