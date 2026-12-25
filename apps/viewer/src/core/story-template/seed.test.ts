import { describe, expect, it } from 'vitest';
import { rngOf } from '../story-gen/prng';
import { fnv1a, seedOf } from './seed';

describe('story-template seed', () => {
  it('FNV-1a, 32 bits: the published test vectors', () => {
    expect(fnv1a('')).toBe(0x811c9dc5);
    expect(fnv1a('a')).toBe(0xe40c292c);
    expect(fnv1a('foobar')).toBe(0xbf9cf968);
  });

  it('the same cell and version give the same seed; another cell or version, another', () => {
    expect(seedOf('46.7700,23.5900', 1)).toBe(seedOf('46.7700,23.5900', 1));
    expect(seedOf('46.7700,23.5900', 1)).not.toBe(seedOf('46.7700,23.5910', 1));
    expect(seedOf('46.7700,23.5900', 1)).not.toBe(seedOf('46.7700,23.5900', 2));
  });

  it('every seed is one rngOf takes, and gives the same draws', () => {
    for (const cell of ['0,0', '-89.9999,-179.9999', '89.9999,179.9999', 'x'.repeat(200)]) {
      const seed = seedOf(cell, 1);
      expect(Number.isInteger(seed) && seed >= 1 && seed <= 2 ** 31).toBe(true);
      const a = rngOf(seed), b = rngOf(seed);
      expect([a.next(), a.int(0, 9), a.pick(['x', 'y', 'z'])]).toEqual([b.next(), b.int(0, 9), b.pick(['x', 'y', 'z'])]);
    }
  });
});
