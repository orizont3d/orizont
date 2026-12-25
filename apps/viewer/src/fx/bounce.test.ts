import { describe, expect, it } from 'vitest';
import { BOUNCE, bounceAt, bounceNow, setBounce } from './bounce';
import { fxDefaults } from '../core/fx';

describe('#169 the warm bounce on the walls\' feet', () => {
  it('is off by default and gives no light', () => {
    expect(fxDefaults().bounce.enabled).toBe(false);
    expect(bounceAt(BOUNCE, 0, 1)).toBe(0);
    setBounce(BOUNCE); expect(bounceNow().strength).toBe(0);
  });
  it('is strongest at the foot, falls off with height, none by day', () => {
    const on = { ...BOUNCE, enabled: true };
    expect(bounceAt(on, 0, 1)).toBeCloseTo(on.strength, 6);
    expect(bounceAt(on, on.band, 1)).toBeCloseTo(on.strength / Math.E, 6);
    expect(bounceAt(on, 30, 1)).toBeLessThan(bounceAt(on, 3, 1));
    expect(bounceAt(on, 0, 0)).toBe(0);
    setBounce(on); expect(bounceNow().strength).toBe(on.strength); setBounce(BOUNCE);
  });
});
