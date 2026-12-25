import { describe, expect, it } from 'vitest';
import { LIGHT_MAP, maxBlend, poolAt } from './light-map';
import { fxDefaults } from '../core/fx';

describe('The light map of the mapped lamps', () => {
  const on = { ...LIGHT_MAP, enabled: true };
  it('is off by default', () => { expect(fxDefaults().lightMap.enabled).toBe(false); });
  it('is brightest at the lamp, dark at its radius and by day, in the lamp\'s own light', () => {
    const c = poolAt(on, 'sodium', '#ffd166', 0, 1);
    expect(c[0]).toBeGreaterThan(c[2]);
    expect(poolAt(on, 'led', '#ffd166', 0, 1)[2]).toBeGreaterThan(c[2]);
    expect(poolAt(on, 'sodium', '#ffd166', on.radius, 1)).toEqual([0, 0, 0]);
    expect(poolAt(on, 'sodium', '#ffd166', 0, 0)).toEqual([0, 0, 0]);
    expect(poolAt(on, null, '#ffd166', 5, 1)[0]).toBeLessThan(c[0]);
  });
  it('never burns where pools overlap: MAX keeps the brighter, unlike adding', () => {
    const a = poolAt(on, 'sodium', '#ffd166', 0, 1), b = poolAt(on, 'sodium', '#ffd166', 2, 1);
    const m = maxBlend(a, b);
    expect(m).toEqual(a);
    expect(Math.max(...m)).toBeLessThanOrEqual(on.gain + 1e-9);
    expect(a[0] + b[0]).toBeGreaterThan(m[0]);
  });
});
