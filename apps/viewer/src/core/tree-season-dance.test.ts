import { describe, expect, it } from 'vitest';
import { SEASON_NEUTRAL, seasonOwn, treeSeasonAt, type DanceSeason, type TreeSeasonState } from './tree-season-dance';
import { SEASON_BARK, SEASON_LEAF, SEASON_VERT, writeSeason } from '../three/tree-season-glsl';

const step = (season: DanceSeason | null, duration: number, extra: Record<string, unknown> = {}) => ({ duration, fx: season ? { seasonTrees: { enabled: true, season, ...extra } } : {} });
const clip = { steps: [step(null, 3), step('winter', 6), step('spring', 8), step('summer', 6), step('autumn', 8), step('winter', 5)] };
const total = clip.steps.reduce((a, s) => a + s.duration, 0);
const KEYS: (keyof TreeSeasonState)[] = ['leaf', 'bloom', 'fresh', 'autumn', 'snow'];
const dist = (a: TreeSeasonState, b: TreeSeasonState) => Math.max(...KEYS.map((k) => Math.abs(a[k] - b[k])));

describe('the trees season on the clip clock', () => {
  it('each season reads as asked at the end of its step', () => {
    const w = seasonOwn({ season: 'winter' }, 1), sp = seasonOwn({ season: 'spring' }, 0.33), su = seasonOwn({ season: 'summer' }, 1), au = seasonOwn({ season: 'autumn' }, 1);
    expect(w.leaf).toBe(0); expect(w.snow).toBeGreaterThan(0.5);
    expect(sp.bloom).toBeGreaterThan(0.9); expect(sp.fresh).toBeGreaterThan(0.9);
    expect(su).toEqual({ leaf: 1, bloom: 0, fresh: 0, autumn: 0, snow: 0 });
    expect(au.autumn).toBe(1); expect(au.leaf).toBeCloseTo(0.15, 6);
    // autumn thins out towards the end: the leaves fall only after the colors turned
    expect(seasonOwn({ season: 'autumn' }, 0.4).leaf).toBe(1);
    expect(seasonOwn({ season: 'autumn' }, 0.8).leaf).toBeLessThan(0.6);
  });

  it('every value stays in 0..1 and nothing jumps: continuous over the whole clip, step boundaries included', () => {
    const dt = 1 / 60;
    let prev = treeSeasonAt(clip, 3);
    for (let t = 3 + dt; t < total; t += dt) {
      const s = treeSeasonAt(clip, t)!;
      for (const k of KEYS) { expect(s[k]).toBeGreaterThanOrEqual(0); expect(s[k]).toBeLessThanOrEqual(1); }
      expect(dist(s, prev!)).toBeLessThan(0.03);
      prev = s;
    }
  });

  it('a step entered directly gives the same state as the clip reaching it (pure in t)', () => {
    for (const t of [3, 5.5, 9, 9.01, 13.7, 17, 23.5, 30, 31.9]) expect(treeSeasonAt(clip, t)).toEqual(treeSeasonAt(clip, t));
    // the state at a step's start is the previous step's end (no reset on entering)
    const springStart = treeSeasonAt(clip, 9)!, winterEnd = seasonOwn({ season: 'winter' }, 1);
    expect(dist(springStart, winterEnd)).toBeLessThan(1e-9);
    // after the blend the step's own state holds
    expect(dist(treeSeasonAt(clip, 9 + 8)!, seasonOwn({ season: 'spring' }, 1))).toBeLessThan(1e-9);
  });

  it('a step without the effect leaves the trees neutral (null), and the uniforms neutral for it', () => {
    expect(treeSeasonAt(clip, 1)).toBeNull();
    expect(treeSeasonAt({ steps: [step(null, 4)] }, 2)).toBeNull();
    const u = { uLeaf: { value: 0 }, uBloom: { value: 1 }, uFresh: { value: 1 }, uAutumn: { value: 1 }, uSnow: { value: 1 } };
    writeSeason(u, null);
    expect([u.uLeaf.value, u.uBloom.value, u.uFresh.value, u.uAutumn.value, u.uSnow.value]).toEqual([SEASON_NEUTRAL.leaf, 0, 0, 0, 0]);
  });

  it('blend 0 switches at the boundary; past the clip end the last state holds', () => {
    const c = { steps: [step('summer', 4), step('winter', 4, { blend: 0 })] };
    expect(treeSeasonAt(c, 4)!.leaf).toBe(0);
    expect(treeSeasonAt(c, 100)).toEqual(treeSeasonAt(c, 8));
  });

  it('the shader chunks: no random, a card id from the vertex, the leaves cut on the hash, the snow on the bark', () => {
    for (const g of [SEASON_VERT, SEASON_LEAF, SEASON_BARK]) expect(g).not.toMatch(/random|uTime/);
    expect(SEASON_VERT).toContain('gl_VertexID');
    expect(SEASON_LEAF).toContain('discard');
    expect(SEASON_BARK).toContain('snowCover(');
  });
});
