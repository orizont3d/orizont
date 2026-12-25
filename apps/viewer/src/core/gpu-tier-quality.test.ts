// The realism theme's ez-trees and the water mirror's size follow the quality level only with `?f=gpu-tier`. Off,
// the values are the ones before (the same object, the same pixels: tolerance 0); on, with the low tier's floor
// (the 610M), the far trees turn to cards sooner and the live mirror is smaller.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { Map as MLMap } from 'maplibre-gl';
import { mirrorShareAt, treeLodAt, TIER_FLOOR } from './gpu-tier';
import { qualityFloor, tierQualityLevel } from '../map/quality';
import { TREE_LOD, treeLodLook } from '../three/trees/tree-lod';
import { mirrorTarget } from './quality-tiers';

const fakeMap = () => ({ setPixelRatio: vi.fn(), triggerRepaint: vi.fn() }) as unknown as MLMap;
/** The live mirror's target as reflection-layer.ts works it out (live share capped at 1/4, then the tier). */
const liveMirror = (m: MLMap, on: boolean, w: number, h: number, targetScale?: number) => mirrorTarget(w, h, mirrorShareAt(tierQualityLevel(m, on), Math.min(0.25, targetScale ?? 0.5)));

describe('ez-trees and the water mirror by the GPU tier', () => {
  it('flag off, low floor set: the trees keep the story look (the same object) and the mirror its size', () => {
    const m = fakeMap();
    qualityFloor(m, TIER_FLOOR.low);
    const level = tierQualityLevel(m, false);
    expect(level).toBe(0);
    for (const lod of [TREE_LOD, treeLodLook({ treeLod: { enabled: true, fullPx: 40 } }), { ...TREE_LOD, enabled: true, fullPx: Infinity }]) expect(treeLodAt(level, lod)).toBe(lod);
    expect(liveMirror(m, false, 2560, 1440)).toEqual({ w: 640, h: 360 });
    expect(liveMirror(m, false, 1280, 800, 0.2)).toEqual({ w: 256, h: 160 });
    expect(mirrorShareAt(level, 0.25)).toBe(0.25);
    qualityFloor(m, 0);
  });
  it('flag on, low tier: cards under 120 px (LOD on), the live mirror at 1/6', () => {
    const m = fakeMap();
    qualityFloor(m, TIER_FLOOR.low);
    const level = tierQualityLevel(m, true);
    expect(level).toBe(2);
    expect(treeLodAt(level, TREE_LOD)).toEqual({ ...TREE_LOD, enabled: true, fullPx: 120 });
    expect(TREE_LOD.enabled).toBe(false);
    // cards only (fullPx Infinity) stays as coarse as it was
    expect(treeLodAt(level, { ...TREE_LOD, enabled: true, fullPx: Infinity }).fullPx).toBe(Infinity);
    expect(liveMirror(m, true, 2560, 1440)).toEqual({ w: 427, h: 240 });
    expect(liveMirror(m, true, 2560, 1440).w).toBeLessThan(liveMirror(m, false, 2560, 1440).w);
    qualityFloor(m, 0);
  });
  it('flag on, mid tier: cards under 80 px, the mirror at 1/5; high tier: as off', () => {
    const m = fakeMap();
    qualityFloor(m, TIER_FLOOR.mid);
    expect(treeLodAt(tierQualityLevel(m, true), TREE_LOD).fullPx).toBe(80);
    expect(liveMirror(m, true, 2560, 1440)).toEqual({ w: 512, h: 288 });
    qualityFloor(m, TIER_FLOOR.high);
    expect(treeLodAt(tierQualityLevel(m, true), TREE_LOD)).toBe(TREE_LOD);
    expect(liveMirror(m, true, 2560, 1440)).toEqual({ w: 640, h: 360 });
  });
  it('the layers read it through tierQualityLevel (the flag-gated level), not the raw level', () => {
    const src = (p: string) => readFileSync(resolve(import.meta.dirname, '..', p), 'utf8');
    expect(src('three/reflection-layer.ts')).toMatch(/mirrorShareAt\(tierQualityLevel\(m\), Math\.min\(0\.25, this\.water\.targetScale \?\? 0\.5\)\)/);
    for (const f of ['map/street-trees.ts', 'map/park-trees.ts', 'map/osm-trees.ts']) expect(src(f), f).toMatch(/treeLodAt\(tierQualityLevel\(m\), treeLodLook\(/);
  });
});
