import { describe, expect, it } from 'vitest';
import { figureParts } from './scale-figure-layer';

describe('the 1.7 m figure for scale (B12.3)', () => {
  it('stands exactly its height, legs about half of it, a head on top', () => {
    const p = figureParts(1.7), top = Math.max(...p.map((x) => x.z + x.ht / 2));
    expect(top).toBeCloseTo(1.7, 6);
    expect(p.filter((x) => x.part === 'leg').every((x) => x.ht > 0.7 && x.ht < 0.85)).toBe(true);
    expect(p.find((x) => x.part === 'head')!.z).toBeGreaterThan(1.4);
  });
});
