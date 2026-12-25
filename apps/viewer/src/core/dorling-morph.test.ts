// The Dorling transition, pure: outlines first, the circles grow from their units to their place,
// then still with labels >= 3 s; reduced motion = a crossfade only.
import { describe, expect, it } from 'vitest';
import { circleRing, circlesAt, dorlingPhase, LABEL_IN, morphCircle, stillFrom, type DorlingProps } from './dorling-morph';
import { florestiAt, type DorlingLook } from './floresti-look';

// The step as proposed for the story (14 s): outlines 0-0.9, fading 0.9-2.1, the morph 1.0-3.6, still from 3.6.
const FX: DorlingLook = { enabled: true, outline: [0.9, 2.1], morph: [1.0, 3.6] };
const STEP = 14;
const story = { steps: [{ duration: 5, cam: [0, 0, 1, 0, 0] }, { duration: STEP, cam: [0, 0, 1, 0, 0], fx: { dorling: FX } }] } as never;
const at = (u: number, reduced = false) => florestiAt(story, 5 + u, 'ro', reduced)!.dorling!;

const ring = (c: [number, number], r: number) => circleRing(c, r, 46.77614);
const feat = (siruta: string, centre: [number, number], r_m: number, from?: [number, number], from_r_m?: number) => ({
  type: 'Feature' as const, properties: { siruta, name: siruta, pop: 1, r_m, centre, ...(from ? { from, from_r_m } : {}) } as DorlingProps,
  geometry: { type: 'Polygon' as const, coordinates: [ring(centre, r_m)] },
});
const FEATS = [feat('54975', [23.625803, 46.784069], 13228, [23.60114, 46.77614], 7460), feat('57706', [23.401315, 46.711454], 5674, [23.46375, 46.73176], 4401)];

describe('dorling morph: the phases on the step clock', () => {
  it('the outlines first, alone: no circle, no label before the morph', () => {
    const p = at(0.6);
    expect(p.outline).toBe(1);
    expect(p.circles).toBe(0);
    expect(p.label).toBe(0);
    expect(p.k).toBe(0);
  });
  it('the outlines fade out while the circles grow and move', () => {
    const p = at(1.8);
    expect(p.outline).toBeGreaterThan(0); expect(p.outline).toBeLessThan(1);
    expect(p.k).toBeGreaterThan(0); expect(p.k).toBeLessThan(1);
    expect(p.circles).toBe(1);
    expect(at(2.2).outline).toBe(0);
  });
  it('positions at t: from the unit (centroid, real-area radius) to the cartogram place', () => {
    const c0 = morphCircle([0, 0], 10, [4, 2], 20, 0), c1 = morphCircle([0, 0], 10, [4, 2], 20, 1), ch = morphCircle([0, 0], 10, [4, 2], 20, 0.5);
    expect(c0).toEqual({ centre: [0, 0], r: 10 });
    expect(c1).toEqual({ centre: [4, 2], r: 20 });
    expect(ch).toEqual({ centre: [2, 1], r: 15 });
    // The rebuilt circles: 72 vertices + the closing one; at k = 0 on the centroid with the real-area radius.
    const s0 = circlesAt(FEATS, 0);
    expect(s0[0].geometry.coordinates[0]).toHaveLength(73);
    expect(s0[0].geometry.coordinates[0][0][1]).toBeCloseTo(46.77614, 6);
    expect(s0[0].geometry.coordinates[0][0][0]).toBeCloseTo(23.60114 + 7460 / (111320 * Math.cos((46.77614 * Math.PI) / 180)), 6);
    // At k = 1 the published polygons themselves.
    expect(circlesAt(FEATS, 1)[1]).toBe(FEATS[1]);
    // Monotonic: Cluj-Napoca grows all the way (7460 -> 13228 m), its centre moves towards the cartogram's.
    const ks = [0.2, 0.4, 0.6, 0.8].map((k) => morphCircle([23.60114, 46.77614], 7460, [23.625803, 46.784069], 13228, k).r);
    expect([...ks].sort((a, b) => a - b)).toEqual(ks);
  });
  it('a unit without a start (old data) does not move: its published circle (null over wrong)', () => {
    const old = feat('55687', [23.84, 46.79], 3244);
    expect(circlesAt([old], 0.3)[0]).toBe(old);
  });
  it('still >= 3 s after the morph: same place, labels on, to the end of the step', () => {
    const s = stillFrom(FX);
    expect(STEP - s).toBeGreaterThanOrEqual(3);
    for (let u = s; u <= STEP - 0.01; u += 0.25) {
      const p = at(u);
      expect(p.k, `${u}`).toBe(1);
      expect(p.circles).toBe(1);
      if (u >= s + LABEL_IN) expect(p.label, `${u}`).toBe(1);
    }
    // Labels on for at least 3 s in the still window.
    expect(STEP - (s + LABEL_IN)).toBeGreaterThanOrEqual(3);
    expect(at(STEP - 0.01).label).toBe(1);
    expect(at(0.5).locale).toBe('ro-RO');
  });
  it('reduced motion: no morph, no move, only a crossfade from the outlines to the final circles', () => {
    for (let u = 0; u <= STEP - 0.01; u += 0.1) {
      const p = at(u, true);
      expect(p.k, `${u}`).toBe(1);
      if (u >= FX.morph![0] && u <= FX.morph![1]) expect(p.outline + p.circles, `${u}`).toBeCloseTo(1, 6);
    }
    expect(at(0.6, true).circles).toBe(0);
    expect(at(0.6, true).outline).toBe(1);
    expect(at(4, true).outline).toBe(0);
    expect(at(4.2, true).label).toBe(1);
  });
  it('v1 kept: `grow` alone fades the circles in place, labels with them, no outline', () => {
    const p = dorlingPhase({ grow: [0.3, 2.6] }, 0.1), q = dorlingPhase({ grow: [0.3, 2.6] }, 3);
    expect(p).toEqual({ k: 1, circles: 0, outline: 0, label: 0 });
    expect(q).toEqual({ k: 1, circles: 1, outline: 0, label: 1 });
    expect(dorlingPhase({ grow: [0.3, 2.6], labels: false }, 3).label).toBe(0);
  });
});
