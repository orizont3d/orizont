import { describe, expect, it } from 'vitest';
import { gardenAt, hh, ROOF_TREE, roofPlantBuild, roofPlantShown, roofTreeGreen, roofTrees, roofUnderstorey, treeUv, UNDERSTOREY } from './roof-trees';
import { buildingFrame, roofBlocks } from './facade-real';

const rect = (cx: number, cy: number, l: number, w: number, deg: number): [number, number][] => {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const p = [[-l / 2, -w / 2], [l / 2, -w / 2], [l / 2, w / 2], [-l / 2, w / 2]].map(([u, v]) => [cx + u * c - v * s, cy + u * s + v * c] as [number, number]);
  return [...p, p[0]];
};
const segDist = (p: [number, number], a: [number, number], b: [number, number]) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};

describe('small trees on the roof gardens', () => {
  const ring = rect(30, -10, 96, 54, 20); // a big flat roof, its walls at 20 degrees
  const frame = buildingFrame([ring]);
  const look = { cover: 0.85, solar: 0.45, density: 1, edge: 1 };
  const seed = 0.4217;
  const trees = roofTrees([ring], frame, seed, look);
  const blk = roofBlocks(frame.size);

  it('many of them, 3.5-5.5 m high with wide crowns', () => {
    expect(trees.length).toBeGreaterThan(60); // bigger crowns, fewer fit
    for (const t of trees) { expect(t.h).toBeGreaterThanOrEqual(3.5); expect(t.h).toBeLessThanOrEqual(5.5); expect(t.r).toBeCloseTo(ROOF_TREE.crown * t.h, 9); }
  });
  it('only on the green: every tree and its crown on a green bed, none on a solar block', () => {
    const share = Math.min(1, Math.max(0, look.solar * (0.8 + 0.4 * hh(seed * 13, 5.9))));
    for (const t of trees) {
      const [u, v] = treeUv(frame, t);
      for (const [du, dv] of [[0, 0], [t.r, 0], [-t.r, 0], [0, t.r], [0, -t.r]]) {
        expect(gardenAt(u + du, v + dv, blk, seed, look)).toBe(true);
        const block = hh(Math.floor((u + du) / blk[0]) * 1.7 + seed * 5.3, Math.floor((v + dv) / blk[1]) * 1.7 + seed * 5.3);
        expect(share >= block).toBe(false); // not a solar block
      }
    }
  });
  it('none closer than 1 m to the roof edge (the crown inside too)', () => {
    for (const t of trees) {
      let d = Infinity;
      for (let i = 0; i < ring.length - 1; i++) d = Math.min(d, segDist([t.x, t.y], ring[i], ring[i + 1]));
      expect(d).toBeGreaterThanOrEqual(1 + t.r - 1e-9);
    }
  });
  it('the solar blocks do get some of the roof (the trees leave them), and density 0 gives none', () => {
    let solar = 0;
    for (let u = 1; u < frame.size[0]; u += 2) for (let v = 1; v < frame.size[1]; v += 2) if (!gardenAt(u, v, blk, seed, { cover: 1, solar: look.solar })) solar++;
    expect(solar).toBeGreaterThan(0);
    expect(roofTrees([ring], frame, seed, { ...look, density: 0 })).toHaveLength(0);
  });
  it('a dense carpet of tufts and low shrubs, on the garden only, 1 m off the edge, capped', () => {
    const plants = roofUnderstorey([ring], frame, seed, look, undefined, { shrubs: UNDERSTOREY.shrubs, tufts: UNDERSTOREY.tufts });
    const tufts = plants.filter((p) => p.kind === 2), shrubs = plants.filter((p) => p.kind === 1);
    expect(tufts.length).toBeGreaterThan(400);
    expect(shrubs.length).toBeGreaterThan(100);
    let solar = 0;
    for (const p of plants) {
      const [u, v] = treeUv(frame, { ...p, h: p.h });
      expect(gardenAt(u, v, blk, seed, look)).toBe(true);
      let d = Infinity;
      for (let i = 0; i < ring.length - 1; i++) d = Math.min(d, segDist([p.x, p.y], ring[i], ring[i + 1]));
      expect(d).toBeGreaterThanOrEqual(1 + p.r - 1e-9);
      if (p.kind === 1) { expect(p.h).toBeGreaterThanOrEqual(1); expect(p.h).toBeLessThanOrEqual(1.5); } else { expect(p.h).toBeGreaterThanOrEqual(0.3); expect(p.r).toBeGreaterThanOrEqual(0.5); }
      if (!gardenAt(u, v, blk, seed, { cover: 1, solar: look.solar })) solar++;
    }
    expect(solar).toBe(0);
    expect(roofUnderstorey([ring], frame, seed, look, undefined, { shrubs: 10, tufts: 20 })).toHaveLength(30);
    expect(roofUnderstorey([ring], frame, seed, look, undefined, { shrubs: 99, tufts: 99 }, 1)).toHaveLength(0);
    expect(roofUnderstorey([ring], frame, seed, look, undefined, { shrubs: 9, tufts: 9 })).toEqual(roofUnderstorey([ring], frame, seed, look, undefined, { shrubs: 9, tufts: 9 }));
  });
  it('the GLSL hash twin: in [0, 1), the same input the same value', () => {
    expect(hh(3, 4)).toBe(hh(3, 4));
    for (let i = 0; i < 50; i++) { const v = hh(i * 1.7, i * 0.3 + 2); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1); }
  });
  it('fewer, bigger plants; the caps and the zoom gates', () => {
    expect(UNDERSTOREY.tufts).toBeLessThanOrEqual(6000); expect(UNDERSTOREY.shrubs).toBeLessThanOrEqual(4000); expect(UNDERSTOREY.radius).toBeLessThanOrEqual(180);
    // the trees under zoom 17 only near the view's centre (the local origin)
    expect(roofPlantBuild(16.7, 16).treeRadius).toBe(ROOF_TREE.nearRadius); expect(roofPlantBuild(17, 16).treeRadius).toBe(Infinity);
    for (const t of roofTrees([ring], frame, seed, look, undefined, 4000, 40)) expect(Math.hypot(t.x, t.y)).toBeLessThanOrEqual(40);
    // no understorey built on a far view (the evening's zoom out), nor under 16
    expect(roofPlantBuild(13, 16).understorey).toBe(false); expect(roofPlantBuild(17, 16).understorey).toBe(false);
    expect(roofPlantBuild(17.5, 16).understorey).toBe(true); expect(roofPlantBuild(15.9, 13).understorey).toBe(false);
    // shown: the far cards from tf, the near from tf + 1, the shrubs from tf + 2, the tufts from tf + 3
    expect(roofPlantShown('far', 15.9, 16)).toBe(false); expect(roofPlantShown('far', 16.2, 16)).toBe(true); expect(roofPlantShown('near', 16.2, 16)).toBe(false);
    expect(roofPlantShown('near', 17, 16)).toBe(true); expect(roofPlantShown('far', 17, 16)).toBe(false);
    expect(roofPlantShown('shrub', 17.9, 16)).toBe(false); expect(roofPlantShown('shrub', 18, 16)).toBe(true);
    expect(roofPlantShown('tuft', 18.9, 16)).toBe(false); expect(roofPlantShown('tuft', 19, 16)).toBe(true);
  });
  it('the crowns a light saturated green, #6cc04a to #a8e05a (21:20: greener)', () => {
    const hex = (c: number[]) => c.map((v) => Math.round(v * 255));
    expect(hex(roofTreeGreen(0))).toEqual([0x6c, 0xc0, 0x4a]); expect(hex(roofTreeGreen(1))).toEqual([0xa8, 0xe0, 0x5a]);
    for (let t = 0; t <= 1; t += 0.1) { const [r, g, b] = roofTreeGreen(t); expect(g).toBeGreaterThan(r); expect(g).toBeGreaterThan(b); }
  });
});
