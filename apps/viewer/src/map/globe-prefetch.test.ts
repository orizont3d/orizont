import { describe, expect, it } from 'vitest';
import { planetTiles } from './globe-prefetch';

describe('the planet tiles asked for before the fly-out (B12.6)', () => {
  it('every tile of z0 to z3, 85 in all, from the template', () => {
    const t = planetTiles('https://t/{z}/{x}/{y}.pbf');
    expect(t).toHaveLength(1 + 4 + 16 + 64);
    expect(t[0]).toBe('https://t/0/0/0.pbf');
    expect(t).toContain('https://t/3/7/7.pbf');
  });
});
