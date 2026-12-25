// The particle engine's numbers: deterministic on the clock, pooled by the quality level, kinds as presets.
import { describe, expect, it } from 'vitest';
import { PARTICLE_PRESETS, particleAt, particleCount, pHash } from './particles';

describe('the particle engine (core/particles.ts)', () => {
  it('has the four kinds, each with a life, sizes and a colour', () => {
    for (const k of ['exhaust', 'dust', 'leaf', 'rain'] as const) {
      const p = PARTICLE_PRESETS[k];
      expect(p.kind).toBe(k); expect(p.life).toBeGreaterThan(0); expect(p.max).toBeGreaterThan(0); expect(p.color).toMatch(/^#/);
    }
    expect(PARTICLE_PRESETS.rain.rise).toBeLessThan(0);
    expect(PARTICLE_PRESETS.exhaust.rise).toBeGreaterThan(0);
  });
  it('counts by the quality level: all, 60 %, 30 %, none', () => {
    expect(particleCount(1000, 0)).toBe(1000);
    expect(particleCount(1000, 1)).toBe(600);
    expect(particleCount(1000, 2)).toBe(300);
    expect(particleCount(1000, 3)).toBe(0);
    expect(particleCount(1000, 9)).toBe(0);
  });
  it('a particle is a function of its index and the time: the same twice, born at its emitter, fading with age', () => {
    const spec = PARTICLE_PRESETS.exhaust;
    const a = particleAt(spec, 7, 3.2, [10, 20, 0]), b = particleAt(spec, 7, 3.2, [10, 20, 0]);
    expect(a).toEqual(b);
    expect(Math.abs(a.x - 10)).toBeLessThan(spec.spread + spec.drift[0] * spec.life + 0.01);
    expect(a.z).toBeGreaterThanOrEqual(0);
    expect(a.alpha).toBeGreaterThanOrEqual(0); expect(a.alpha).toBeLessThanOrEqual(spec.opacity);
    const young = particleAt(spec, 7, 0, [0, 0, 0]);
    expect(young.age).toBeCloseTo(pHash(7, 1));
    expect(pHash(7, 1)).not.toBe(pHash(8, 1));
  });
  it('a leaf sways and falls, rain falls fast and keeps its alpha', () => {
    const leaf = particleAt(PARTICLE_PRESETS.leaf, 3, 1, [0, 0, 8]);
    expect(leaf.z).toBeLessThan(8 + PARTICLE_PRESETS.leaf.spread);
    const rain = particleAt(PARTICLE_PRESETS.rain, 3, 0.4, [0, 0, 30]);
    expect(rain.alpha).toBeGreaterThan(0.3);
  });
});
