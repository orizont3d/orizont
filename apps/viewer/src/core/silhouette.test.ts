import { describe, expect, it } from 'vitest';
import { mixHex, silhouetteK } from './silhouette';

const fog = { enabled: true, density: 0.004, thickness: 250, falloff: 2 };

describe('trees as silhouettes in a dense fog', () => {
  it('is off without the height fog or without strength, and darker as the fog thickens', () => {
    expect(silhouetteK({ ...fog, enabled: false }, 1)).toBe(0);
    expect(silhouetteK(fog, 0)).toBe(0);
    const thin = silhouetteK({ ...fog, density: 0.001 }, 1), thick = silhouetteK({ ...fog, density: 0.02 }, 1);
    expect(thick).toBeGreaterThan(thin);
    expect(thick).toBeLessThanOrEqual(1);
    expect(silhouetteK(fog, 0.5)).toBeCloseTo(silhouetteK(fog, 1) / 2);
  });

  it('mixes hex colours and leaves anything else alone', () => {
    expect(mixHex('#ffffff', '#000000', 0.5)).toBe('#808080');
    expect(mixHex('#3fb950', '#000000', 0)).toBe('#3fb950');
    expect(mixHex('rgba(0,0,0,0.5)', '#000000', 1)).toBe('rgba(0,0,0,0.5)');
  });
});
