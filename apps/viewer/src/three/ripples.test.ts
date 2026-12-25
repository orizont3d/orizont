// The LEAN waves can stand with z up (the map layers' frame) as well as y up (the diorama's); the ripples are off
// by default.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fxDefaults } from '../core/fx';

describe('the ripples on the water', () => {
  it('give the LEAN material a z-up frame beside the diorama\'s y-up one', () => {
    const src = readFileSync(new URL('./lean-water.ts', import.meta.url), 'utf8');
    expect(src).toContain("up === 'z' ? 'vWaterPos.xy' : 'vWaterPos.xz'");
    expect(src).toContain("vec3(-g_waves.x, -g_waves.y, 1.0)");
    expect(src).toContain('lean-water-${up}');
  });
  it('are off by default', () => {
    const r = fxDefaults().reflections;
    expect(r.ripples).toBe(false);
    expect(r.rippleOpacity).toBeGreaterThan(0);
  });
});
