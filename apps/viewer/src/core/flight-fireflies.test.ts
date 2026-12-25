// Fireflies floating along the recorded flights: the same frame for the same time, moving the
// way the track goes, uneven gaps, no two tracks in the same rhythm.
import { describe, expect, it } from 'vitest';
import { FLIGHT_FIREFLIES, flightFireflies, trackOf } from './flight-fireflies';

const look = { ...FLIGHT_FIREFLIES, enabled: true, spacing: 2000, speed: 500 };
const line = (y: number, seed: number) => trackOf([[0, y], [10000, y], [20000, y]], seed);

describe('the flights as fireflies', () => {
  it('is the same at the same time, and every firefly sits on its track', () => {
    const a = flightFireflies([line(0, 0.3)], 12.5, look), b = flightFireflies([line(0, 0.3)], 12.5, look);
    expect(a).toEqual(b); expect(a.length).toBeGreaterThan(3);
    for (const f of a) { expect(f.y).toBe(0); expect(f.x).toBeGreaterThanOrEqual(0); expect(f.x).toBeLessThanOrEqual(20000); }
  });
  it('moves the way the track goes (toward its end)', () => {
    const a = flightFireflies([line(0, 0.3)], 10, look).map((f) => f.x).sort((x, y) => x - y);
    const b = flightFireflies([line(0, 0.3)], 10.1, look).map((f) => f.x).sort((x, y) => x - y);
    const common = a.filter((x) => x > 100 && x < 19000);
    expect(common.some((x) => b.some((y) => y > x && y - x < 200))).toBe(true);
  });
  it('has uneven gaps, and two tracks side by side keep different rhythms', () => {
    const xs = flightFireflies([line(0, 0.3)], 5, look).map((f) => f.x).sort((x, y) => x - y);
    const gaps = xs.slice(1).map((x, i) => x - xs[i]);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(200);
    const p = flightFireflies([line(0, 0.31)], 5, look).map((f) => Math.round(f.x)).join(), q = flightFireflies([line(0, 0.32)], 5, look).map((f) => Math.round(f.x)).join();
    expect(p).not.toBe(q);
  });
});

describe('the flights\' fireflies trail a few echoes', () => {
  it('puts n smaller, fainter points behind each firefly, on its track', () => {
    const one = flightFireflies([line(0, 0.3)], 12.5, look), echoed = flightFireflies([line(0, 0.3)], 12.5, look, { n: 5, step: 100 });
    expect(echoed.length).toBeGreaterThan(one.length);
    const tails = echoed.filter((f) => f.alpha < 1);
    for (const f of tails) { expect(f.y).toBe(0); expect(f.alpha).toBeGreaterThanOrEqual(0.1 - 1e-9); expect(f.scale).toBeLessThan(1.25); }
  });
});

describe('one firefly per recorded flight', () => {
  it('draws exactly one head per track, on it, the same at the same time', () => {
    const tracks = [line(0, 0.3), line(100, 0.4), line(200, 0.5)];
    const ff = flightFireflies(tracks, 3.2, { ...look, cross: 6.5 }, { n: 10, step: 50 });
    expect(ff.length).toBeGreaterThan(tracks.length); // the echoes behind the heads
    const heads = flightFireflies(tracks, 3.2, { ...look, cross: 6.5 });
    expect(heads).toHaveLength(tracks.length);
    expect(flightFireflies(tracks, 3.2, { ...look, cross: 6.5 })).toEqual(flightFireflies(tracks, 3.2, { ...look, cross: 6.5 }));
  });
});

describe('the flight fireflies fade at the track ends', () => {
  it('is faint near the end and the start, full in the middle', () => {
    const tr = [line(0, 0.3)], L = 20000;
    const look6 = { ...look, cross: 10 };
    let near = 1, mid = 0;
    for (let ts = 0; ts < 20; ts += 0.05) { const f = flightFireflies(tr, ts, look6)[0]; if (f.x < L * 0.02 || f.x > L * 0.98) near = Math.min(near, f.alpha); if (f.x > L * 0.4 && f.x < L * 0.6) mid = Math.max(mid, f.alpha); }
    expect(near).toBeLessThan(0.3); expect(mid).toBe(1);
  });
});
