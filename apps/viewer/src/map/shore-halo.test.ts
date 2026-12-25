// Finish F7: the shore halo's colour follows the map's lightness.
import { describe, expect, it } from 'vitest';
import { shoreColour } from './shore-halo';
import { resolveTheme } from '../core/config';

describe('the shore halo', () => {
  it('is darker than the water on a light map, lighter on a dark one, or the tuned colour', () => {
    const light = resolveTheme('civic'), dark = resolveTheme('noapte');
    expect(shoreColour(light)).toBe('#2b5f84');
    expect(shoreColour(dark)).toBe('#a9d6ff');
    expect(shoreColour({ ...light, fx: { ...light.fx, shoreHalo: { enabled: true, strength: 1, color: '#123456' } } } as never)).toBe('#123456');
  });
});
