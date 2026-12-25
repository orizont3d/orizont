// The realism themes' light (core/realism-light.ts, after slop-newyork, MIT): his presets as written,
// mixed without a step by the real Sun's elevation; and the cause of the light blue flat roofs, in numbers.
import { describe, expect, it } from 'vitest';
import { REALISM_LIGHT, TIME_PRESETS, FOG_HEIGHT_M, envShare, physicalSky, skyExposureFor, hazeAmount, hazeDirection, hemisphere, lightFactor, linearOf, presetWeights, realismLightAt, realismLightLook, skyAlong, skyClouds, sunGate, windowGlow } from './realism-light';
import { daySky } from './twilight-sky';
import { sunTint } from './facade-real';
import { groundWetness } from './realism-max';
import { sunLocal } from './ink';

describe('his four presets, as written in js/lighting.js', () => {
  it('keeps his numbers', () => {
    expect(TIME_PRESETS.golden).toMatchObject({ sunColor: '#ffca92', sunIntensity: 5.8, hemiSky: '#9abbe6', hemiGround: '#c88a62', hemiIntensity: 1.48, skyTop: '#2c568c', skyHorizon: '#ebd1b5', fogColor: '#dcc5ae', fogDensity: 0.00024, interiorGlow: 0.48, envIntensity: 0.54, canyonBounce: 0.52, turbidity: 8, rayleigh: 2.8, mieCoefficient: 0.008, mieDirectionalG: 0.88, skyExposure: 0.148, nightFactor: 0 });
    expect(TIME_PRESETS.midday).toMatchObject({ sunColor: '#fff5e8', sunIntensity: 6.6, hemiSky: '#aad2ff', hemiGround: '#b89678', hemiIntensity: 1.58, skyTop: '#225ea8', skyHorizon: '#c8dff5', fogColor: '#c6dcf2', fogDensity: 0.00018, interiorGlow: 0.24, envIntensity: 0.58, canyonBounce: 0.58, turbidity: 6.5, rayleigh: 2.4, mieCoefficient: 0.006, mieDirectionalG: 0.86, skyExposure: 0.142, nightFactor: 0 });
    expect(TIME_PRESETS.twilight).toMatchObject({ sunColor: '#ff9466', sunIntensity: 3.1, hemiSky: '#4c6ca8', hemiGround: '#6e5048', hemiIntensity: 0.85, skyTop: '#102248', skyHorizon: '#b86b6c', fogColor: '#353c58', fogDensity: 0.00032, interiorGlow: 1.25, envIntensity: 0.36, canyonBounce: 0.32, turbidity: 9.5, rayleigh: 3.4, mieCoefficient: 0.01, mieDirectionalG: 0.9, skyExposure: 0.115, nightFactor: 0.28 });
    expect(TIME_PRESETS.midnight).toMatchObject({ sunColor: '#8cb0e8', sunIntensity: 1.45, hemiSky: '#263a62', hemiGround: '#382e36', hemiIntensity: 0.72, skyTop: '#060c1a', skyHorizon: '#182640', fogColor: '#0c1424', fogDensity: 0.00036, interiorGlow: 1.55, envIntensity: 0.3, canyonBounce: 0.18, turbidity: 4, rayleigh: 1.5, mieCoefficient: 0.004, mieDirectionalG: 0.8, skyExposure: 0.022, nightFactor: 0.86 });
    expect(FOG_HEIGHT_M).toBe(900);
  });
  it('leaves out what is ours: no Sun direction, no road wetness, no cloud cover in a preset', () => {
    for (const p of Object.values(TIME_PRESETS)) for (const k of ['sunDir', 'roadWetness', 'cloudCoverage']) expect(p).not.toHaveProperty(k);
  });
});

describe('mixed by the real Sun\'s elevation, never one fixed preset', () => {
  const [night, twilight, golden, midday] = REALISM_LIGHT.anchors;
  it('is each preset whole at its anchor and beyond the ends', () => {
    expect(presetWeights(night).midnight).toBe(1); expect(presetWeights(-40).midnight).toBe(1);
    expect(presetWeights(twilight).twilight).toBeCloseTo(1, 9);
    expect(presetWeights(golden).golden).toBeCloseTo(1, 9);
    expect(presetWeights(midday).midday).toBe(1); expect(presetWeights(64).midday).toBe(1);
    expect(realismLightAt(golden).sunColor).toBe(TIME_PRESETS.golden.sunColor);
    expect(realismLightAt(70).skyTop).toBe(TIME_PRESETS.midday.skyTop);
  });
  it('adds up to 1 with at most two presets, and moves without a step', () => {
    let prev = realismLightAt(-25);
    for (let a = -25; a <= 65; a += 0.05) {
      const w = presetWeights(a), l = realismLightAt(a);
      expect(Object.values(w).reduce((s, v) => s + v, 0)).toBeCloseTo(1, 9);
      expect(Object.values(w).filter((v) => v > 0).length).toBeLessThanOrEqual(2);
      for (const k of ['sunIntensity', 'hemiIntensity', 'interiorGlow', 'envIntensity', 'canyonBounce', 'skyExposure', 'nightFactor'] as const) expect(Math.abs(l[k] - prev[k]), `${k} at ${a.toFixed(2)}`).toBeLessThan(0.05);
      // the Sun's own light comes up over two and a half degrees round the horizon (under 4 % of its full strength per step)
      expect(Math.abs(l.sunDirect - prev.sunDirect), `sunDirect at ${a.toFixed(2)}`).toBeLessThan(0.25);
      const c0 = linearOf(prev.skyHorizon), c1 = linearOf(l.skyHorizon);
      for (let k = 0; k < 3; k++) expect(Math.abs(c1[k] - c0[k]), `horizon at ${a.toFixed(2)}`).toBeLessThan(0.02);
      prev = l;
    }
  });
  it('gives no direct sunlight once the real Sun is under the horizon (no invented moon), all of it by day', () => {
    expect(sunGate(-1)).toBe(0); expect(realismLightAt(-6).sunDirect).toBe(0); expect(realismLightAt(-30).sunDirect).toBe(0);
    expect(sunGate(1.5)).toBe(1); expect(realismLightAt(24).sunDirect).toBe(TIME_PRESETS.midday.sunIntensity);
  });
  it('reads the look from the theme, off unless the theme turns it on', () => {
    expect(realismLightLook(undefined).enabled).toBe(false);
    expect(realismLightLook({ fx: {} }).enabled).toBe(false);
    const l = realismLightLook({ fx: { realismLight: { enabled: true, shadows: 'csm' } } });
    expect(l).toMatchObject({ enabled: true, shadows: 'csm', env: false, haze: true, exposure: 0.44, anchors: [-12, -2, 6, 20] });
  });
});

describe('the hemisphere: a sky tint over a warm ground bounce', () => {
  it('has a warm ground by day (terracotta / limestone: red over blue) under a cool sky', () => {
    for (const a of [3, 10, 25, 50]) {
      const l = realismLightAt(a), g = linearOf(l.hemiGround), s = linearOf(l.hemiSky);
      expect(g[0]).toBeGreaterThan(g[2] * 1.8); expect(s[2]).toBeGreaterThan(s[0]);
    }
  });
  it('lights a roof by the sky, a soffit by the ground, a wall by both', () => {
    const sky: [number, number, number] = [0.4, 0.6, 1], ground: [number, number, number] = [0.5, 0.3, 0.2];
    expect(hemisphere(1, sky, ground)).toEqual(sky); expect(hemisphere(-1, sky, ground)).toEqual(ground);
    expect(hemisphere(0, sky, ground)[0]).toBeCloseTo(0.45, 9);
  });
});

describe('the light blue flat roofs of realism-max-cluj (the diagnosis, in numbers)', () => {
  // Cluj, mid November, early afternoon: the Sun about 22 degrees up, a flat roof (normal straight up), in the Sun.
  const alt = 22, ndl = Math.sin((alt * Math.PI) / 180);
  it('was the sky term on horizontal faces: the facade shader lit a roof by the zenith colour alone, stronger than the low Sun', () => {
    // three/volumes-layer.ts: direct = sunColor x ndl x 0.65; the ambient of a face with n.z = 1 was
    // mix(ground, skyAmb, 0.65 + 0.35 n.z) = skyAmb = mix(horizon, zenith, 0.3 + 0.7 n.z) = the zenith, whole, with
    // no ground share; the zenith came from daySky(altitude) through THREE.Color.set (linear light, a deeper blue).
    const t = sunTint(alt), zenith = linearOf(daySky(alt).zenith);
    const old = [0, 1, 2].map((k) => t.color[k] * t.strength * ndl * 0.65 + zenith[k]);
    expect(zenith[2] / zenith[0]).toBeGreaterThan(5);       // the ambient: blue over five times its red
    expect(zenith[2]).toBeGreaterThan(t.strength * ndl * 0.65); // and stronger than the Sun's own light on the roof
    expect(old[0] / old[2]).toBeLessThan(0.5);              // so a grey roof came out with half as much red as blue
  });
  it('is now the hemisphere and the Sun in his proportions: a sunlit roof within a fifth of neutral', () => {
    const l = realismLightAt(alt), f = lightFactor(l, REALISM_LIGHT, { ndl, nz: 1, lit: 1, env: skyAlong(1, l) });
    expect(f[0] / f[2]).toBeGreaterThan(0.8);
    expect(Math.max(...f)).toBeLessThan(1.05); expect(Math.min(...f)).toBeGreaterThan(0.55);
  });
  it('keeps a wall that faces the Sun near 1 and a wall in shadow readable, as before', () => {
    const l = realismLightAt(alt);
    const sunny = lightFactor(l, REALISM_LIGHT, { ndl: Math.cos((alt * Math.PI) / 180), nz: 0, lit: 1, env: skyAlong(0, l) });
    const shaded = lightFactor(l, REALISM_LIGHT, { ndl: 0, nz: 0, lit: 0, env: skyAlong(0, l) });
    for (const v of sunny) { expect(v).toBeGreaterThan(0.9); expect(v).toBeLessThan(1.15); }
    for (const v of shaded) { expect(v).toBeGreaterThan(0.35); expect(v).toBeLessThan(0.75); }
  });
});

describe('the haze, the clouds, the windows and the wet ground', () => {
  it('takes the haze\'s colour from just above the horizon in the view\'s direction', () => {
    const d = hazeDirection([0.6, 0, -0.8]);
    expect(d[2]).toBeGreaterThan(0); expect(d[2]).toBeLessThan(0.03); expect(Math.hypot(...d)).toBeCloseTo(1, 9);
    expect(hazeDirection([0, 1, 0.5])[2]).toBeGreaterThan(0.4); // a view above the horizon keeps its own height
  });
  it('thickens the haze with distance and thins it with height (his formula)', () => {
    const dn = realismLightAt(30).fogDensity;
    expect(hazeAmount(0, 2, 0, dn)).toBe(0);
    expect(hazeAmount(2000, 2, 0, dn)).toBeGreaterThan(0.1); expect(hazeAmount(2000, 2, 0, dn)).toBeLessThan(0.15);
    expect(hazeAmount(10000, 2, 0, dn)).toBeGreaterThan(0.9);
    expect(hazeAmount(5000, 2000, 2000, dn)).toBeLessThan(hazeAmount(5000, 2, 0, dn));
  });
  it('draws the sky\'s clouds on the weather\'s cover, the look\'s neutral cover without weather', () => {
    const l = realismLightAt(20);
    expect(skyClouds(0.85, l).coverage).toBe(0.85); expect(skyClouds(0, l).coverage).toBe(0);
    expect(skyClouds(null, l).coverage).toBe(0.4); expect(skyClouds(undefined, l, 0.25).coverage).toBe(0.25);
    expect(skyClouds(0.5, l).density).toBe(TIME_PRESETS.midday.cloudDensity);
  });
  it('makes the windows glow by his interiorGlow at night, and leaves the other themes alone', () => {
    expect(windowGlow(null)).toBe(1);
    expect(windowGlow(realismLightAt(-2))).toBeCloseTo(1, 9);
    expect(windowGlow(realismLightAt(-20))).toBeCloseTo(1.55 / 1.25, 9);
    expect(windowGlow(realismLightAt(30))).toBeLessThan(0.4);
  });
  it('wets the ground from the real weather only: dry without rain, dry without weather', () => {
    const look = { enabled: true, wetness: 0.75, wetSource: 'real' as const };
    expect(groundWetness(look, null)).toBe(0);
    expect(groundWetness(look, { wet: false, rainMm: 0 })).toBe(0);
    expect(groundWetness(look, { wet: true, rainMm: 2 })).toBe(0.75);
  });
});

describe('the baked sky under the real Sun (three.js Sky on the CPU)', () => {
  const unit = (v: number[]) => { const m = Math.hypot(...v); return v.map((x) => x / m) as [number, number, number]; };
  it('is the shader\'s own sky: the values a CPU render of it gave, exposed as his preset', () => {
    // the Sun 22 degrees up at azimuth 200: straight up 0.020 0.067 0.182, the horizon away from the Sun 0.154 0.208 0.228
    const l = realismLightAt(22), s = sunLocal(200, 22), k = Math.hypot(s[0], s[1]);
    const top = physicalSky(unit([0.02, -0.02, 0.9]), s, l).map((v) => v * l.skyExposure);
    const away = physicalSky(unit([(-s[0] / k) * 0.9, (-s[1] / k) * 0.9, 0.04]), s, l).map((v) => v * l.skyExposure);
    [0.020, 0.067, 0.182].forEach((v, i) => expect(top[i]).toBeCloseTo(v, 2));
    [0.154, 0.208, 0.228].forEach((v, i) => expect(Math.abs(away[i] - v)).toBeLessThan(0.012));
  });
  it('keeps his exposure at his Sun heights and raises it for a lower Sun, so the horizon stays the moment\'s', () => {
    expect(skyExposureFor(realismLightAt(50), sunLocal(180, 50))).toBeCloseTo(TIME_PRESETS.midday.skyExposure, 3);
    const l = realismLightAt(22), k = skyExposureFor(l, sunLocal(200, 22)) / l.skyExposure;
    expect(k).toBeGreaterThan(2); expect(k).toBeLessThan(3);
    expect(skyExposureFor(realismLightAt(-10), sunLocal(260, -10)) / realismLightAt(-10).skyExposure).toBeLessThanOrEqual(30);
  });
  it('hands over to the two-colour sky under a low Sun and at night', () => {
    expect(envShare(-5)).toBe(0); expect(envShare(6)).toBe(0); expect(envShare(16)).toBe(1); expect(envShare(24)).toBe(1);
    expect(envShare(11)).toBeCloseTo(0.5, 9);
  });
});
