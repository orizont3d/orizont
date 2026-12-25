import { describe, expect, it } from 'vitest';
import { Matrix4, PerspectiveCamera, Vector3, Vector4 } from 'three';
import { ClipCamera, frustumFromClip, setCameraFromClip } from './clip-camera';

const DEG = Math.PI / 180;

/** A real three.js camera at `eye` looking at `target` (z up, as the layer's scene), and its scene-to-clip matrix. */
function viewOf(eye: [number, number, number], target: [number, number, number], fovDeg = 36.87, aspect = 16 / 9, near = 1, far = 1e5) {
  const cam = new PerspectiveCamera(fovDeg, aspect, near, far);
  cam.up.set(0, 0, 1);
  cam.position.set(...eye);
  cam.lookAt(new Vector3(...target));
  cam.updateMatrixWorld(true);
  const m = new Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  return { cam, m };
}

/** A camera on the ground plane at distance d from the target, tilted by `pitch` from straight down, turned by `bearing`. */
function tilted(pitchDeg: number, bearingDeg: number, d = 800): [number, number, number] {
  const p = pitchDeg * DEG, b = bearingDeg * DEG;
  return [-Math.sin(b) * Math.sin(p) * d, -Math.cos(b) * Math.sin(p) * d, Math.cos(p) * d];
}

const close = (a: Vector3, b: Vector3, eps: number) => expect(a.distanceTo(b)).toBeLessThan(eps);

describe('frustumFromClip', () => {
  for (const [pitch, bearing] of [[0.5, 0], [45, 0], [60, 30], [75, -120], [85, 200]] as const) {
    it(`recovers eye, direction, up and fov at pitch ${pitch}, bearing ${bearing}`, () => {
      const eye = tilted(pitch, bearing);
      const { cam, m } = viewOf(eye, [0, 0, 0]);
      const f = frustumFromClip(m.elements)!;
      expect(f).not.toBeNull();
      close(f.eye, new Vector3(...eye), 1e-6 * 800);
      const dir = new Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
      const up = new Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
      close(f.direction, dir, 1e-7);
      close(f.up, up, 1e-7);
      expect(f.fovY / DEG).toBeCloseTo(36.87, 6);
    });
  }

  it('holds with an infinite far plane (z = 1 would unproject to infinity)', () => {
    const { cam } = viewOf(tilted(60, 10), [0, 0, 0]);
    const p = cam.projectionMatrix.clone();
    const n = 1;
    p.elements[10] = -1; p.elements[14] = -2 * n; // far -> infinity
    const m = p.multiply(cam.matrixWorldInverse);
    const f = frustumFromClip(m.elements)!;
    close(f.eye, cam.position, 1e-6);
    close(f.direction, new Vector3(0, 0, -1).applyQuaternion(cam.quaternion), 1e-7);
  });

  it('keeps the direction away from the eye with a reversed-Z, infinite projection', () => {
    const { cam } = viewOf(tilted(70, 45), [0, 0, 0]);
    const p = cam.projectionMatrix.clone();
    p.elements[10] = 0; p.elements[14] = 1; // reversed-Z, infinite far: near -> 1, far -> 0
    const m = p.multiply(cam.matrixWorldInverse);
    const f = frustumFromClip(m.elements)!;
    expect(f).not.toBeNull();
    close(f.direction, new Vector3(0, 0, -1).applyQuaternion(cam.quaternion), 1e-7);
    close(f.up, new Vector3(0, 1, 0).applyQuaternion(cam.quaternion), 1e-7);
    expect(f.fovY / DEG).toBeCloseTo(36.87, 6);
  });

  it('holds through a model matrix with a mirrored axis and a Mercator scale (MapLibre world to layer meters)', () => {
    const { cam, m } = viewOf(tilted(60, 30, 1200), [0, 0, 0]);
    // The scene expressed in another frame: a translation, a tiny uniform scale and y flipped, as layer-camera.ts origin.
    const s = 2.5e-8;
    const origin = new Matrix4().makeTranslation(0.56, 0.36, 0).multiply(new Matrix4().makeScale(s, -s, s));
    // A "world" matrix such that world x origin = m: world = m x origin^-1.
    const world = m.clone().multiply(origin.clone().invert());
    const f = frustumFromClip(world.clone().multiply(origin).elements)!;
    close(f.eye, cam.position, 1e-3);
    close(f.direction, new Vector3(0, 0, -1).applyQuaternion(cam.quaternion), 1e-6);
  });

  it('refuses an orthographic, a singular or a non-finite matrix', () => {
    const ortho = new Matrix4().makeOrthographic(-1, 1, 1, -1, 0.1, 100);
    expect(frustumFromClip(ortho.elements)).toBeNull();
    expect(frustumFromClip(new Matrix4().makeScale(1, 1, 0).elements)).toBeNull();
    const { m } = viewOf(tilted(30, 0), [0, 0, 0]);
    const bad = m.clone(); bad.elements[5] = NaN;
    expect(frustumFromClip(bad.elements)).toBeNull();
  });
});

describe('setCameraFromClip', () => {
  it('gives a camera whose projection x view is the map matrix, with a perspective w row', () => {
    const { m } = viewOf(tilted(65, 140, 2000), [30, -20, 5]);
    const cam = new ClipCamera();
    expect(setCameraFromClip(cam, m.elements)).toBe(true);
    const back = new Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    // Equal up to the homogeneous scale: compare where a point lands in NDC.
    for (const p of [[0, 0, 0], [100, 50, 20], [-300, 400, 0]]) {
      const a = new Vector4(p[0], p[1], p[2], 1).applyMatrix4(m), b = new Vector4(p[0], p[1], p[2], 1).applyMatrix4(back);
      expect(b.x / b.w).toBeCloseTo(a.x / a.w, 9);
      expect(b.y / b.w).toBeCloseTo(a.y / a.w, 9);
      expect(b.z / b.w).toBeCloseTo(a.z / a.w, 9);
    }
    const e = cam.projectionMatrix.elements;
    expect(e[11]).toBe(-1);
    expect(e[15]).toBe(0);
    // 3d-tiles-renderer's screen-space error reads element 5: the focal factor, cot(fov / 2).
    expect(e[5]).toBeCloseTo(1 / Math.tan((36.87 * DEG) / 2), 9);
  });

  it('measures a tilted camera with a vertical stretch in its matrix (the exaggeration) without failing', () => {
    const { m } = viewOf(tilted(60, 20, 1500), [0, 0, 0]);
    const stretched = m.clone().multiply(new Matrix4().makeScale(1, 1, 1.5));
    const cam = new ClipCamera();
    expect(setCameraFromClip(cam, stretched.elements)).toBe(true);
    // The eye in the unstretched scene: the real eye with z divided by 1.5.
    const real = new Vector3(...tilted(60, 20, 1500));
    close(cam.position, new Vector3(real.x, real.y, real.z / 1.5), 1e-6 * 1500);
  });

  it('leaves the camera as it was when the matrix cannot be measured', () => {
    const cam = new ClipCamera();
    cam.position.set(1, 2, 3);
    expect(setCameraFromClip(cam, new Matrix4().makeOrthographic(-1, 1, 1, -1, 0.1, 10).elements)).toBe(false);
    expect(cam.position.toArray()).toEqual([1, 2, 3]);
  });
});
