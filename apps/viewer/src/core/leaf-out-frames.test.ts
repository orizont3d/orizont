import { describe, expect, it } from 'vitest';
import { spreadRanks } from './tree-bloom';

describe('the order\'s ties spread', () => {
  it('spreads a tie group evenly: trees with the same order key take one place each, in their order', () => {
    const r = spreadRanks([5, 5, 5, 9, 1], [0, 10]);
    expect([...r].map((x) => x.toFixed(2))).toEqual(['0.30', '0.50', '0.70', '0.90', '0.10']);
    const nodes = Array.from({ length: 600 }, (_, i) => 1000 + Math.floor(i / 20) * 7);
    const all = [...spreadRanks(nodes, [1000, 1100, 1300])].sort((x, y) => x - y);
    for (let i = 1; i < all.length; i++) expect(all[i]).toBeGreaterThan(all[i - 1]);
  });
});
