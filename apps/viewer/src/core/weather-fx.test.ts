import { describe, expect, it } from 'vitest';
import { fxDefaults } from './fx';
import { FX_FAMILIES } from './fx-families';

describe('fx.windParticles', () => {
  it('is a tuned parameter, off by default', () => {
    const fx = fxDefaults() as unknown as Record<string, Record<string, unknown>>;
    expect(fx.windParticles.enabled).toBe(false);
    expect(fx.windParticles.count).toBeGreaterThan(0);
  });
  it('has its panel family, every param path under fx.windParticles', () => {
    const fam = FX_FAMILIES.find((f) => f.id === 'windParticles')!;
    expect(fam).toBeTruthy();
    expect(fam.params.every((p) => p.path.startsWith('fx.windParticles.'))).toBe(true);
    const fx = fxDefaults() as unknown as Record<string, Record<string, unknown>>;
    for (const p of fam.params) expect(Object.keys(fx.windParticles)).toContain(p.path.split('.')[2]);
  });
});
