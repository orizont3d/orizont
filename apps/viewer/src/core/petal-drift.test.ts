import { describe, expect, it } from 'vitest';
import { petals as petalDefaults } from './fx/defaults/petals';
import { PETAL_COLOURS } from './leaves';
import { PETAL_DRIFT, contrast, driftWind, petalAt, petalEdge, petalNote, petalSide } from './petal-drift';
import { metersPerPixel } from './wind-flow';

const PAPER = '#F6F1E7', INK = '#161616', PINK = '#CC79A7';
const look = { ...PETAL_DRIFT, after: 1 };
const SE: [number, number] = [2.6, -2.6];   // a wind from the north-west, m/s toward east and north

describe('petals that read on a light map', () => {
  it('why the first petals did not show: a fifth of a pixel, in a pink the paper swallows', () => {
    const mpp = metersPerPixel(46.7703, 15.4);
    const d = petalDefaults();
    expect(mpp).toBeCloseTo(1.24, 2);
    expect((0.34 * d.size) / mpp).toBeLessThan(0.25);      // the sprite's width in pixels at the flowers step's zoom
    expect((0.46 * d.size) / mpp).toBeLessThan(0.3);
    expect((0.46 * d.size) / metersPerPixel(46.7703, 17)).toBeLessThan(1);   // still under a pixel at zoom 17
    expect(contrast(PETAL_COLOURS.Prunus, PAPER)).toBeLessThan(1.2);
    expect(contrast(PETAL_COLOURS.Robinia, PAPER)).toBeLessThan(1.05);
    expect(d.mode).toBe('fall');   // the default is unchanged: the new petals are asked for by a step
    expect(d.enabled).toBe(false);
  });

  it('has a floor in pixels at every zoom', () => {
    for (const z of [14, 15.4, 16.5, 17]) {
      const mpp = metersPerPixel(46.76, z);
      expect(petalSide(0.32, 5, mpp) / mpp).toBeGreaterThanOrEqual(5 - 1e-9);
    }
    expect(petalSide(0.32, 0, 1.24)).toBe(0.32);
    expect(petalSide(0.32, 5, 0.01)).toBe(0.32);   // close enough, a petal is true to size
  });

  it('takes an ink edge when the fill is faint on the backdrop, and none when it stands by itself', () => {
    expect(contrast(PINK, PAPER)).toBeLessThan(3);
    expect(petalEdge(PINK, PAPER, INK)).toBe(INK);
    expect(contrast(INK, PAPER)).toBeGreaterThan(4.5);
    expect(petalEdge(PINK, '#10141c', INK)).toBe('');
    expect(petalEdge(PINK, '#10141c', INK, '#A84A7F')).toBe('#A84A7F');
  });

  it('is the same petal at the same time (two renders of a clip agree)', () => {
    for (const t of [0.3, 1.7, 4.2, 9.9]) for (const i of [0, 3, 11]) expect(petalAt(i, 4242, t, SE, look)).toEqual(petalAt(i, 4242, t, SE, look));
    expect(petalAt(1, 4242, 5, SE, look)).not.toEqual(petalAt(1, 4243, 5, SE, look));
  });

  it('starts only after the camera has landed: nothing in the air before `after`, nothing born before it', () => {
    for (let i = 0; i < 40; i++) expect(petalAt(i, 77, 0.99, SE, look)).toBeNull();
    const shown = Array.from({ length: 40 }, (_, i) => petalAt(i, 77, 1.3, SE, look)).filter(Boolean);
    // 0.3 s after the start a petal has fallen at most 0.3 s: it is still near the top of its fall
    for (const p of shown) expect(p!.z).toBeGreaterThan(look.height * (1 - 0.3 / look.life) - 1e-6);
    const later = Array.from({ length: 40 }, (_, i) => petalAt(i, 77, 1 + look.life + look.rest, SE, look)).filter(Boolean);
    expect(later.length).toBe(40);
  });

  it('falls from the crown to the ground and travels down the wind, not up it', () => {
    const calm = { ...look, sway: 0, spread: 0, after: 0 };
    let seen = 0;
    for (let i = 0; i < 30; i++) {
      const period = calm.life + calm.rest;
      let prevZ = Infinity, prevAlong = -Infinity;
      for (let t = period; t < period * 2; t += 0.05) {
        const p = petalAt(i, 9, t, SE, calm)!;
        const along = (p.x * SE[0] + p.y * SE[1]) / Math.hypot(...SE);
        if (p.z > prevZ + 1e-9) { prevZ = Infinity; prevAlong = -Infinity; }   // a new cycle began
        expect(along).toBeGreaterThanOrEqual(prevAlong - 1e-6);
        expect(along).toBeGreaterThanOrEqual(-1e-6);
        expect(p.z).toBeGreaterThanOrEqual(0.05 - 1e-9);
        expect(p.z).toBeLessThanOrEqual(calm.height + 1e-9);
        prevZ = p.z; prevAlong = along; seen++;
      }
    }
    expect(seen).toBeGreaterThan(1000);
    // on the ground it has gone drift x life x wind, give or take its own share (0.6 to 1.4)
    const landed = petalAt(0, 9, 0, SE, calm, true)!;
    const far = Math.hypot(landed.x, landed.y), speed = Math.hypot(...SE);
    expect(far).toBeGreaterThanOrEqual(calm.drift * calm.life * speed * 0.6 - 1e-6);
    expect(far).toBeLessThanOrEqual(calm.drift * calm.life * speed * 1.4 + 1e-6);
    expect(landed.onGround).toBe(true);
  });

  it('stays around its source point: born inside the crown, never farther than the wind can take it', () => {
    const reach = look.spread + look.sway * 1.5 + look.drift * look.life * Math.hypot(...SE) * 1.4;
    for (let i = 0; i < 20; i++) for (let t = 1; t < 30; t += 0.37) {
      const p = petalAt(i, 31, t, SE, look);
      if (!p) continue;
      expect(Math.hypot(p.x, p.y)).toBeLessThanOrEqual(reach + 1e-6);
      expect(p.scale).toBeGreaterThanOrEqual(0); expect(p.scale).toBeLessThanOrEqual(1);
    }
    // with no wind a petal lands within the crown's radius and its sway
    for (let i = 0; i < 20; i++) { const p = petalAt(i, 31, 0, [0, 0], look, true)!; expect(Math.hypot(p.x, p.y)).toBeLessThanOrEqual(look.spread + look.sway * 1.5); }
  });

  it('under reduced motion every petal lies where it would land, whatever the time', () => {
    for (let i = 0; i < 10; i++) {
      const a = petalAt(i, 5, 0, SE, look, true)!, b = petalAt(i, 5, 123.4, SE, look, true)!;
      expect(a).toEqual(b);
      expect(a.onGround).toBe(true); expect(a.scale).toBe(1); expect(a.z).toBeCloseTo(0.05, 6);
    }
  });

  it('takes the hour\'s wind when the place has it, else the season\'s dominant sector, else none', () => {
    const season = { fromDeg: 315, meanKmh: 13.3 };
    const s = driftWind(null, season);
    expect(s.basis).toBe('season');
    expect(s.wind[0]).toBeCloseTo((13.3 / 3.6) * Math.SQRT1_2, 6);    // from the north-west: toward the east ...
    expect(s.wind[1]).toBeCloseTo((-13.3 / 3.6) * Math.SQRT1_2, 6);   // ... and the south
    const h = driftWind({ from: 270, kmh: 7.2 }, season);
    expect(h.basis).toBe('hour');
    expect(h.wind[0]).toBeCloseTo(2, 6); expect(h.wind[1]).toBeCloseTo(0, 6);
    expect(driftWind(null, null)).toEqual({ wind: [0, 0], basis: 'none', fromDeg: null, kmh: null });
    expect(petalNote('en', s)).toMatch(/drawn/);
    expect(petalNote('en', s)).toMatch(/dominant direction of the season's measured wind/);
    expect(petalNote('ro', s)).toMatch(/desenate/);
    expect(petalNote('en', driftWind(null, null))).toMatch(/fall straight/);
  });
});
