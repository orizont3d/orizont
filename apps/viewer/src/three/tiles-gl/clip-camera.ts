// A camera measured back from the one matrix a MapLibre custom layer gets (scene meters to clip space), for the
// decisions that need a real camera: which 3D Tiles to load (screen-space error needs the eye and the focal length)
// and which ones are in view (the frustum). Drawing does not need it: the layer draws with the matrix as it is.
//
// Nothing is read from MapLibre's internals. The matrix alone gives:
//   - the eye: the point the matrix sends to w = 0 at the center of the screen (its homogeneous null direction);
//   - a ray per screen point: two clip points that differ only in depth, unprojected, lie on the same ray. The depths
//     (-0.5 and +0.5 in normalized device coordinates) stay away from both clip planes, so a reversed-Z projection or
//     an infinite far plane (where z = 1 unprojects to infinity) still gives finite points;
//   - the center ray is the direction, the ray through the top edge gives half the vertical field of view against the
//     center one and, its part across the center ray, the up vector.
// Under reversed-Z the two depth samples swap order along the ray, so each ray is oriented by the matrix's w row (w grows
// in front of the eye), never by the sample order.
//
// The camera's projection is then what is left of the matrix once the measured view is taken out (P = M * V^-1), scaled
// so its w row is three.js's (0, 0, -1, 0): P * V is the map's matrix exactly, so the frustum the tiles are culled
// with is the map's, also with a padded (off-center) map or a stretched vertical. A matrix that cannot be measured
// (singular, orthographic or affine as in the globe transition, not finite) gives null and the frame is skipped.
// Only `three` math: tested without a GPU (clip-camera.test.ts).
import { Camera, Matrix4, Vector3, Vector4, WebGLCoordinateSystem } from 'three';

/** Depths sampled on each ray, in normalized device coordinates: clear of the near and far planes. */
export const RAY_DEPTHS = [-0.5, 0.5] as const;

export interface ClipFrustum {
  /** The eye, in scene units. */
  eye: Vector3;
  /** Unit vector along the center ray, away from the eye. */
  direction: Vector3;
  /** Unit vector across the direction, toward the top of the screen. */
  up: Vector3;
  /** The vertical field of view, radians: top ray to bottom ray (exact also when the map is padded). */
  fovY: number;
}

const INV = new Matrix4();
const M = new Matrix4();
const VI = new Matrix4();
const h = new Vector4();
const a = new Vector3(), b = new Vector3(), right = new Vector3();

const finite = (v: Vector3) => Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);

function unproject(x: number, y: number, z: number, out: Vector3): Vector3 | null {
  h.set(x, y, z, 1).applyMatrix4(INV);
  if (!Number.isFinite(h.w) || Math.abs(h.w) < 1e-300) return null;
  out.set(h.x / h.w, h.y / h.w, h.z / h.w);
  return finite(out) ? out : null;
}

/** The gradient of clip w over the scene (the matrix's w row): w grows with the distance in front of the eye. */
const wGrad = new Vector3();

/** The unit direction of the ray through screen point (x, y) (normalized device coordinates), forward. */
function ray(x: number, y: number, out: Vector3): Vector3 | null {
  if (!unproject(x, y, RAY_DEPTHS[0], a) || !unproject(x, y, RAY_DEPTHS[1], b)) return null;
  out.subVectors(b, a);
  if (out.lengthSq() < 1e-24) return null;
  // Forward is where w grows. Not the samples' order: with reversed-Z the far one comes first, and with a reversed,
  // infinite projection the -0.5 sample even lies behind the eye (still on the same line).
  if (out.dot(wGrad) < 0) out.negate();
  return out.normalize();
}

/** Measures the camera in `m` (column-major, scene to OpenGL clip space). Null when it cannot be measured. */
export function frustumFromClip(m: ArrayLike<number>): ClipFrustum | null {
  for (let i = 0; i < 16; i++) if (!Number.isFinite(m[i])) return null;
  M.fromArray(m as number[]);
  const det = M.determinant();
  if (!Number.isFinite(det) || Math.abs(det) < 1e-300) return null;
  INV.copy(M).invert();
  // The eye: its clip coordinates are (0, 0, k, 0) for a perspective; an affine matrix has none (w never 0).
  h.set(0, 0, 1, 0).applyMatrix4(INV);
  if (!Number.isFinite(h.w) || Math.abs(h.w) < 1e-12 * Math.max(Math.abs(h.x), Math.abs(h.y), Math.abs(h.z), 1e-300)) return null;
  const eye = new Vector3(h.x / h.w, h.y / h.w, h.z / h.w);
  if (!finite(eye)) return null;
  wGrad.set(M.elements[3], M.elements[7], M.elements[11]);
  const direction = ray(0, 0, new Vector3());
  const top = direction && ray(0, 1, new Vector3());
  const bottom = top && ray(0, -1, new Vector3());
  if (!direction || !top || !bottom) return null;
  const halfUp = Math.acos(Math.min(1, Math.max(-1, direction.dot(top))));
  const fovY = Math.acos(Math.min(1, Math.max(-1, top.dot(bottom))));
  if (!(halfUp > 1e-6 && fovY > 1e-6 && fovY < Math.PI - 1e-6)) return null;
  const up = top.clone().addScaledVector(direction, -direction.dot(top));
  if (up.lengthSq() < 1e-24) return null;
  up.normalize();
  return { eye, direction, up, fovY };
}

/** Sets `camera` (its world matrix, view and projection, never recomputed by three.js) from `m`. False, with the
 *  camera left as it was, when the matrix cannot be measured. */
export function setCameraFromClip(camera: Camera, m: ArrayLike<number>): boolean {
  const f = frustumFromClip(m);
  if (!f) return false;
  right.crossVectors(f.direction, f.up).normalize();
  // three.js cameras look down their -z with +y up.
  VI.makeBasis(right, f.up, f.direction.clone().negate()).setPosition(f.eye);
  const proj = new Matrix4().multiplyMatrices(M.fromArray(m as number[]), VI);
  const e = proj.elements;
  // w row to (0, 0, -1, 0): only the scale of the homogeneous row; the drawing is the same.
  if (!Number.isFinite(e[11]) || Math.abs(e[11]) < 1e-300) return false;
  const k = -1 / e[11];
  for (let i = 0; i < 16; i++) e[i] *= k;
  // The eye is the view's origin, so w there is 0: element 15 is round-off only (3d-tiles-renderer reads it to tell an
  // orthographic camera). Elements 3 and 7 are kept: they are 0 unless the map is padded (the center ray is then not
  // the lens axis), and the frustum stays the map's either way.
  e[11] = -1; e[15] = 0;
  camera.matrixWorld.copy(VI);
  camera.matrixWorldInverse.copy(VI).invert();
  camera.matrixWorld.decompose(camera.position, camera.quaternion, camera.scale);
  camera.matrixAutoUpdate = false;
  camera.matrixWorldAutoUpdate = false;
  camera.projectionMatrix.copy(proj);
  camera.projectionMatrixInverse.copy(proj).invert();
  camera.coordinateSystem = WebGLCoordinateSystem;
  return true;
}

/** A camera whose matrices are only ever set from outside (setCameraFromClip). */
export class ClipCamera extends Camera {
  readonly isClipCamera = true;
  updateProjectionMatrix() { /* set by setCameraFromClip */ }
}
