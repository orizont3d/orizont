import { describe, expect, it } from 'vitest';
import { lightFactor, realismLightAt, linearOf } from '../core/realism-light';
import { FLAT_ROOF_GREY, ROOF_LIGHT_GLSL, roofBaseColour, roofLight, snowLight, type Rgb } from './roof-colour';

// The step's fx.roofs and the theme's realism light (exposure 0.62).
const look = { roofColor: '#a0614f', vary: 1, tagColours: true };
const exposure = { exposure: 0.62 };
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Rgb;
const luma = (c: Rgb) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const times = (a: Rgb, b: Rgb) => a.map((v, i) => Math.min(1, v * b[i])) as Rgb;
// The realism light on a face of vertical share nz, the Sun's cosine ndl (core/realism-light.ts, the GLSL's twin),
// the sky's irradiance as its two-colour twin straight up.
const at = (alt: number, nz: number, ndl: number): Rgb => {
  const l = realismLightAt(alt);
  return lightFactor(l, exposure, { ndl, nz, lit: 1, env: linearOf(l.skyTop) });
};

describe('the roofs read as tile red-brown or grey tin, varied, never black', () => {
  it('a pitched roof takes the roof colour varied per building, a flat top the grey varied the same way', () => {
    const pitched = new Set([1, 2, 3, 4, 5, 6].map((s) => roofBaseColour({}, s, look, false)));
    const flat = new Set([1, 2, 3, 4, 5, 6].map((s) => roofBaseColour({}, s, look, true)));
    expect(pitched.size).toBeGreaterThan(3);
    expect(flat.size).toBeGreaterThan(3);
    for (const c of pitched) { const [r, g, b] = hex(c!); expect(r).toBeGreaterThan(g); expect(g).toBeGreaterThanOrEqual(b - 0.02); }
    for (const c of flat) { const [r, g, b] = hex(c!); expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThan(0.06); }
    expect(roofBaseColour({}, 1, { ...look, vary: 0 }, true)).toBe(FLAT_ROOF_GREY);
  });
  it('a tagged roof:colour wins; no roof colour leaves the walls colour', () => {
    expect(roofBaseColour({ roof_colour: 'darkred' }, 1, look, false)).toBe('darkred');
    expect(roofBaseColour({ roof_colour: 'darkred' }, 1, { ...look, tagColours: false }, false)).not.toBe('darkred');
    expect(roofBaseColour({}, 1, { ...look, roofColor: '' }, true)).toBeNull();
  });
  it('the slope away from the summer noon Sun stays a red-brown, not the near-black of before', () => {
    const shade = at(60, 0.8, 0), up = at(60, 1, 0.87), tile = hex(roofBaseColour({}, 7, look, false)!);
    const now = times(tile, roofLight(shade, up)), before = times(tile, shade);
    expect(luma(now)).toBeGreaterThan(0.3);
    expect(luma(now)).toBeGreaterThan(luma(before));
    expect(now[0]).toBeGreaterThan(now[2]); // still warm: red over blue
    // the sunlit slope keeps its own (brighter) light
    const sunny = at(60, 0.8, 0.95);
    expect(roofLight(sunny, up)[0]).toBeGreaterThanOrEqual(sunny[0] * 0.99);
  });
  it('the floor follows the hour: at night the roofs stay dark', () => {
    const shade = at(-20, 0.8, 0), up = at(-20, 1, 0);
    expect(luma(roofLight(shade, up))).toBeLessThan(0.2);
  });
});

describe('the snow is white in the Sun, bluish only in shade', () => {
  const snow = hex('#f2f5f9');
  it('a sunlit snowy slope at the January late morning Sun is neutral white, not lilac', () => {
    for (const alt of [8, 14, 20, 30]) {
      const lit = at(alt, 0.8, 0.7), up = at(alt, 1, Math.sin((alt * Math.PI) / 180));
      const c = times(snow, snowLight(lit, up, 0.7));
      expect(Math.max(...c) - Math.min(...c)).toBeLessThan(0.05);
      expect(luma(c)).toBeGreaterThan(0.8);
    }
  });
  it('in shade it is cooler (blue over red) and darker than in the Sun, never black', () => {
    const lit = at(20, 0.8, 0), up = at(20, 1, 0.34);
    const c = times(snow, snowLight(lit, up, 0));
    expect(c[2]).toBeGreaterThan(c[0] + 0.05);
    expect(luma(c)).toBeGreaterThan(0.35);
    expect(luma(c)).toBeLessThan(luma(times(snow, snowLight(lit, up, 1))));
  });
  it('the GLSL twin carries the same constants', () => {
    expect(ROOF_LIGHT_GLSL).toContain('vec3 roofLight(vec3 shade, vec3 up)');
    expect(ROOF_LIGHT_GLSL).toContain('vec3 snowLight(vec3 shade, vec3 up, float sun)');
    expect(ROOF_LIGHT_GLSL).toContain('0.720');
  });
});
