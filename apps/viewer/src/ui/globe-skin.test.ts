import { describe, expect, it } from 'vitest';
import { GLOBE_LOOK, crescentSun, dayGrade, hexRgb, lightsOnly, skinColour, type RGB } from './globe-skin';
import { toUnitSphere } from '../three/globe-math';

const warm = hexRgb('#ff952f'), rim = hexRgb('#8fb8e0');
const sahara: RGB = [37 / 255, 34 / 255, 63 / 255]; // Black Marble 2016's moonlit land
const city: RGB = [1, 250 / 255, 238 / 255];
const sea: RGB = [0.1, 0.25, 0.5];

describe('globe skin', () => {
  it('keeps the lights and drops the moonlit land', () => {
    expect(Math.max(...lightsOnly(sahara))).toBeLessThan(0.02);
    expect(lightsOnly(city)[0]).toBeCloseTo(1, 5);
  });

  it('desaturates and dims the day side', () => {
    const g = dayGrade(sea);
    const spread = (c: RGB) => Math.max(...c) - Math.min(...c);
    expect(spread(g)).toBeLessThan(spread(sea));
    expect(Math.max(...g)).toBeLessThan(Math.max(...sea));
  });

  it('shows the night texture at night and the day texture by day, as they are', () => {
    const night = skinColour(sea, city, 0, -0.6, 1, warm, rim);
    const day = skinColour(sea, city, 0, 0.8, 1, warm, rim);
    night.forEach((v, i) => expect(v).toBeCloseTo(city[i], 9)); // the lit city, at night, as the texture has it
    day.forEach((v, i) => expect(v).toBeCloseTo(sea[i], 9)); // the blue sea, by day, no city lights over it
    const dusk = skinColour(sea, city, 0, 0, 1, warm, rim);
    expect(dusk[0]).toBeGreaterThan(sea[0]); expect(dusk[0]).toBeLessThan(city[0]); // half way across the terminator
  });

  it('puts the night face to the camera with a crescent on the east limb', () => {
    const [lng, lat] = [23.6, 46.77];
    const s = crescentSun(lng, lat), sun = toUnitSphere(s.lng, s.lat);
    const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    expect(dot(toUnitSphere(lng, lat), sun)).toBeLessThan(-0.5);
    expect(dot(toUnitSphere(lng + 89, 0), sun)).toBeGreaterThan(0.2);
    expect(s.lng).toBeGreaterThanOrEqual(-180);
    expect(s.lng).toBeLessThan(180);
  });

  it('C-18: the sea reads as sea on the dark face, the land and the day side stay as they were', () => {
    const warm = hexRgb(GLOBE_LOOK.warm), rim = hexRgb(GLOBE_LOOK.rim);
    const day: RGB = [30 / 255, 59 / 255, 115 / 255], night: RGB = [4 / 255, 6 / 255, 21 / 255];   // the textures' own sea
    const dark = skinColour(day, night, 0, -0.9, 1, warm, rim, GLOBE_LOOK.lightsGlow, 1);
    expect(dark[2]).toBeGreaterThan(night[2] + 0.08);          // visibly blue now (it was ~black)
    expect(dark[2]).toBeGreaterThan(dark[0] * 3);              // and blue, not grey
    expect(dark[2]).toBeLessThan(day[2]);                      // dimmer than the day sea: a night sea
    expect(skinColour(day, night, 0, -0.9, 1, warm, rim, GLOBE_LOOK.lightsGlow, 0)).toEqual(night);   // land: no mask, no change
    expect(skinColour(day, night, 0, -0.9, 1, warm, rim)).toEqual(night);                               // no mask given: as before
    const lit = skinColour(day, night, 0, 0.8, 1, warm, rim, GLOBE_LOOK.lightsGlow, 1);
    lit.forEach((v, i) => expect(v).toBeCloseTo(day[i], 9)); // the day side is untouched
    // The mid-terminator never overshoots the day sea.
    const mid = skinColour(day, night, 0, 0, 1, warm, rim, GLOBE_LOOK.lightsGlow, 1);
    expect(mid[2]).toBeLessThanOrEqual(day[2] + 1e-9);
    // City lights over the sea stay: the sea only adds under them.
    const lights: RGB = [1, 0.7, 0.3];
    expect(skinColour(day, lights, 0, -0.9, 1, warm, rim, GLOBE_LOOK.lightsGlow, 1)[0]).toBeGreaterThan(0.99);
  });
});
