import { describe, expect, it } from 'vitest';
import { LINES, REGIONS, unireAt, unireState, valueAt } from './unire';

describe('the state at a moment is a pure function of the clock', () => {
  it('a number is fixed; a ramp eases from where the value was to its end between at and at+dur', () => {
    expect(valueAt(0.4, 99, 0)).toBe(0.4);
    expect(valueAt(undefined, 3, 0.7)).toBe(0.7);
    const r = { to: 1, at: 1, dur: 2 };
    expect(valueAt(r, 0.5, 0)).toBe(0); expect(valueAt(r, 2, 0)).toBeCloseTo(0.5, 5); expect(valueAt(r, 3, 0)).toBe(1); expect(valueAt(r, Infinity, 0)).toBe(1);
    expect(valueAt({ from: 0.2, to: 0.8, at: 0, dur: 0 }, 0, 0)).toBe(0.8);
  });
  it('a land is bare, a border drawn and no city lit until the step says otherwise', () => {
    const s = unireState({}, 0);
    for (const r of REGIONS) expect(s.tint[r]).toBe(0);
    for (const l of LINES) expect(s.lines[l]).toBe(1);
    expect([s.cities, s.edges, s.fade, s.pulse, s.envelope]).toEqual([0, 1, 1, 0, 0]);
  });
  it('a wash then the border going out: the border is still there while the colour spreads, gone at the end', () => {
    const spec = { enabled: true, tint: { basarabia: { to: 1, at: 0.5, dur: 1.5 } }, lines: { 'regat|basarabia': { to: 0, at: 2.2, dur: 1 } } };
    const mid = unireState(spec, 1.2), end = unireState(spec, Infinity);
    expect(mid.tint.basarabia).toBeGreaterThan(0); expect(mid.tint.basarabia).toBeLessThan(1); expect(mid.lines['regat|basarabia']).toBe(1);
    expect(end.tint.basarabia).toBe(1); expect(end.lines['regat|basarabia']).toBe(0);
  });
  it('the clip clock finds the step and the time inside it; a step without the effect gives null', () => {
    const story = { steps: [{ duration: 4, fx: { unire: { enabled: true, tint: { bucovina: { to: 1, at: 0, dur: 2 } } } } }, { duration: 3, fx: {} }] } as never;
    expect(unireAt(story, 1)!.tint.bucovina).toBeCloseTo(0.5, 5);
    expect(unireAt(story, 3.9)!.tint.bucovina).toBe(1);
    expect(unireAt(story, 4.5)).toBeNull();
  });
});

describe('the region names', () => {
  it('a name comes at the step\'s start, or fades in 0.4 s from its `at`: Banat, Crișana and Maramureș half a second after Transylvania', () => {
    const spec = { enabled: true, labels: [{ id: 'transilvania', at: 1.2 }, { id: 'banat', at: 1.7 }, 'regat'] };
    expect(unireState(spec, 0).labels).toEqual({ transilvania: 0, banat: 0, regat: 1 });
    const mid = unireState(spec, 1.5).labels; expect(mid.transilvania).toBeGreaterThan(0.5); expect(mid.banat).toBe(0);
    expect(unireState(spec, Infinity).labels).toEqual({ transilvania: 1, banat: 1, regat: 1 });
  });
});

describe('the cut at today\'s border', () => {
  it('the lands as drawn cross-fade into the lands cut at today\'s border: 0 before, 1 after', () => {
    const spec = { enabled: true, today: { to: 1, at: 3.5, dur: 1.5 } };
    expect(unireState(spec, 0).today).toBe(0); expect(unireState(spec, 4.25).today).toBeCloseTo(0.5, 5); expect(unireState(spec, Infinity).today).toBe(1);
  });
});

describe('H0, the Kingdom by date', () => {
  it('ramps in sequence hold each state: 1859, then 1878, then 1913, the two neighbours cross-fading between', () => {
    const era = [{ to: 1, at: 0, dur: 0 }, { to: 2, at: 3.6, dur: 1 }, { to: 3, at: 8.4, dur: 1 }];
    const at = (t: number) => unireState({ enabled: true, era }, t).era;
    expect(at(0)).toBe(1); expect(at(3)).toBe(1); expect(at(4.1)).toBeCloseTo(1.5, 5); expect(at(6)).toBe(2); expect(at(9.4)).toBe(3); expect(at(Infinity)).toBe(3);
    expect(unireState({ enabled: true }, 5).era).toBe(0);   // a step without H0 draws none of it
  });
});

describe('route and portal', () => {
  it('the ink route and the portal ring are ramps from the clip clock, 0 when not named', () => {
    const s = { route: { to: 1, at: 1, dur: 4 }, portal: { to: 1, at: 2, dur: 2 } };
    expect(unireState(s, 0).route).toBe(0); expect(unireState(s, 1).route).toBe(0); expect(unireState(s, 5).route).toBe(1);
    expect(unireState(s, 3).route).toBeGreaterThan(0.4); expect(unireState(s, 3).portal).toBeCloseTo(0.5, 5); expect(unireState({}, 9).portal).toBe(0);
  });
});

describe('outline, seats and delegates', () => {
  it('are ramps from the clip clock and 0 when not named', () => {
    const s = { outline: { basarabia: { to: 1, at: 1, dur: 2 } }, delegates: { to: 1, at: 0, dur: 4 }, seats: 1 };
    expect(unireState(s, 0).outline.basarabia).toBe(0); expect(unireState(s, 3).outline.basarabia).toBe(1); expect(unireState(s, 2).delegates).toBeCloseTo(0.5, 5);
    expect(unireState(s, 9).seats).toBe(1); expect(unireState({}, 9).outline.transilvania).toBe(0); expect(unireState({}, 9).delegates).toBe(0);
  });
});

import { ROUTE, ROUTE_DOTS } from './unire';
describe('the road of the act: a hand-drawn curve in the Olt valley, dotted', () => {
  it('is the same curve on every run, passes Sibiu and Turnu Rosu, and is longer than the straight line (it winds)', () => {
    const near = (p: number[], q: number[]) => Math.hypot((p[0] - q[0]) * 0.7, p[1] - q[1]);
    expect(Math.min(...ROUTE.map((p) => near(p, [24.152, 45.797])))).toBeLessThan(0.03);
    expect(Math.min(...ROUTE.map((p) => near(p, [24.3, 45.62])))).toBeLessThan(0.05);
    const len = ROUTE.slice(1).reduce((a, p, i) => a + near(p, ROUTE[i]), 0), straight = near(ROUTE[0], ROUTE[ROUTE.length - 1]);
    expect(len).toBeGreaterThan(straight * 1.04);
    expect(ROUTE_DOTS).toHaveLength(49); expect(ROUTE_DOTS[0].t).toBe(0); expect(ROUTE_DOTS[48].t).toBe(1);
  });
});
