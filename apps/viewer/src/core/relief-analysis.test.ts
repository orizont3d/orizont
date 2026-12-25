import { describe, expect, it } from 'vitest';
import { colourise, contourInterval, renderRelief, slopeAspect, terrariumHeight, tileMetresPerPixel } from './relief-analysis';
import { RELIEF } from './relief-classes';

// A 5x5 plane rising `rise` metres per cell towards `towards` ('east' | 'north'), 10 m cells.
const plane = (towards: 'east' | 'north', rise: number) => Float32Array.from({ length: 25 }, (_, k) => (towards === 'east' ? (k % 5) : -Math.floor(k / 5)) * rise);

describe('relief as in QGIS', () => {
  it('terrarium decoding and the tile pixel size', () => {
    expect(terrariumHeight(128, 0, 0)).toBe(0);
    expect(terrariumHeight(129, 88, 128)).toBeCloseTo(344.5, 6);
    expect(tileMetresPerPixel(0, 0, 256)).toBeCloseTo(40075016.686 / 256, 0);
  });
  it('a plane rising 10 m per 10 m cell is 45 degrees; flat is 0 and has no aspect', () => {
    const { slope } = slopeAspect(plane('east', 10), 5, 5, 10);
    expect(slope[12]).toBeCloseTo(45, 6);
    const flat = slopeAspect(new Float32Array(25), 5, 5, 10);
    expect(flat.slope[12]).toBe(0);
    expect(flat.aspect[12]).toBe(-1);
  });
  it('aspect is the way the slope faces: rising east faces west (270), rising north faces south (180)', () => {
    expect(slopeAspect(plane('east', 1), 5, 5, 10).aspect[12]).toBeCloseTo(270, 6);
    expect(slopeAspect(plane('north', 1), 5, 5, 10).aspect[12]).toBeCloseTo(180, 6);
  });
  it('colours: gentle green, steep red, flat grey; every pixel opaque', () => {
    const c = colourise(Float32Array.of(1, 40), 'slope');
    expect([...c.slice(0, 4)]).toEqual([0x1a, 0x98, 0x50, 255]);
    expect([...c.slice(4, 8)]).toEqual([0x7f, 0, 0, 255]);
    expect([...colourise(Float32Array.of(-1), 'aspect').slice(0, 3)]).toEqual([0xbd, 0xbd, 0xbd]);
  });
  it('off by default', () => expect(RELIEF.mode).toBe('off'));
});

describe('more relief techniques', () => {
  const ramp = Float32Array.from({ length: 100 }, (_, k) => (k % 10) * 7); // 10 x 10, rising east 7 m per 10 m cell
  const alpha = (px: Uint8ClampedArray, k: number) => px[k * 4 + 3];
  it('contours: drawn where a band changes, nothing on flat ground; every fifth darker', () => {
    expect(contourInterval(15)).toBe(10);
    const c = renderRelief('contours', ramp, 10, 10, 10, 15);
    const drawn = Array.from({ length: 100 }, (_, k) => alpha(c, k)).filter((a) => a > 0).length;
    expect(drawn).toBeGreaterThan(0);
    expect(drawn).toBeLessThan(100);
    expect(renderRelief('contours', new Float32Array(100), 10, 10, 10, 15).some((v) => v !== 0)).toBe(false);
  });
  it('TRI: flat ground is smooth (faint), a cliff rugged (opaque)', () => {
    const cliff = Float32Array.from({ length: 100 }, (_, k) => ((k % 10) < 5 ? 0 : 60));
    expect(alpha(renderRelief('tri', new Float32Array(100), 10, 10, 10, 15), 55)).toBe(60);
    // At the cliff's edge three of the eight neighbours are 60 m higher: 22.5 m, nearly opaque.
    expect(alpha(renderRelief('tri', cliff, 10, 10, 10, 15), 54)).toBeGreaterThan(220);
  });
  it('TPI and curvature: a peak above its ring is warm and convex (light), a pit cool and concave (dark)', () => {
    const peak = Float32Array.from({ length: 100 }, (_, k) => (k === 55 ? 50 : 0)), pit = peak.map((v) => -v);
    const warm = renderRelief('tpi', peak, 10, 10, 10, 15).slice(55 * 4, 55 * 4 + 3), cool = renderRelief('tpi', pit, 10, 10, 10, 15).slice(55 * 4, 55 * 4 + 3);
    expect(warm[0]).toBeGreaterThan(warm[2]);
    expect(cool[2]).toBeGreaterThan(cool[0]);
    expect(renderRelief('curvature', peak, 10, 10, 10, 15)[55 * 4]).toBeGreaterThan(200);
    expect(renderRelief('curvature', pit, 10, 10, 10, 15)[55 * 4]).toBeLessThan(60);
  });
  it('aspect-slope: flat grey, a steep west-facing slope in the west colour', () => {
    expect([...renderRelief('aspect-slope', new Float32Array(100), 10, 10, 10, 15).slice(0, 3)]).toEqual([0xbd, 0xbd, 0xbd]);
    const steep = Float32Array.from({ length: 100 }, (_, k) => (k % 10) * 20);
    expect([...renderRelief('aspect-slope', steep, 10, 10, 10, 15).slice(55 * 4, 55 * 4 + 3)]).toEqual([0x6a, 0x3d, 0x9a]);
  });
});

describe('the large relief techniques', () => {
  const N = 21, mid = 10 * N + 10;
  const grid = (f: (x: number, y: number) => number) => Float32Array.from({ length: N * N }, (_, k) => f(k % N, Math.floor(k / N)));
  const cone = grid((x, y) => 100 - 8 * Math.hypot(x - 10, y - 10)), bowl = grid((x, y) => 8 * Math.hypot(x - 10, y - 10));
  const px = (a: Uint8ClampedArray, k: number) => [...a.slice(k * 4, k * 4 + 4)];

  it('geomorphons: a cone\'s top is a peak, a bowl\'s bottom a pit, level ground flat', () => {
    expect(px(renderRelief('geomorphons', cone, N, N, 10, 15), mid).slice(0, 3)).toEqual([0x38, 0, 0]);
    // Rock by slope: clear on gentle ground, pale stone on a cliff.
    expect(renderRelief('rock', plane('east', 2), 5, 5, 10, 15)[12 * 4 + 3]).toBe(0);
    expect(Array.from(renderRelief('rock', plane('east', 20), 5, 5, 10, 15).slice(12 * 4, 12 * 4 + 4))).toEqual([224, 214, 184, 235]);
    expect(px(renderRelief('geomorphons', bowl, N, N, 10, 15), mid).slice(0, 3)).toEqual([0, 0, 0x38]);
    expect(px(renderRelief('geomorphons', new Float32Array(N * N), N, N, 10, 15), mid).slice(0, 3)).toEqual([0xdc, 0xdc, 0xdc]);
  });
  it('sky view: level ground sees all the sky (white), a bowl\'s bottom much less', () => {
    expect(px(renderRelief('svf', new Float32Array(N * N), N, N, 10, 15), mid)[0]).toBe(255);
    expect(px(renderRelief('svf', bowl, N, N, 10, 15), mid)[0]).toBeLessThan(150);
  });
  it('hachures: none on level ground, strokes on a slope', () => {
    expect(renderRelief('hachures', new Float32Array(N * N), N, N, 10, 15).some((v) => v !== 0)).toBe(false);
    expect(renderRelief('hachures', grid((x) => x * 4), N, N, 10, 15).some((v) => v !== 0)).toBe(true);
  });
  it('Swiss shading and Tanaka: the side facing the north-west light is brighter than the side turned away', () => {
    const facesWest = grid((x) => x * 4), facesEast = grid((x) => -x * 4 + 200);
    expect(px(renderRelief('swiss', facesWest, N, N, 10, 15), mid)[0]).toBeGreaterThan(px(renderRelief('swiss', facesEast, N, N, 10, 15), mid)[0]);
    const lit = renderRelief('tanaka', facesWest, N, N, 10, 15), dark = renderRelief('tanaka', facesEast, N, N, 10, 15);
    const brightest = (a: Uint8ClampedArray) => Math.max(...Array.from({ length: N * N }, (_, k) => a[k * 4]));
    const darkest = (a: Uint8ClampedArray) => Math.min(...Array.from({ length: N * N }, (_, k) => a[k * 4]));
    expect(brightest(lit)).toBeGreaterThan(200);
    expect(darkest(dark)).toBeLessThan(80);
  });
});
