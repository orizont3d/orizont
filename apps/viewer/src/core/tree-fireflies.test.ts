// One still particle a tree, only its glow breathing; the mapped trees shine, the
// satellite model's barely show; the same every time.
import { describe, expect, it } from 'vitest';
import { TREE_FIREFLIES, pulseAt, treeFireflies, type TreeIn } from './tree-fireflies';

const look = { ...TREE_FIREFLIES, enabled: true };
const grid = (mapped: boolean, n = 200): TreeIn[] => Array.from({ length: n }, (_, i) => ({ x: (i % 20) * 7.3, y: Math.floor(i / 20) * 9.1, z: 400, h: mapped ? null : 12, mapped }));

describe('the trees as fireflies', () => {
  it("puts one particle on each tree, in its crown, at the tree's own place", () => {
    const trees = grid(true);
    const f = treeFireflies(trees, look);
    expect(f).toHaveLength(200);
    f.forEach((p, i) => { expect(p.x).toBe(trees[i].x); expect(p.y).toBe(trees[i].y); expect(p.z).toBeCloseTo(400 + 9 * 0.85, 6); expect(p.glow).toBe(1); });
  });
  it('gives every model treetop a much smaller, fainter one', () => {
    const f = treeFireflies(grid(false), look);
    expect(f).toHaveLength(200);
    for (const p of f) { expect(p.glow).toBe(look.faint); expect(p.scale).toBeLessThan(0.4); }
  });
  it('breathes the glow only, +- pulse, and stands still under reduced motion', () => {
    const v = Array.from({ length: 80 }, (_, k) => pulseAt(k * 0.1, 1.3, look));
    expect(Math.max(...v)).toBeLessThanOrEqual(1 + look.pulse + 1e-9); expect(Math.min(...v)).toBeGreaterThanOrEqual(1 - look.pulse - 1e-9);
    expect(pulseAt(3.7, 1.3, look, true)).toBe(1);
  });
  it('is the same every time and keeps the mapped trees first under the cap', () => {
    const trees = [...grid(false), ...grid(true)];
    expect(treeFireflies(trees, look)).toEqual(treeFireflies(trees, look));
    const capped = treeFireflies(trees, { ...look, max: 50 });
    expect(capped).toHaveLength(50); expect(capped.every((p) => p.glow === 1)).toBe(true);
  });
});

describe('the fireflies near the ground', () => {
  it('stand lift x 0.5 .. 1.5 m over the ground with lift, in the crown without', () => {
    const t = [{ x: 3, y: 4, z: 400, h: 12, mapped: true }];
    const low = treeFireflies(t, { ...look, lift: 1 })[0];
    expect(low.z).toBeGreaterThanOrEqual(400.5); expect(low.z).toBeLessThanOrEqual(401.5);
    expect(treeFireflies(t, look)[0].z).toBeCloseTo(400 + 12 * 0.85, 6);
  });
});
