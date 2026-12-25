import { describe, expect, it } from 'vitest';
import { focusColorExpression, focusWeight } from './focus-radius';

describe('fx.focusRadius', () => {
  it('is 1 inside, 0 beyond the feather, soft between and falling', () => {
    expect([focusWeight(0, 100, 50), focusWeight(100, 100, 50), focusWeight(150, 100, 50), focusWeight(500, 100, 50)]).toEqual([1, 1, 0, 0]);
    expect(focusWeight(125, 100, 50)).toBeCloseTo(0.5, 6);
    expect(focusWeight(110, 100, 50)).toBeGreaterThan(focusWeight(140, 100, 50));
    expect(focusWeight(NaN, 100, 50)).toBe(0);
  });
  it('builds an interpolate on the distance to the point with the accent at the radius', () => {
    const e = focusColorExpression([23.59, 46.77], { enabled: true, radius: 120, feather: 60, accent: '#ff0000', dim: '#000000' }) as unknown[];
    expect(e[0]).toBe('interpolate');
    expect(e[2]).toEqual(['distance', { type: 'Point', coordinates: [23.59, 46.77] }]);
    expect(e.slice(3)).toEqual([120, '#ff0000', 180, '#000000']);
  });
});

import { focusRadiusOf } from './focus-radius';
describe('fx.focusRadius from a theme', () => {
  it('is off by default, completes a partial block and keeps the radius over 10 m', () => {
    expect(focusRadiusOf(undefined).enabled).toBe(false);
    expect(focusRadiusOf({ focusRadius: { enabled: true, radius: 2 } })).toMatchObject({ enabled: true, radius: 10, feather: 80 });
  });
  it('civic/raza-de-atentie switches it on', async () => {
    const { themeAsShown } = await import('./config');
    expect(focusRadiusOf(themeAsShown('civic', 'raza-de-atentie').fx).enabled).toBe(true);
    expect(focusRadiusOf(themeAsShown('civic').fx).enabled).toBe(false);
  });
});
