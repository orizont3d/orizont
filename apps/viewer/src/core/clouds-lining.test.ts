// The clouds' silver / golden lining, lit from behind; off by default.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { CLOUDS, rimColorFor, rimGain } from './clouds';

describe('the clouds lit from behind (fx.clouds.rim)', () => {
  it('is off by default', () => { expect(CLOUDS.rim).toBe(0); expect(rimGain(1, 0.2, 0)).toBe(0); });
  it('gold with the Sun low, a warm white high; a named colour wins', () => {
    expect(rimColorFor(3.8)).toBe('#ffb866'); expect(rimColorFor(22)).toBe('#fff3df'); expect(rimColorFor(3.8, '#ffffff')).toBe('#ffffff');
  });
  it('strongest towards the Sun and on the thin edges, none away from it', () => {
    expect(rimGain(1, 0, 1)).toBeCloseTo(1, 9);
    expect(rimGain(1, 0, 1)).toBeGreaterThan(rimGain(1, 1, 1));
    expect(rimGain(0.95, 0.3, 1)).toBeGreaterThan(rimGain(0.5, 0.3, 1));
    expect(rimGain(-0.3, 0.3, 1)).toBe(0);
  });
  it('the shader adds only when asked and keeps the material\'s own compile hook', () => {
    const src = readFileSync(new URL('../three/cloud-layer.ts', import.meta.url), 'utf8');
    expect(src).toContain('own(shader, renderer)');
    expect(src).toContain('if (uRim > 0.0)');
  });
});
