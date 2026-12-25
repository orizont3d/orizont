// Where the photographer stood: an old photo's camera from points on the GROUND seen in it (the foot of a wall's
// corner, a kerb), matched to the same points on the map. Ground points need no height: a homography from the ground
// plane to the image (DLT, 4+ points), then, with square pixels and the centre as the principal point, the focal
// length from the two orthogonality constraints and the pose from its columns (Zhang's planar resection). The
// reprojection error in pixels says how well it fits; it is shown with the photo (null over wrong: a bad fit says
// so).

export interface GroundPoint {
  /** Pixel in the photo (x right, y down). */ px: [number, number];
  /** Metres east, north of the local origin. */ at: [number, number];
  /** Metres above the ground, when known (a cornice measured); 0 or absent = on the ground. */ h?: number;
}
export interface PhotoPose {
  /** Camera position, metres east / north / up of the origin (up from the ground plane). */
  position: [number, number, number];
  /** Compass heading of the view, degrees; MapLibre's pitch (0 down, 90 horizon); roll, degrees. */
  bearing: number; pitch: number; roll: number;
  /** Focal length in pixels and the vertical field of view of the whole photo, degrees. */
  focal: number; fov: number;
  /** Root mean square reprojection error, pixels. */
  error: number;
}

/** Solves A x = 0 for the unit x with the smallest residual (power iteration on the inverse of AtA would do; a 9x9
 *  Jacobi eigen-decomposition is small and exact enough). */
function nullVector(rows: number[][]): number[] {
  const n = rows[0].length;
  const m = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => rows.reduce((s, r) => s + r[i] * r[j], 0)));
  const v: number[][] = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += m[p][q] ** 2;
    if (off < 1e-22) break;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      if (Math.abs(m[p][q]) < 1e-300) continue;
      const theta = (m[q][q] - m[p][p]) / (2 * m[p][q]);
      const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < n; k++) { const a = m[k][p], b = m[k][q]; m[k][p] = c * a - s * b; m[k][q] = s * a + c * b; }
      for (let k = 0; k < n; k++) { const a = m[p][k], b = m[q][k]; m[p][k] = c * a - s * b; m[q][k] = s * a + c * b; }
      for (let k = 0; k < n; k++) { const a = v[k][p], b = v[k][q]; v[k][p] = c * a - s * b; v[k][q] = s * a + c * b; }
    }
  }
  let best = 0;
  for (let i = 1; i < n; i++) if (m[i][i] < m[best][best]) best = i;
  return v.map((r) => r[best]);
}

/** The homography ground -> image from 4+ points (normalised DLT), as a row-major 3x3. */
export function homography(pts: GroundPoint[]): number[] {
  const norm = (xy: [number, number][]) => {
    const cx = xy.reduce((s, p) => s + p[0], 0) / xy.length, cy = xy.reduce((s, p) => s + p[1], 0) / xy.length;
    const d = xy.reduce((s, p) => s + Math.hypot(p[0] - cx, p[1] - cy), 0) / xy.length || 1;
    const k = Math.SQRT2 / d;
    return { T: [k, 0, -k * cx, 0, k, -k * cy, 0, 0, 1], k, cx, cy };
  };
  const A = norm(pts.map((p) => p.at)), B = norm(pts.map((p) => p.px));
  const rows: number[][] = [];
  for (const p of pts) {
    const X = (p.at[0] - A.cx) * A.k, Y = (p.at[1] - A.cy) * A.k, u = (p.px[0] - B.cx) * B.k, v = (p.px[1] - B.cy) * B.k;
    rows.push([-X, -Y, -1, 0, 0, 0, u * X, u * Y, u]);
    rows.push([0, 0, 0, -X, -Y, -1, v * X, v * Y, v]);
  }
  const h = nullVector(rows);
  // Undo the normalisations: H = inv(Tb) * Hn * Ta.
  const Tb = [1 / B.k, 0, B.cx, 0, 1 / B.k, B.cy, 0, 0, 1];
  return mul(mul(Tb, h), A.T);
}

function mul(a: number[], b: number[]): number[] {
  const o = new Array(9).fill(0);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) o[i * 3 + j] += a[i * 3 + k] * b[k * 3 + j];
  return o;
}
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: number[]) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return a.map((x) => x / l); };

/** The pose for a given focal length (the homography's columns with the principal point taken out), or null when the
 *  camera would stand under the ground. */
function poseAt(H: number[], f: number, pts: GroundPoint[], width: number, height: number): PhotoPose | null {
  const cx = width / 2, cy = height / 2;
  const col = (j: number) => [(H[j] - cx * H[6 + j]) / f, (H[3 + j] - cy * H[6 + j]) / f, H[6 + j]];
  let g1 = col(0), g2 = col(1), g3 = col(2);
  let lambda = 2 / (Math.hypot(g1[0], g1[1], g1[2]) + Math.hypot(g2[0], g2[1], g2[2]));
  // The ground origin must be in front of the camera.
  if (g3[2] * lambda < 0) lambda = -lambda;
  g1 = g1.map((x) => x * lambda); g2 = g2.map((x) => x * lambda); g3 = g3.map((x) => x * lambda);
  // Columns of the world -> camera rotation: r1, r2 (orthonormalised), r3 = r1 x r2.
  const r1 = unit(g1);
  const r2 = unit(g2.map((x, i) => x - dot(g2, r1) * r1[i]));
  const r3 = cross(r1, r2);
  // R maps world (east, north, up) to camera (x right, y down, z forward).
  const R = [[r1[0], r2[0], r3[0]], [r1[1], r2[1], r3[1]], [r1[2], r2[2], r3[2]]];
  const t = g3;
  const C = [0, 1, 2].map((i) => -(R[0][i] * t[0] + R[1][i] * t[1] + R[2][i] * t[2]));
  if (C[2] < 0) return null;
  const forward = R[2], right = R[0];
  const bearing = ((Math.atan2(forward[0], forward[1]) * 180) / Math.PI + 360) % 360;
  const pitch = 90 + (Math.asin(Math.max(-1, Math.min(1, forward[2]))) * 180) / Math.PI;
  const flatRight = [Math.cos((bearing * Math.PI) / 180), -Math.sin((bearing * Math.PI) / 180), 0];
  const roll = (Math.atan2(right[2], dot(right, flatRight)) * 180) / Math.PI;
  let se = 0;
  for (const p of pts) {
    const xc = [0, 1, 2].map((i) => R[i][0] * p.at[0] + R[i][1] * p.at[1] + t[i]);
    if (xc[2] <= 0) return null;
    se += (cx + (f * xc[0]) / xc[2] - p.px[0]) ** 2 + (cy + (f * xc[1]) / xc[2] - p.px[1]) ** 2;
  }
  return { position: [C[0], C[1], C[2]], bearing, pitch, roll, focal: f, fov: (2 * Math.atan(height / 2 / f) * 180) / Math.PI, error: Math.sqrt(se / pts.length) };
}

/** Projects a point with a camera [x, y, z, bearing, pitch, roll, log f]; null behind it. */
export function project(c: number[], p: { at: [number, number]; h?: number }, width: number, height: number): [number, number] | null {
  const [x, y, z, bearing, pitch, roll, lf] = c;
  const b = (bearing * Math.PI) / 180, d = ((90 - pitch) * Math.PI) / 180, r = (roll * Math.PI) / 180;
  const fwd = [Math.sin(b) * Math.cos(d), Math.cos(b) * Math.cos(d), -Math.sin(d)];
  const right0 = [Math.cos(b), -Math.sin(b), 0];
  const down0 = cross(fwd, right0);
  const right = right0.map((v, i) => v * Math.cos(r) + down0[i] * Math.sin(r));
  const down = down0.map((v, i) => v * Math.cos(r) - right0[i] * Math.sin(r));
  const v = [p.at[0] - x, p.at[1] - y, (p.h ?? 0) - z];
  const zc = dot(v, fwd);
  if (zc <= 0.1) return null;
  const f = Math.exp(lf);
  return [width / 2 + (f * dot(v, right)) / zc, height / 2 + (f * dot(v, down)) / zc];
}

function rms(c: number[], pts: GroundPoint[], width: number, height: number): number {
  let se = 0;
  for (const p of pts) { const q = project(c, p, width, height); if (!q) return Infinity; se += (q[0] - p.px[0]) ** 2 + (q[1] - p.px[1]) ** 2; }
  return Math.sqrt(se / pts.length);
}

/** Levenberg-Marquardt on the free parameters (numeric Jacobian). */
function refine(c0: number[], free: number[], pts: GroundPoint[], width: number, height: number): number[] {
  let c = [...c0], lambda = 1e-3, e = rms(c, pts, width, height);
  const steps = [0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.002];
  for (let it = 0; it < 200 && Number.isFinite(e); it++) {
    const res = (cc: number[]) => pts.flatMap((p) => { const q = project(cc, p, width, height); return q ? [q[0] - p.px[0], q[1] - p.px[1]] : [1e4, 1e4]; });
    const r0 = res(c);
    const J = free.map((k) => { const cc = [...c]; cc[k] += steps[k]; return res(cc).map((v, i) => (v - r0[i]) / steps[k]); });
    const n = free.length;
    const A = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => J[i].reduce((s, v, m) => s + v * J[j][m], 0)));
    const g = J.map((col) => col.reduce((s, v, m) => s + v * r0[m], 0));
    let improved = false;
    for (let tries = 0; tries < 10; tries++) {
      const M = A.map((row, i) => row.map((v, j) => v + (i === j ? lambda * (A[i][i] || 1) : 0)));
      const delta = solve(M, g.map((v) => -v));
      if (!delta) { lambda *= 10; continue; }
      const cc = [...c];
      free.forEach((k, i) => { cc[k] += delta[i]; });
      const ee = rms(cc, pts, width, height);
      if (ee < e) { c = cc; e = ee; lambda = Math.max(1e-7, lambda / 3); improved = true; break; }
      lambda *= 10;
    }
    if (!improved) break;
  }
  return c;
}

function solve(M: number[][], b: number[]): number[] | null {
  const n = b.length, a = M.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r;
    if (Math.abs(a[p][i]) < 1e-12) return null;
    [a[i], a[p]] = [a[p], a[i]];
    for (let r = 0; r < n; r++) if (r !== i) { const k = a[r][i] / a[i][i]; for (let cI = i; cI <= n; cI++) a[r][cI] -= k * a[i][cI]; }
  }
  return a.map((r, i) => r[n] / r[i]);
}

const toPose = (c: number[], pts: GroundPoint[], width: number, height: number): PhotoPose => {
  const f = Math.exp(c[6]);
  return { position: [c[0], c[1], c[2]], bearing: ((c[3] % 360) + 360) % 360, pitch: c[4], roll: c[5], focal: f, fov: (2 * Math.atan(height / 2 / f) * 180) / Math.PI, error: rms(c, pts, width, height) };
};

/** The photographer's camera from 4+ matched points in a photo of `width` x `height` pixels; null when it cannot be
 *  solved. A photo from the street has its ground points crowded near the horizon, which leaves the height of the
 *  camera and its tilt badly tied: the eye height is therefore held at `eye` metres (a standing photographer; a
 *  balcony needs its own) and the roll at 0 unless `free` asks otherwise. Starts from the planar solution when it
 *  exists and from a ring of guesses around the points, keeps the smallest reprojection error. */
export function photoPose(pts: GroundPoint[], width: number, height: number, opts: { eye?: number; freeHeight?: boolean; freeRoll?: boolean } = {}): PhotoPose | null {
  if (pts.length < 4) return null;
  const eye = opts.eye ?? 1.6;
  const free = [0, 1, 3, 4, 6, ...(opts.freeHeight ? [2] : []), ...(opts.freeRoll ? [5] : [])];
  const starts: number[][] = [];
  const flat = pts.every((p) => !p.h) ? planarPose(pts, width, height) : null;
  if (flat) starts.push([flat.position[0], flat.position[1], opts.freeHeight ? flat.position[2] : eye, flat.bearing, flat.pitch, opts.freeRoll ? flat.roll : 0, Math.log(flat.focal)]);
  const cx = pts.reduce((s, p) => s + p.at[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p.at[1], 0) / pts.length;
  const spread = Math.max(10, ...pts.map((p) => Math.hypot(p.at[0] - cx, p.at[1] - cy)));
  for (let k = 0; k < 24; k++) for (const dist of [1.5, 3]) {
    const b = (k / 24) * 360, br = (b * Math.PI) / 180;
    starts.push([cx - Math.sin(br) * spread * dist, cy - Math.cos(br) * spread * dist, eye, b, 88, 0, Math.log(width)]);
  }
  let best: number[] | null = null, bestE = Infinity;
  for (const s0 of starts) {
    if (!Number.isFinite(rms(s0, pts, width, height))) continue;
    const c = refine(s0, free, pts, width, height);
    const e = rms(c, pts, width, height);
    if (e < bestE) { bestE = e; best = c; }
  }
  return best ? toPose(best, pts, width, height) : null;
}

/** Zhang's planar resection (all points on the ground, free eye height and roll); the starting point of photoPose. */
export function planarPose(pts: GroundPoint[], width: number, height: number): PhotoPose | null {
  if (pts.length < 4) return null;
  const H = homography(pts);
  const cx = width / 2, cy = height / 2;
  const a = [H[0] - cx * H[6], H[3] - cy * H[6], H[6]], b = [H[1] - cx * H[7], H[4] - cy * H[7], H[7]];
  const f2s: number[] = [];
  if (Math.abs(a[2] * b[2]) > 1e-12) f2s.push(-(a[0] * b[0] + a[1] * b[1]) / (a[2] * b[2]));
  if (Math.abs(a[2] ** 2 - b[2] ** 2) > 1e-12) f2s.push(-(a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2) / (a[2] ** 2 - b[2] ** 2));
  const candidates = f2s.filter((x) => x > 0 && Number.isFinite(x)).map(Math.sqrt);
  for (let i = 0; i <= 160; i++) candidates.push(width * 0.2 * 40 ** (i / 160));
  let best: PhotoPose | null = null;
  for (const f of candidates) { const p = poseAt(H, f, pts, width, height); if (p && (!best || p.error < best.error)) best = p; }
  return best;
}
