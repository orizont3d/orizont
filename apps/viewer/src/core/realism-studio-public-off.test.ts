import { describe, expect, it } from 'vitest';
import { PUBLIC_THEMES } from '../../scripts/public-content';
import { resolveTheme } from '@orizont3d/viewer/core/config';
import { fxDefaults, fxOf } from '@orizont3d/viewer/core/fx';

describe('Extra realism, off on every public theme', () => {
  it('the defaults are off', () => {
    const d = fxDefaults();
    expect(d.groundImagery.enabled).toBe(false);
    expect(d.aerial.sun ?? 0).toBe(0);
  });
  for (const id of PUBLIC_THEMES) {
    it(`${id}: no orthophoto ground, no haze toward the sun, no cascaded shadows`, () => {
      const fx = fxOf(resolveTheme(id));
      expect(fx.groundImagery.enabled).toBe(false);
      expect(fx.aerial.sun ?? 0).toBe(0);
      expect(fx.realismLight.shadows).not.toBe('csm');
    });
  }
});
