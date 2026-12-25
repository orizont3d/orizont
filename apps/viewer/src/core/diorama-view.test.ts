// The diorama of a view: the square, its buildings, the label.
import { describe, expect, it } from 'vitest';
import { footprintsIn, labelLines, sideKm, viewSquare } from './diorama-view';

describe('diorama of a view', () => {
  it('cuts a square of the asked side around the centre, at most maxKm', () => {
    const b = viewSquare(23.59, 46.77, 1.5, 2.5);
    expect(sideKm(b)).toBeCloseTo(1.5, 2);
    expect((b[3] - b[1]) * 110.574).toBeCloseTo(1.5, 2);
    expect(sideKm(viewSquare(23.59, 46.77, 9, 2.5))).toBeCloseTo(2.5, 2);
  });
  it('keeps the footprints inside, once each, nearest first', () => {
    const b = viewSquare(23.59, 46.77, 1, 2.5);
    const near = { id: 'a', h: 12, ring: [[23.59, 46.77], [23.5901, 46.77], [23.5901, 46.7701], [23.59, 46.77]] as [number, number][] };
    const far = { id: 'b', h: null, ring: [[23.594, 46.773], [23.5941, 46.773], [23.5941, 46.7731], [23.594, 46.773]] as [number, number][] };
    const out = { id: 'c', h: 5, ring: [[23.7, 46.8], [23.71, 46.8], [23.71, 46.81], [23.7, 46.8]] as [number, number][] };
    expect(footprintsIn(b, [far, near, near, out]).map((f) => f.id)).toEqual(['a', 'b']);
    expect(footprintsIn(b, [far, near], 1).map((f) => f.id)).toEqual(['a']);
  });
  it('writes the cartouche: title, coordinates, side and scale, moment, sources', () => {
    const l = labelLines({ title: 'Cluj-Napoca', box: viewSquare(23.5899, 46.7697, 1.2, 2.5), when: '19 Oct 2026, 17:30', sources: ['OSM (ODbL)', 'Mapterhorn'], lang: 'en', modelM: 0.6 });
    expect(l[0]).toBe('Cluj-Napoca');
    expect(l[1]).toBe('46.7697° N, 23.5899° E');
    expect(l[2]).toBe('1.2 km · at 1 : 2,000');
    expect(l[3]).toBe('19 Oct 2026, 17:30');
    expect(l[4]).toBe('OSM (ODbL) · Mapterhorn');
    expect(labelLines({ title: 'x', box: viewSquare(0, 0, 0.5, 2.5), when: '-', sources: [], lang: 'ro' })).toHaveLength(4);
  });
});

describe('the vitrine shot', () => {
  it('turns once in the seconds asked (OrbitControls: 2 = one turn in 30 s), and not at all for 0', async () => {
    const { orbitSpeed } = await import('./diorama-view');
    expect(orbitSpeed(30)).toBe(2);
    expect(orbitSpeed(20)).toBe(3);
    expect(orbitSpeed(0)).toBe(0);
  });
});

describe('clear water in the model', () => {
  it('clips a river much larger than the model to its square, and drops one outside it', async () => {
    const { clipToSquare } = await import('./diorama-view');
    const big = clipToSquare([[-500, -20], [500, -20], [500, 20], [-500, 20]], 100, 100);
    expect(Math.min(...big.map((p) => p[0]))).toBe(-100);
    expect(Math.max(...big.map((p) => p[0]))).toBe(100);
    expect(big.every((p) => Math.abs(p[1]) <= 20)).toBe(true);
    expect(clipToSquare([[300, 300], [400, 300], [400, 400]], 100, 100)).toEqual([]);
  });
});

describe('the ground without a blue sheen at a grazing angle', () => {
  it('is off by default, with the reflectances of the reference (F0 0.025, F90 0.3)', async () => {
    const { DIORAMA } = await import('./diorama-view');
    expect(DIORAMA.groundSpecular).toBe(false);
    expect(DIORAMA.groundF0).toBe(0.025);
    expect(DIORAMA.groundF90).toBe(0.3);
  });
  it('gives the physical material the index and the intensity that reach F0 and F90', async () => {
    const { groundSpecular } = await import('./diorama-view');
    const d = groundSpecular(0.04, 1); // the default dielectric
    expect(d.ior).toBeCloseTo(1.5, 6);
    expect(d.specularIntensity).toBe(1);
    const g = groundSpecular(0.025, 0.3);
    expect(g.specularIntensity).toBe(0.3);
    expect(g.ior).toBeCloseTo(1.8117, 3);
    expect(g.f0).toBeCloseTo(0.025, 6);
    // three's own formula back: F0 = ((ior - 1) / (ior + 1))^2 * specularIntensity
    expect(((g.ior - 1) / (g.ior + 1)) ** 2 * g.specularIntensity).toBeCloseTo(0.025, 6);
  });
  it('stays inside what the material accepts and says the F0 it really reaches', async () => {
    const { groundSpecular } = await import('./diorama-view');
    const hi = groundSpecular(0.2, 0.3); // more than the index can give
    expect(hi.ior).toBe(2.333);
    expect(hi.f0).toBeLessThan(0.2);
    expect(groundSpecular(0.5, 0)).toEqual({ specularIntensity: 0, ior: 1, f0: 0 });
    expect(groundSpecular(Number.NaN, Number.NaN).ior).toBeCloseTo(1.5, 6);
    expect(groundSpecular(0.025, 4).specularIntensity).toBe(1);
  });
  it('reflects at the horizon less than a third of what the default did, and never more at any angle', async () => {
    const { groundSpecular, schlick } = await import('./diorama-view');
    const g = groundSpecular(0.025, 0.3);
    expect(schlick(g.f0, g.specularIntensity, 0) / schlick(0.04, 1, 0)).toBeCloseTo(0.3, 6);
    for (let c = 0; c <= 1; c += 0.05) expect(schlick(g.f0, g.specularIntensity, c)).toBeLessThanOrEqual(schlick(0.04, 1, c));
  });
});
