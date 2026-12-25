// The closest level of detail (fx.realismMax, fx.detail 'max'): the tested twins of the shaders' formulas, the
// shaders' text checked for what cannot be compiled here, the themes and the switch.
import { describe, expect, it } from 'vitest';
import { REALISM_MAX, RMAX, bumpNormal, groundOrigin, groundWetness, hash2D, noise2D, plasterHeight, puddleField, realismMaxValues, reliefFade, smoothstep, splashBand, tarSnake, voronoiBorder, walkField, wetDarkening, wetMasks, wetMirror, wetRoughness } from './realism-max';
import { REALISM_MAX_GLSL } from '../three/realism-max-glsl';
import { withDetail } from './detail-level';
import { fxDefaults } from './fx';
import { FX_FAMILIES } from './fx-families';
import { effectSources, methodLine } from '../fx/sources';
import volumesSource from '../three/volumes-layer.ts?raw';
import streetSource from '../three/street-surface-layer.ts?raw';
import styleLayersSource from '../map/style-layers.ts?raw';

describe('the level is off unless a look or the switch asks', () => {
  it('defaults off, and every strength the layers get is 0 while it is off', () => {
    expect(REALISM_MAX.enabled).toBe(false);
    expect(fxDefaults().realismMax).toEqual(REALISM_MAX);
    expect(Object.values(realismMaxValues(REALISM_MAX)).every((v) => v === 0)).toBe(true);
    expect(Object.values(realismMaxValues(undefined)).every((v) => v === 0)).toBe(true);
  });
  it('on, the strengths are the look\'s, kept in their ranges; a dry ground by default', () => {
    const v = realismMaxValues({ enabled: true, relief: 5, plaster: -1, wetness: Number.NaN });
    expect(v).toMatchObject({ relief: 2, plaster: 0, wetness: 0, tar: 1, oil: 1, gum: REALISM_MAX.gum });
    expect(realismMaxValues({ enabled: true }).wetness).toBe(0);
  });
  it('fx.detail max is street plus this level, the strengths left to the look', () => {
    const base = { bridges: { enabled: false }, helipads: { enabled: false }, streetLamps: { enabled: false }, furniture: false, crossings: false, shopFronts: { enabled: false }, realismMax: { ...REALISM_MAX, wetness: 0.4 } };
    const max = withDetail({ ...base, detail: 'max' as const });
    expect(max.streetLamps.enabled && max.furniture && max.crossings && max.shopFronts.enabled && max.bridges.enabled).toBe(true);
    expect(max.realismMax).toEqual({ ...REALISM_MAX, enabled: true, wetness: 0.4 });
    expect(withDetail({ ...base, detail: 'street' as const }).realismMax.enabled).toBe(false);
    expect(withDetail({ ...base }).realismMax.enabled).toBe(false);
  });
  it('is in the tuning panel and named illustrative, with its sources, in the sources line', () => {
    const fam = FX_FAMILIES.find((f) => f.id === 'realismMax');
    expect(fam?.params.map((p) => p.path)).toEqual(['enabled', 'relief', 'plaster', 'splash', 'streaks', 'wetness', 'wetSource', 'tar', 'oil', 'gum'].map((k) => `fx.realismMax.${k}`));
    expect(FX_FAMILIES.find((f) => f.id === 'detail')?.params[0]).toMatchObject({ options: ['schematic', 'city', 'street', 'max'] });
    const on = { realismMax: { enabled: true } };
    expect(methodLine(on, 'en')).toBe('Illustrative: surface relief, weathering, street wear and wet ground');
    const [src] = effectSources(on, { sources: {} } as never);
    expect(src.label.en).toContain('illustrative (wet by the look\'s setting, or after the hour\'s rain from Open-Meteo where the look asks)');
    expect(effectSources({ realismMax: { enabled: false } }, { sources: {} } as never)).toEqual([]);
  });
});

describe('the wet ground (after slop-newyork roadWetMasks)', () => {
  it('is wet by the look\'s setting, or with wetSource real only while the hour\'s weather says so', () => {
    const manual = { enabled: true, wetness: 0.8 }, real = { enabled: true, wetness: 0.8, wetSource: 'real' as const };
    expect(groundWetness(manual, null)).toBe(0.8);
    expect(groundWetness(manual, { wet: false, rainMm: 0 })).toBe(0.8);
    expect(groundWetness(real, null)).toBe(0);                              // no snapshot: no rain invented
    expect(groundWetness(real, undefined)).toBe(0);
    expect(groundWetness(real, { wet: false, rainMm: 0 })).toBe(0);         // a dry hour
    expect(groundWetness(real, { wet: true, rainMm: 1.2 })).toBe(0.8);      // raining
    expect(groundWetness(real, { wet: true, rainMm: 0 })).toBeCloseTo(0.8 * RMAX.afterRain, 9); // the hours after
    expect(groundWetness({ ...real, enabled: false }, { wet: true, rainMm: 1.2 })).toBe(0);     // the level off
    expect(groundWetness(undefined, { wet: true, rainMm: 1.2 })).toBe(0);
    expect(REALISM_MAX.wetSource).toBe('manual');
  });
  it('a dry day has no standing water and no film, whatever the field', () => {
    for (const field of [0, 0.5, 0.8, 1]) expect(wetMasks(field, 0)).toMatchObject({ puddle: 0, film: 0 });
    expect(wetMasks(0.5, 0).damp).toBe(0);
    expect(wetDarkening(wetMasks(0.5, 0))).toBe(1);
  });
  it('the pools appear in the lowest spots first, then grow and merge as the wetness rises', () => {
    const share = (w: number, drainage = 0) => { let n = 0, on = 0; for (let x = 0; x < 60; x += 0.75) for (let y = 0; y < 60; y += 0.75) { n++; if (wetMasks(puddleField(x, y), w, drainage).puddle > 0.5) on++; } return on / n; };
    const s = [0.1, 0.3, 0.5, 0.75, 1].map((w) => share(w));
    expect(s[0]).toBe(0);
    for (let i = 1; i < s.length; i++) expect(s[i]).toBeGreaterThanOrEqual(s[i - 1]);
    expect(s[4]).toBeGreaterThan(s[1]);
    expect(s[4]).toBeLessThan(0.6); // never a sheet of water
    // a spot under water at one wetness stays under water at a higher one
    for (let x = 0; x < 40; x += 1.3) { const f = puddleField(x, x * 0.7); if (wetMasks(f, 0.5).puddle > 0.99) expect(wetMasks(f, 0.9).puddle).toBeGreaterThan(0.99); }
    // the footway drains better: fewer pools at the same wetness and field
    expect(wetMasks(0.7, 0.8, RMAX.walkDrainage).puddle).toBeLessThanOrEqual(wetMasks(0.7, 0.8).puddle);
    expect(wetMasks(0.6, 1, RMAX.walkDrainage).puddle).toBe(0); expect(wetMasks(0.6, 1).puddle).toBe(1);
  });
  it('the damp stains ring the pools: damp wherever there is standing water', () => {
    for (const w of [0.3, 0.6, 1]) for (let f = 0; f <= 1; f += 0.02) { const m = wetMasks(f, w); if (m.puddle > 0) expect(m.damp).toBe(1); }
  });
  it('water darkens, smooths and mirrors: his numbers', () => {
    const pool = { damp: 1, puddle: 1, film: 1 }, dry = { damp: 0, puddle: 0, film: 0 };
    expect(wetDarkening(pool)).toBeCloseTo(RMAX.poolDark * RMAX.filmDark, 9);
    expect(wetDarkening({ damp: 1, puddle: 0, film: 0 })).toBeCloseTo(RMAX.dampDark, 9);
    expect(wetRoughness(0.62, dry)).toBe(0.62);
    expect(wetRoughness(0.62, pool)).toBeCloseTo(0.1, 9);
    expect(wetRoughness(0.9, { damp: 0, puddle: 0, film: 1 })).toBeCloseTo(0.9 + (0.68 - 0.9) * 0.7, 9);
    expect(wetMirror(1, dry)).toBe(0);
    expect(wetMirror(1, pool)).toBeCloseTo(0.032, 9);        // seen from above a pool only darkens
    expect(wetMirror(0, pool)).toBe(0.85);                   // at a grazing view it is the sky
    expect(wetMirror(0.2, pool)).toBeGreaterThan(wetMirror(0.2, { damp: 1, puddle: 0, film: 1 }));
  });
  it('the fields stay within 0..1 and are the same wherever they are asked', () => {
    for (let i = 0; i < 200; i++) { const x = i * 3.7 - 300, y = i * 1.9 + 40; for (const v of [puddleField(x, y), walkField(x, y), noise2D(x, y), hash2D(x, y)]) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); } }
    expect(puddleField(12.5, -7.25)).toBe(puddleField(12.5, -7.25));
    expect(noise2D(3, 4)).toBe(hash2D(3, 4)); // the lattice points carry the hash
    expect(noise2D(3.5, 4)).toBeCloseTo((hash2D(3, 4) + hash2D(4, 4)) / 2, 9);
  });
});

describe('the street\'s wear (after slop-newyork)', () => {
  it('the distance to a Voronoi cell\'s border is 0 on it and at most half a cell\'s diagonal', () => {
    let min = 9, max = 0;
    for (let i = 0; i < 4000; i++) { const d = voronoiBorder(i * 0.0173, i * 0.0291); min = Math.min(min, d); max = Math.max(max, d); expect(d).toBeGreaterThanOrEqual(0); }
    expect(min).toBeLessThan(0.01); expect(max).toBeLessThan(1.5);
  });
  it('the sealed cracks are thin, sparse, and gone before they shrink under a pixel', () => {
    let on = 0, n = 0;
    for (let x = 0; x < 120; x += 0.05) for (const y of [3.1, 47.7, 80.2]) { n++; const t = tarSnake(x, y, 0.004); expect(t).toBeGreaterThanOrEqual(0); expect(t).toBeLessThanOrEqual(1); if (t > 0.5) on++; }
    expect(on).toBeGreaterThan(0);
    expect(on / n).toBeLessThan(0.05);
    for (let x = 0; x < 60; x += 0.37) expect(tarSnake(x, 3.1, 0.12)).toBe(0);
    // widened to 0.6 px, its darkness compensated: never more cover far than near along the same line
    const near = tarSnake(10, 3.1, 0.004), far = tarSnake(10, 3.1, 0.08);
    expect(far).toBeLessThanOrEqual(Math.max(near, 0.5));
  });
});

describe('the walls', () => {
  it('a flat height leaves the normal alone; a rising height tilts it against the rise', () => {
    const n: [number, number, number] = [0, -1, 0]; // a wall facing south; screen x along the wall (east), screen y up
    const dpdx: [number, number, number] = [0.01, 0, 0], dpdy: [number, number, number] = [0, 0, 0.01];
    expect(bumpNormal(n, dpdx, dpdy, 0, 0)).toEqual([0, -1, 0]);
    const east = bumpNormal(n, dpdx, dpdy, 0.002, 0);   // the wall comes out towards the east: its face turns west
    expect(east[0]).toBeLessThan(0); expect(east[1]).toBeLessThan(0); expect(east[2]).toBeCloseTo(0, 9);
    expect(Math.hypot(...east)).toBeCloseTo(1, 9);
    expect(east[0] / -east[1]).toBeCloseTo(-0.2, 9);    // a slope of 2 mm per cm
    const up = bumpNormal(n, dpdx, dpdy, 0, 0.002);     // out towards the top: its face turns down
    expect(up[2]).toBeLessThan(0); expect(up[0]).toBeCloseTo(0, 9);
    // the same whichever way the screen runs along the wall
    const mirrored = bumpNormal(n, [-0.01, 0, 0], dpdy, -0.002, 0);
    expect(mirrored[0]).toBeCloseTo(east[0], 9); expect(mirrored[1]).toBeCloseTo(east[1], 9);
  });
  it('the relief fades with the distance and once a facade cell is a few pixels', () => {
    expect(reliefFade(5, 0.001)).toBe(1);
    expect(reliefFade(150, 0.001)).toBe(0);
    expect(reliefFade(5, 0.1)).toBe(0);
    expect(reliefFade(60, 0.001)).toBeGreaterThan(reliefFade(100, 0.001));
  });
  it('the plaster is mostly flat with sparse sharp grains', () => {
    expect(plasterHeight(0.5)).toBe(0); expect(plasterHeight(0)).toBe(1); expect(plasterHeight(1)).toBe(1);
    let high = 0; for (let i = 0; i <= 100; i++) if (plasterHeight(i / 100) > 0.5) high++;
    expect(high).toBeLessThan(15);
  });
  it('the splash-back is full at the ground and gone by about half a metre, its top wandering', () => {
    expect(splashBand(0)).toBe(1);
    expect(splashBand(RMAX.splashHeight)).toBe(0);
    expect(splashBand(0.2)).toBeGreaterThan(splashBand(0.4));
    expect(splashBand(0.6, 1, 1)).toBeGreaterThan(0); expect(splashBand(0.2, 0, 0)).toBe(0);
    expect(smoothstep(1, 0, 0.25)).toBeCloseTo(1 - smoothstep(0, 1, 0.25), 9);
  });
});

describe('the ground\'s patterns stay put when the layer is built around another centre', () => {
  it('the origin moves by the metres between the two centres', () => {
    const a = groundOrigin(23.5899, 46.7694), b = groundOrigin(23.5912, 46.7703);
    const k = 111320 * Math.cos(46.8 * Math.PI / 180);
    expect(b[0] - a[0]).toBeCloseTo(0.0013 * k, 3); expect(b[1] - a[1]).toBeCloseTo(0.0009 * 111320, 3);
    for (const v of [...a, ...b]) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(RMAX.wrap); }
  });
});

// GLSL ES 3.00 keywords as names stop the whole shader: checked on the new text.
const GLSL3_KEYWORDS = ['flat', 'smooth', 'centroid', 'sample', 'patch', 'subroutine', 'layout', 'precise', 'invariant', 'switch', 'case', 'default', 'uint', 'input', 'output', 'filter', 'sizeof', 'cast', 'namespace', 'using', 'resource', 'coherent', 'volatile', 'restrict', 'readonly', 'writeonly', 'common', 'partition', 'active', 'external', 'half', 'fixed', 'unsigned', 'superp', 'long', 'short', 'double', 'inline', 'noinline', 'public', 'static', 'extern', 'interface', 'union', 'template', 'this', 'goto', 'class', 'enum', 'typedef', 'texture'];
const declared = (src: string) => Array.from(src.matchAll(/\b(?:float|int|bool|[biu]?vec[234]|mat[234])\s+([A-Za-z_]\w*)\s*[=;,)(]/g), (m) => m[1]);

describe('the shaders\' text', () => {
  it('the shared block carries the sources\' numbers, names no GLSL ES 3 keyword and never runs smoothstep backwards', () => {
    expect(declared(REALISM_MAX_GLSL).filter((v) => GLSL3_KEYWORDS.includes(v))).toEqual([]);
    for (const m of REALISM_MAX_GLSL.matchAll(/smoothstep\((-?\d+\.\d+), (-?\d+\.\d+),/g)) expect(Number(m[1])).toBeLessThan(Number(m[2]));
    for (const fn of ['rmHash', 'rmNoise', 'rmVoronoiBorder', 'rmBump', 'rmReliefFade', 'rmPlaster', 'rmSplash', 'rmSplashColour', 'rmPuddleField', 'rmWalkField', 'rmWetMasks', 'rmWetDark', 'rmWetRough', 'rmWetMirror', 'rmTarSnakes', 'rmOilDrip', 'rmGum', 'rmGumColour']) expect(REALISM_MAX_GLSL).toContain(` ${fn}(`);
    expect(REALISM_MAX_GLSL).toContain('mix(0.86, 0.56, clamp((wet - 0.1) / 0.55, 0.0, 1.0))');
    expect(REALISM_MAX_GLSL).toContain('pow(abs(n * 2.0 - 1.0), 5.25)');
    expect(REALISM_MAX_GLSL).toContain('vec3(0.78, 0.9, 0.62)');
    expect(REALISM_MAX_GLSL).toContain('vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);');
    // the only derivatives are rmBump's
    expect(REALISM_MAX_GLSL.match(/dFdx|dFdy|fwidth/g)?.length).toBe(4);
  });
  it('the walls take the relief through the lighting only, and nothing changes while the strengths are 0', () => {
    const frag = volumesSource.slice(volumesSource.indexOf('const FRAG ='), volumesSource.indexOf('type Spec ='));
    expect(frag).toContain('${REALISM_MAX_GLSL}');
    expect(frag).toContain('if (uRmRelief > 0.0) nL = rmBump(n, vWorld, roof ? 0.0 : rmH * uRmRelief);');
    expect(frag).toContain('float ndl = max(0.0, dot(nL, uSun));');
    // the shadow lookup keeps the geometry's normal
    expect(frag).toContain('sunShadow(vec2(vWorld.x - uSunFieldLocal.x, uSunFieldLocal.y - vWorld.y), vH, n)');
    for (const u of ['uRmRelief', 'uRmPlaster', 'uRmSplash', 'uRmStreaks']) {
      expect(frag).toContain(`uniform float ${u};`);
      expect(volumesSource).toContain(`${u}: { value: 0 }`);
      expect(frag).toMatch(new RegExp(`if \\(${u} > 0\\.0`));
    }
    expect(volumesSource).toContain('const rm = realismMaxValues({ ...REALISM_MAX, ...fx.realismMax });');
    expect(declared(frag).filter((v) => GLSL3_KEYWORDS.includes(v))).toEqual([]);
  });
  it('the ground takes the wear and the water on its own coordinates, and nothing changes while the strengths are 0', () => {
    expect(streetSource).toContain('${REALISM_MAX_GLSL}');
    expect(streetSource).toContain('vec2 gw = vPos.xy + uRmOrigin;');
    expect(streetSource).toContain('this.common.uRmOrigin.value.fromArray(groundOrigin(c.lng, c.lat));');
    for (const u of ['uRmWet', 'uRmTar', 'uRmOil', 'uRmGum']) {
      expect(streetSource).toContain(`uniform float ${u};`);
      expect(streetSource).toContain(`${u}: { value: 0 }`);
      expect(streetSource).toMatch(new RegExp(`if \\(${u} > 0\\.0`));
    }
    expect(streetSource).toContain('this.common.uRmWet.value = groundWetness(this.max, this.weather);');
    expect(styleLayersSource).toContain('streetSurfaceOf.get(m)?.setWeather(weatherNow(place, t));');
    const shaders = streetSource.slice(streetSource.indexOf('const COMMON ='), streetSource.indexOf('function raw('));
    expect(declared(shaders).filter((v) => GLSL3_KEYWORDS.includes(v))).toEqual([]);
  });
});

