import { describe, expect, it } from 'vitest';

// No buildings in 3D, no shadows of them left on the ground.
import { withoutShadows } from './realism';
import { sunShadowsLook as shadowsOf } from '../core/sun-shadows';
describe('the buildings\' shadows go with the buildings', () => {
  it('turns the cast shadows off and keeps the rest of the look', () => {
    const theme = { fx: { sunShadows: { enabled: true, trees: true }, groundTones: { enabled: true } } };
    const off = withoutShadows(theme);
    expect(shadowsOf(off).enabled).toBe(false);
    expect((off.fx as Record<string, { enabled?: boolean }>).groundTones.enabled).toBe(true);
    expect(theme.fx.sunShadows.enabled).toBe(true);
  });
});
