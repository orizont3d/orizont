// The Potree-like point look's pure parts: the budget's choice, the adaptive depth, the class index, the EDL depth terms.
import { describe, expect, it } from 'vitest';
import { Matrix4, PerspectiveCamera, Vector4 } from 'three';
import { adaptiveSize, classIndex, deepestBelow, pointLook, underBudget } from './point-look';
import { depthTerms } from './edl';

describe('the point budget (coarse levels first, then the nearer tiles)', () => {
  const items = [
    { key: 'far-fine', depth: 3, distance: 900, points: 400 },
    { key: 'root', depth: 0, distance: 500, points: 300 },
    { key: 'near-fine', depth: 3, distance: 100, points: 400 },
    { key: 'mid', depth: 1, distance: 300, points: 300 },
  ];
  it('keeps the levels in order and stops before the budget would be passed', () => {
    const r = underBudget(items, 1000);
    expect([...r.keep]).toEqual(['root', 'mid', 'near-fine']);
    expect(r.points).toBe(1000);
    expect(underBudget(items, 5000).keep.size).toBe(4);
  });
  it('always draws at least the coarsest tile, even over a tiny budget', () => {
    expect([...underBudget(items, 10).keep]).toEqual(['root']);
  });
  it('the same tiles in, the same choice out (no order dependence)', () => {
    expect([...underBudget([...items].reverse(), 1000).keep].sort()).toEqual([...underBudget(items, 1000).keep].sort());
  });
});

describe('the adaptive size', () => {
  type T = { id: string; depth: number; parent: T | null };
  const root: T = { id: 'r', depth: 0, parent: null }, a: T = { id: 'a', depth: 1, parent: root }, b: T = { id: 'b', depth: 1, parent: root }, a1: T = { id: 'a1', depth: 2, parent: a };
  it('each tile takes the finest level drawn under it', () => {
    const d = deepestBelow([root, a, b, a1], (t) => t.depth, (t) => t.parent);
    expect([d.get(root), d.get(a), d.get(b), d.get(a1)]).toEqual([2, 2, 1, 2]);
  });
  it('halves per level, never under the finest spacing', () => {
    expect(adaptiveSize(29, 0, 1.5)).toBe(29);
    expect(adaptiveSize(29, 2, 1.5)).toBeCloseTo(7.25, 6);
    expect(adaptiveSize(29, 6, 1.5)).toBe(1.5);
  });
});

describe('the classes and the look', () => {
  it('LAS codes to the filter\'s order: ground, building, facade, vegetation', () => {
    expect([2, 6, 64, 5, 65, 66, 1].map(classIndex)).toEqual([0, 1, 2, 3, 4, 5, 0]);
    expect(pointLook({ classes: { facade: false } as never }).classes).toEqual({ ground: true, building: true, facade: false, vegetation: true, facade_sfm: true, landmark: true });
  });
});

describe('the EDL\'s linear depth from the frame\'s matrix', () => {
  it('ndc z = -A + B / w for a perspective times a rigid view times a scaled model', () => {
    const cam = new PerspectiveCamera(40, 1.6, 3, 9000);
    cam.position.set(120, -300, 800); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    const M = new Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(new Matrix4().makeScale(0.997, 1.003, 1));
    const { A, B } = depthTerms(M.elements);
    for (const p of [[0, 0, 0], [50, 80, 10], [-300, 200, 40]]) {
      const c = new Vector4(p[0], p[1], p[2], 1).applyMatrix4(M);
      expect(B / (c.z / c.w + A)).toBeCloseTo(c.w, 3);
    }
  });
});
