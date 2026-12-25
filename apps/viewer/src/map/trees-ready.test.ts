import { describe, expect, it } from 'vitest';
import { holdForTrees, parkTreesKey, streetTreesKey, TREE_HOLD_S, treesGone, treesLive, treesReadyFor } from './trees-ready';

describe('a step waits for its trees', () => {
  const fx = { streetTrees: { enabled: true, spacing: 9 }, treeLod: { enabled: true, fullPx: 40 } };
  it('asks nothing of a step without trees', () => {
    expect(streetTreesKey({})).toBeNull();
    expect(parkTreesKey({})).toBeNull();
    expect(treesReadyFor({})).toBe(true);
  });
  it('is ready only once the layer for that very look is live and settled', () => {
    const key = streetTreesKey(fx)!;
    expect(treesReadyFor(fx)).toBe(false);
    let settled = false;
    treesLive(key, () => settled);
    expect(treesReadyFor(fx)).toBe(false);
    settled = true;
    expect(treesReadyFor(fx)).toBe(true);
    // another look (another spacing) is not this one's layer
    expect(treesReadyFor({ ...fx, streetTrees: { enabled: true, spacing: 12 } })).toBe(false);
    treesGone(key);
    expect(treesReadyFor(fx)).toBe(false);
  });
  it('cards-only rows have their own key', () => {
    expect(streetTreesKey({ streetTrees: { enabled: true, cardsOnly: true } })).not.toBe(streetTreesKey({ streetTrees: { enabled: true } }));
  });
  it('holds while not ready, never past the cap', () => {
    expect(holdForTrees(false, 0)).toBe(true);
    expect(holdForTrees(false, TREE_HOLD_S - 0.01)).toBe(true);
    expect(holdForTrees(false, TREE_HOLD_S)).toBe(false);
    expect(holdForTrees(true, 0)).toBe(false);
  });
});
