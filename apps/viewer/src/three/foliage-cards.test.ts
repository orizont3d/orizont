// The planters' and the roof trees' foliage.
import { afterEach, describe, expect, it } from 'vitest';
import { setExportTime } from '../core/anim-clock';
import {
  FOLIAGE_SWAY_GLSL, ROOF_TREE_FRAG, ROOF_TREE_KINDS, ROOF_TREE_VERT, SHRUB_KINDS, foliageClock, foliageLeafMap, foliageMaterial, foliageSway, foliageUniforms,
  instanceJitter, roofShrubGeometry, roofTreeGeometry, tuftGeometry, roofTreeVariant, shrubGeometry, shrubVariant,
} from './foliage-cards';
import { pieceVariant } from './facade-plants-layer';
import type { PlantPiece } from './facade-walls';

afterEach(() => setExportTime(null));

describe('foliage cards: variants', () => {
  it('the variant is chosen by the seed, the same every time, and every variant is used', () => {
    const seeds = Array.from({ length: 400 }, (_, i) => (i * 0.61803398875) % 1);
    expect(seeds.map((s) => shrubVariant(s))).toEqual(seeds.map((s) => shrubVariant(s)));
    expect(new Set(seeds.map((s) => shrubVariant(s)))).toEqual(new Set(['box', 'flowering', 'grass']));
    expect(shrubVariant(0.1, 'trail')).toBe('creeper');
    expect(shrubVariant(0.9, 'climber')).toBe('creeper');
    expect(new Set(seeds.map(roofTreeVariant))).toEqual(new Set(ROOF_TREE_KINDS));
    const piece: PlantPiece = { wall: 3, along: 4.25, out: 0.2, z: 7.3, sx: 0.2, sy: 0.2, sz: 0.25, tone: 0.7, role: 'bush' };
    expect(pieceVariant(piece)).toBe(pieceVariant({ ...piece }));
    expect(pieceVariant({ ...piece, role: 'trail' })).toBe('creeper');
  });
  it('per instance: a turn, a scale within +/-25 % and a tint, all deterministic by the seed', () => {
    for (let i = 0; i < 200; i++) {
      const a = instanceJitter(i, i * 3, 7), b = instanceJitter(i, i * 3, 7);
      expect(a).toEqual(b);
      expect(a.scale).toBeGreaterThanOrEqual(0.75); expect(a.scale).toBeLessThanOrEqual(1.25);
      expect(a.tint).toBeGreaterThanOrEqual(0); expect(a.tint).toBeLessThan(1);
    }
  });
  it('each shrub is crossed leaf cards in the unit box, the same geometry every time, fewer cards far', () => {
    for (const k of SHRUB_KINDS) {
      const near = shrubGeometry(k), far = shrubGeometry(k, 'far');
      expect(near.getAttribute('position').array).toEqual(shrubGeometry(k).getAttribute('position').array);
      expect(far.index!.count).toBeLessThan(near.index!.count);
      expect(near.index!.count % 12).toBe(0); // two quads (four triangles) a card
      for (const a of ['uv', 'aAo', 'aBend', 'aFlower']) expect(near.getAttribute(a)).toBeTruthy();
      near.computeBoundingBox();
      const bb = near.boundingBox!;
      for (const v of [bb.min.x, bb.min.y, bb.min.z]) expect(v).toBeGreaterThanOrEqual(-1.0001);
      for (const v of [bb.max.x, bb.max.y, bb.max.z]) expect(v).toBeLessThanOrEqual(1.0001);
    }
    expect(Math.max(...(shrubGeometry('flowering').getAttribute('aFlower').array as Float32Array))).toBe(1);
  });
  it('a roof tree: a trunk (part 0) under leaf cards (part 1), 1 m high, its foot at 0', () => {
    for (const k of ROOF_TREE_KINDS) {
      const g = roofTreeGeometry(k);
      g.computeBoundingBox();
      expect(g.boundingBox!.min.z).toBeCloseTo(0, 2);
      expect(g.boundingBox!.max.z).toBeLessThanOrEqual(1.05);
      const parts = new Set(g.getAttribute('aPart').array as Float32Array);
      expect(parts).toEqual(new Set([0, 1]));
    }
  });
});

describe('foliage cards: the roof\'s understorey', () => {
  it('a low shrub and a carpet tuft: leaf cards, foot at 0, top at 1, within half a unit, the tuft 8 triangles', () => {
    for (const g of [roofShrubGeometry(), tuftGeometry()]) {
      g.computeBoundingBox();
      const b = g.boundingBox!;
      expect(b.min.z).toBeGreaterThanOrEqual(-0.0001); expect(b.max.z).toBeLessThanOrEqual(1.0001);
      for (const v of [b.min.x, b.min.y]) expect(v).toBeGreaterThanOrEqual(-0.5001);
      for (const v of [b.max.x, b.max.y]) expect(v).toBeLessThanOrEqual(0.5001);
      expect(new Set(g.getAttribute('aPart').array as Float32Array)).toEqual(new Set([1]));
    }
    expect(tuftGeometry().index!.count / 3).toBe(8);
  });
});

describe('foliage cards: material', () => {
  it('the planters\' leaves use the ez-tree leaf texture, cut at its alpha, both sides', () => {
    const m = foliageMaterial(foliageUniforms());
    expect(m.alphaTest).toBe(0.5);
    expect(m.map).toBe(foliageLeafMap());
    expect(m.map!.name).toBe('ez-tree-leaf');
    expect(m.side).toBe(2);
  });
  it('the roof trees discard below the leaf card\'s alpha and sway on uTime', () => {
    expect(ROOF_TREE_FRAG).toMatch(/texture2D\(uLeaf, vUv\)\.a < uAlphaTest\) discard/);
    expect(ROOF_TREE_VERT).toContain('foliageSway(position, aBend');
    expect(ROOF_TREE_VERT).toContain('uTime');
  });
});

describe('foliage cards: wind', () => {
  it('is a function of the clip time: the export frame\'s time, never the wall clock', () => {
    setExportTime(3.5);
    expect(foliageClock(false)).toBe(3.5);
    expect(foliageClock(true)).toBe(0);
    const p: [number, number, number] = [0.3, -0.2, 0.8];
    expect(foliageSway(p, 1, 0.4, 3.5, 1)).toEqual(foliageSway(p, 1, 0.4, foliageClock(false), 1));
    expect(foliageSway(p, 1, 0.4, 3.5, 1)).not.toEqual(foliageSway(p, 1, 0.4, 4.0, 1));
    // no sway without wind or at the foot (bend 0), and small (a few cm in the unit box)
    expect(foliageSway(p, 0, 0.4, 3.5, 1)).toEqual(p);
    expect(foliageSway(p, 1, 0.4, 3.5, 0)).toEqual(p);
    const d = foliageSway(p, 1, 0.4, 3.5, 1);
    expect(Math.hypot(d[0] - p[0], d[1] - p[1])).toBeLessThan(0.15);
    expect(FOLIAGE_SWAY_GLSL).not.toMatch(/performance|Date/);
  });
});
