// fx.floodWater: everything that can be held without a GPU. The pure numbers of core/flood-water.ts, the look inside
// an extent, the uniforms and the text of the GLSL surface (three/water-mirror.ts), the map's switch.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  BANK_LAYER, DEPTH_CLASSES, FLOOD_TIERS, FLOOD_WATER, FLOOD_WATER_FLAG, FLOOD_WATER_SHEET, bankLayer, bandIndex, classDepth, classOpacity, depthLegend,
  floodClock, floodPixel, floodSurface, floodTier, floodWaterDemo, floodWaterFlagged, hexToLinear, lightness, linearToSrgb, liteLayers, luminance, onGround, pxPerMeter, reflectShare,
  srgbToLinear, worstClassStep, type RGB,
} from './flood-water';
import { EXTENT_MAX_OPACITY, NO_DEPTH_BAND, bandsOf, extentLook } from './official-flood';
import { WATER, type WaterLook } from './water';
import { fxOf } from './fx';
import { FX_FAMILIES } from './fx-families';
import { FLOOD_SURFACE_GLSL, applyWaterLook, waterSurfaceMaterial, waterUniforms } from '../three/water-mirror';
import { floodWaterOn } from '../map/flood-water';
import type { Theme } from './types';

const ON = { ...FLOOD_WATER, enabled: true };

describe('the flag and the defaults', () => {
  it('is off by default and asks for ?f=apa-z26', () => {
    expect(FLOOD_WATER.enabled).toBe(false);
    expect(fxOf({} as Theme).floodWater.enabled).toBe(false);
    expect(floodWaterFlagged('')).toBe(false);
    expect(floodWaterFlagged(null)).toBe(false);
    expect(floodWaterFlagged('?f=zi20-tabla')).toBe(false);
    expect(floodWaterFlagged(`?f=${FLOOD_WATER_FLAG}`)).toBe(true);
    expect(floodWaterFlagged(`?story=26-ape-cluj&f=zi20-tabla,${FLOOD_WATER_FLAG}`)).toBe(true);
  });
  it('the map draws it only with the look, the flag and an extent together', () => {
    const theme = (enabled: boolean) => ({ fx: { floodWater: { enabled } } }) as unknown as Theme;
    const inExtent: WaterLook = { ...WATER, enabled: true, extent: { rp: 100 } };
    expect(floodWaterOn(theme(true), inExtent, true, false)).toBe(true);
    expect(floodWaterOn(theme(true), inExtent, false, false)).toBe(false);
    expect(floodWaterOn(theme(false), inExtent, true, false)).toBe(false);
    expect(floodWaterOn(theme(true), { ...WATER, enabled: true }, true, false)).toBe(false);
    expect(floodWaterOn(theme(true), { ...inExtent, enabled: false }, true, false)).toBe(false);
    // the demo flag stands in for the step's switch, never for the extent or the main flag
    expect(floodWaterOn(theme(false), inExtent, true, true)).toBe(true);
    expect(floodWaterOn(theme(false), { ...WATER, enabled: true }, true, true)).toBe(false);
    expect(floodWaterOn(theme(false), inExtent, false, true)).toBe(false);
    expect(floodWaterDemo('?f=apa-z26-demo')).toBe(false);
    expect(floodWaterDemo('?f=apa-z26,apa-z26-demo')).toBe(true);
    expect(floodWaterDemo('?f=apa-z26')).toBe(false);
  });
  it('has a panel family whose paths are all in the defaults', () => {
    const fam = FX_FAMILIES.find((f) => f.id === 'floodWater');
    expect(fam).toBeDefined();
    for (const p of fam!.params) expect(Object.keys(FLOOD_WATER)).toContain(p.path.replace('fx.floodWater.', ''));
  });
});

describe('depth: classes, never a gradient', () => {
  it('the classes are the pipeline bands and the open class stands at its lower bound', () => {
    expect(DEPTH_CLASSES.map((c) => [c.from, c.to])).toEqual([[0, 0.5], [0.5, 1], [1, 2], [2, null]]);
    expect([0, 1, 2, 3].map(classDepth)).toEqual([0.25, 0.75, 1.5, 2]);
  });
  it('the opacity grows with the class and never passes the extent maximum', () => {
    const a = [0, 1, 2, 3].map((b) => classOpacity(b, ON));
    for (let i = 0; i < 3; i++) expect(a[i + 1]).toBeGreaterThan(a[i]);
    expect(a[0]).toBeGreaterThan(ON.opacityMin);
    expect(a[3]).toBeLessThanOrEqual(EXTENT_MAX_OPACITY);
    expect(classOpacity(3, { ...ON, opacityMax: 1, absorb: 50 })).toBeLessThanOrEqual(EXTENT_MAX_OPACITY);
    // Beer-Lambert at the class midpoint
    expect(a[1]).toBeCloseTo(ON.opacityMin + (EXTENT_MAX_OPACITY - ON.opacityMin) * (1 - Math.exp(-ON.absorb * 0.75)), 10);
  });
  it('a polygon without a depth claims no water column and takes the gray, not a ramp color', () => {
    expect(classOpacity(NO_DEPTH_BAND, ON)).toBe(ON.opacityMin);
    expect(bandIndex(NO_DEPTH_BAND)).toBe(4);
    expect(bandIndex(7)).toBe(4);
    expect(bandIndex(Number.NaN)).toBe(4);
    expect([0, 1, 2, 3].map(bandIndex)).toEqual([0, 1, 2, 3]);
    const s = floodSurface(ON);
    expect(s.ramp[4]).toBe(ON.unknown);
    expect([ON.c0, ON.c1, ON.c2, ON.c3]).not.toContain(ON.unknown);
    expect(bandsOf([{ band: 0 }, { band: 3 }, { band: 4 }, { band: -1 }, { band: Number.NaN }])).toEqual([0, 3, 4, 4, 4]);
  });
  it('the ramp is one hue ordered by lightness, deeper darker', () => {
    const l = [ON.c0, ON.c1, ON.c2, ON.c3].map((h) => lightness(luminance(hexToLinear(h).map(linearToSrgb) as RGB)));
    for (let i = 0; i < 3; i++) expect(l[i] - l[i + 1]).toBeGreaterThan(12);
  });
  it('the legend shows the colors the shader reads', () => {
    const rows = depthLegend(ON, 'en'), s = floodSurface(ON);
    expect(rows.map((r) => r.color)).toEqual(s.ramp);
    expect(rows.map((r) => r.label)).toEqual(['under 0.5 m', '0.5 to 1 m', '1 to 2 m', 'over 2 m', 'depth not given']);
    expect(depthLegend(ON, 'ro')[4].label).toBe('adâncime nedată');
  });
});

describe('the reflection: added, capped, safe for the data colors', () => {
  const s = floodSurface(ON);
  it('rises from above to a grazing view and never passes its cap', () => {
    expect(reflectShare(1, s)).toBeCloseTo(ON.reflectBase, 10);
    expect(reflectShare(0, s)).toBeCloseTo(ON.reflect, 10);
    for (let c = 0; c < 1; c += 0.1) expect(reflectShare(c, s)).toBeGreaterThanOrEqual(reflectShare(c + 0.1, s));
    const wild = floodSurface({ ...ON, reflect: 0.9, reflectBase: 0.7 });
    for (const c of [0, 0.3, 1]) expect(reflectShare(c, wild)).toBeLessThanOrEqual(ON.reflectMax);
  });
  it('added light only lightens and never clips', () => {
    const white: RGB = [1, 1, 1];
    for (const band of [0, 1, 2, 3, 4]) {
      const dry = floodPixel(s, band, 1, [0, 0, 0]), lit = floodPixel(s, band, 0, white, 5, white);
      dry.rgb.forEach((c, k) => { expect(lit.rgb[k]).toBeGreaterThanOrEqual(c); expect(lit.rgb[k]).toBeLessThanOrEqual(1); });
      expect(dry.rgb).toEqual(hexToLinear(s.ramp[band]));
      expect(lit.alpha).toBe(dry.alpha);
    }
  });
  it('with the defaults deeper is darker on screen under every sky, view and ground checked', () => {
    const w = worstClassStep(ON);
    expect(w.plain).toBeGreaterThan(3);
    expect(w.glint).toBeGreaterThan(1);
  });
  it('a clear day from a map pitch keeps wide steps between the classes', () => {
    const sky = hexToLinear('#3f6fb5'), ground: RGB = [0.6, 0.6, 0.58];
    const l = [0, 1, 2, 3].map((b) => lightness(luminance(onGround(floodPixel(s, b, 0.5, sky), ground))));
    for (let i = 0; i < 3; i++) expect(l[i] - l[i + 1]).toBeGreaterThan(7);
  });
  it('the check catches a look that breaks the order (so a tuned look can be tested)', () => {
    expect(worstClassStep({ ...ON, opacityMin: 0.5, reflect: 0.35, reflectMax: 0.35, glint: 0.25 }).plain).toBeLessThan(0);
  });
  it('the color helpers invert each other', () => {
    for (const c of [0, 0.02, 0.2, 0.5, 1]) expect(linearToSrgb(srgbToLinear(c))).toBeCloseTo(c, 10);
    expect(hexToLinear('#fff')).toEqual([1, 1, 1]);
  });
});

describe('tiers and reduced motion', () => {
  it('the tier follows the quality level unless pinned', () => {
    expect([0, 1, 2, 3, 9, -2, Number.NaN].map((l) => floodTier(l))).toEqual([0, 1, 2, 3, 3, 0, 0]);
    expect(floodTier(3, 'full')).toBe(0);
    expect(floodTier(0, 'lite')).toBe(3);
  });
  it('each lower tier costs less and none changes the data', () => {
    const t = ([0, 1, 2, 3] as const).map((level) => floodSurface(ON, { level }));
    for (let i = 0; i < 3; i++) {
      expect(t[i + 1].targetScale).toBeLessThanOrEqual(t[i].targetScale);
      expect(t[i + 1].frameSkip).toBeGreaterThan(t[i].frameSkip);
      expect(t[i + 1].waves).toBeLessThanOrEqual(t[i].waves);
      expect(t[i + 1].ramp).toEqual(t[0].ramp);
      expect(t[i + 1].alpha).toEqual(t[0].alpha);
    }
    expect(t[0].frameSkip).toBe(1);
    expect(t[3]).toMatchObject({ waves: 0, ripple: 0, glint: 0, mirrorSky: false, city: false });
    expect(Object.keys(FLOOD_TIERS)).toHaveLength(4);
  });
  it('the city is mirrored only when asked', () => {
    expect(floodSurface(ON).city).toBe(false);
    expect(floodSurface({ ...ON, city: true }).city).toBe(true);
  });
  it('reduced motion freezes the wave field, the surface stays', () => {
    const s = floodSurface(ON, { reduced: true });
    expect(s.still).toBe(true);
    expect(s.alpha).toEqual(floodSurface(ON).alpha);
    expect(floodClock(12.5, true)).toBe(0);
    expect(floodClock(12.5, false)).toBe(12.5);
  });
});

describe('inside the extent', () => {
  const base: WaterLook = { ...WATER, enabled: true, extent: { rp: 100 }, shoreFade: 30, lamps: true, opacity: 0.96 };
  it('without the flood surface the extent is flat, as before', () => {
    expect(extentLook(base)).toMatchObject({ calm: 0, ripple: 0, distortion: 0, shoreFade: 0, lamps: false, cityFromZoom: Infinity, opacity: EXTENT_MAX_OPACITY });
  });
  it('with it the waves and ripples are a share, the edge stays hard, the city stays out', () => {
    const s = floodSurface(ON), look = extentLook({ ...base, flood: s });
    expect(look.calm).toBe(s.waves);
    expect(look.ripple).toBeCloseTo(WATER.ripple * s.ripple, 10);
    expect(look.distortion).toBeCloseTo(WATER.distortion * s.waves, 10);
    expect(look).toMatchObject({ shoreFade: 0, lamps: false, cityFromZoom: Infinity, mirrorSky: true, targetScale: 0.5, opacity: EXTENT_MAX_OPACITY });
    expect(extentLook({ ...base, flood: floodSurface({ ...ON, city: true }) }).cityFromZoom).toBe(WATER.cityFromZoom);
    expect(extentLook({ ...base, flood: floodSurface(ON, { level: 3 }) })).toMatchObject({ calm: 0, mirrorSky: false });
  });
  it('outside an extent the flood surface is dropped: the basemap water is never touched', () => {
    const look = extentLook({ ...WATER, enabled: true, flood: floodSurface(ON) });
    expect(look.flood).toBeNull();
    expect(look.calm).toBeUndefined();
  });
});

describe('the GLSL surface (three/water-mirror.ts)', () => {
  const s = floodSurface(ON);
  it('the uniforms carry the surface, and are off without it or outside an extent', () => {
    const u = waterUniforms({ ...WATER, enabled: true, extent: { rp: 100 }, flood: s }, { value: 0 });
    expect(u.uFlood.value).toBe(1);
    expect([u.uRamp0, u.uRamp1, u.uRamp2, u.uRamp3, u.uRampU].map((c) => `#${c.value.getHexString()}`)).toEqual(s.ramp);
    u.uFloodAlpha.value.toArray().forEach((a, i) => expect(a).toBeCloseTo(s.alpha[i], 6));
    expect(u.uFloodAlphaU.value).toBe(s.alpha[4]);
    expect(u.uFloodP.value.toArray()).toEqual([s.reflectBase, s.reflect, s.reflectMax, s.glint]);
    // three's colors are linear: the same numbers as the JS twin
    hexToLinear(s.ramp[2]).forEach((c, k) => expect(u.uRamp2.value.toArray()[k]).toBeCloseTo(c, 5));
    applyWaterLook(u, { ...WATER, enabled: true, extent: { rp: 100 } });
    expect(u.uFlood.value).toBe(0);
    applyWaterLook(u, { ...WATER, enabled: true, flood: s });
    expect(u.uFlood.value).toBe(0);
  });
  it('every uniform the shaders declare is given, and the flood block reads only declared names', () => {
    const u = waterUniforms({ ...WATER }, { value: 0 }), mat = waterSurfaceMaterial(u);
    const src = `${mat.vertexShader}\n${mat.fragmentShader}`;
    const declared = [...src.matchAll(/uniform\s+\w+\s+(u[A-Z]\w*)/g)].map((m) => m[1]);
    expect(declared.length).toBeGreaterThan(20);
    for (const name of declared) expect(Object.keys(u), name).toContain(name);
    const used = new Set([...FLOOD_SURFACE_GLSL.matchAll(/\bu[A-Z]\w*/g)].map((m) => m[0]));
    for (const name of used) expect(declared, name).toContain(name);
    for (const name of ['uFlood', 'uRamp0', 'uRamp1', 'uRamp2', 'uRamp3', 'uRampU', 'uFloodAlpha', 'uFloodAlphaU', 'uFloodP']) expect(used.has(name), name).toBe(true);
    // the block sits after the mirror is read and before the basemap water's own shading
    const frag = mat.fragmentShader;
    expect(frag.indexOf('vec3 seen =')).toBeLessThan(frag.indexOf('uFlood > 0.5'));
    expect(frag.indexOf('uFlood > 0.5')).toBeLessThan(frag.indexOf('vec3 water ='));
    expect(mat.vertexShader).toMatch(/attribute float aBand;/);
    expect(mat.vertexShader).toMatch(/vBand = aBand;/);
    for (const [open, close] of [['{', '}'], ['(', ')']]) expect(frag.split(open).length, open).toBe(frag.split(close).length);
    expect(mat.transparent).toBe(true);
    expect(mat).toBeInstanceOf(THREE.ShaderMaterial);
  });
  it('the block is the arithmetic of floodPixel: steps by class, screen blend, the same constants', () => {
    const g = FLOOD_SURFACE_GLSL;
    for (const t of ['vBand < 0.5', 'vBand < 1.5', 'vBand < 2.5', 'vBand < 3.5']) expect(g.split(t).length).toBe(3); // color and opacity
    expect(g).toContain('pow(1.0 - cosT, 3.0)');
    expect(g).toContain('data + (1.0 - data) * light');
    expect(g).toContain('clamp(uFloodP.x + (uFloodP.y - uFloodP.x)');
    expect(g).toMatch(/gl_FragColor = vec4\(fcol, classAlpha\);\n\s*#include <colorspace_fragment>\n\s*return;/);
    expect(g).not.toMatch(/mix\(\s*uRamp/); // no blend between two classes
  });
});

describe('the wet bank and the flat map', () => {
  it('the bank is a soft line outside the official polygons of the shown scenario, in meters', () => {
    const l = bankLayer(100, ON, 46.77)!;
    expect(l.id).toBe(BANK_LAYER);
    expect(l).toMatchObject({ type: 'line', source: 'flood-anar', 'source-layer': 'flood-anar', filter: ['==', ['get', 'rp'], 100] });
    const width = l.paint['line-width'] as unknown[], offset = l.paint['line-offset'] as unknown[];
    expect(width.slice(0, 3)).toEqual(['interpolate', ['exponential', 2], ['zoom']]);
    expect(width[4]).toBeCloseTo(ON.bank * pxPerMeter(10, 46.77), 2);
    expect(width[6]).toBeCloseTo(ON.bank * pxPerMeter(22, 46.77), 2);
    expect(offset[6] as number).toBeLessThan(0); // an outset: the dry side of the limit
    expect(Math.abs(offset[6] as number)).toBeCloseTo((width[6] as number) / 2, 2);
    expect(l.paint['line-opacity']).toBeLessThanOrEqual(0.6);
    // 512 px tiles: at zoom 16 and Cluj's latitude a meter is about 1.2 px
    expect(pxPerMeter(16, 46.77)).toBeCloseTo(1.222, 2);
  });
  it('no bank when its width or opacity is 0', () => {
    expect(bankLayer(100, { ...ON, bank: 0 }, 46.77)).toBeNull();
    expect(bankLayer(100, { ...ON, bankOpacity: 0 }, 46.77)).toBeNull();
  });
  it('the flat map gets one fill per class in the same colors and opacities', () => {
    const layers = liteLayers(1000, ON), s = floodSurface(ON);
    expect(layers).toHaveLength(5);
    expect(layers.map((l) => l.paint['fill-color'])).toEqual(s.ramp);
    expect(layers.map((l) => l.paint['fill-opacity'])).toEqual(s.alpha);
    expect(layers[4].filter).toEqual(['all', ['==', ['get', 'rp'], 1000], ['==', ['get', 'band'], NO_DEPTH_BAND]]);
  });
});

describe('the effect sheet', () => {
  it('has every field of an FxSheet, with allowed values, and says what is estimated', () => {
    const s = FLOOD_WATER_SHEET;
    expect(Object.keys(s).sort()).toEqual(['category', 'cost', 'dataColor', 'description', 'estimated', 'hasFamily', 'key', 'lite', 'liteSuggested', 'reducedMotion'].sort());
    expect(s.key).toBe('floodWater');
    expect(['light', 'sky', 'relief', 'buildings', 'nature', 'data', 'motion', 'labels', 'frame', 'camera', 'lab']).toContain(s.category);
    expect([0, 1, 2, 3]).toContain(s.cost.value);
    expect(s.cost.basis).toBe('estimated');
    expect(s.dataColor).toMatchObject({ safe: 'yes', basis: 'code' });
    expect(['keep', 'skip', 'degrade']).toContain(s.lite.kind);
    expect(['same', 'static', 'off']).toContain(s.reducedMotion.mode);
    expect(s.estimated).toEqual(['cost', 'lite', 'reducedMotion']);
    for (const t of [s.description.en, s.description.ro, s.cost.note, s.dataColor.note, s.lite.note, s.reducedMotion.note]) { expect(t.length).toBeGreaterThan(20); expect(t).not.toMatch(/[\u2013\u2014]/); }
    expect(FX_FAMILIES.some((f) => f.id === s.key)).toBe(s.hasFamily);
  });
});
