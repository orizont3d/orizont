// The camera's terrain proxy: closing fills pits and shaves narrow spikes, keeps wide forms, eases over time.
import { describe, expect, it } from 'vitest';
import { CAMERA_GROUND, close, dilate, erode, TerrainProxy } from './terrain-proxy';

const grid = (n: number, f: (x: number, y: number) => number) => { const a = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) a[y * n + x] = f(x, y); return a; };

describe('morphological closing', () => {
  it('leaves a flat and a gentle slope alone', () => {
    const flat = grid(9, () => 300), slope = grid(9, (x) => 300 + x * 10);
    expect([...close(flat, 9, 9, 2)]).toEqual([...flat]);
    // Away from the grid's edge the closing of a slope is the slope itself (the max looks up-slope, the min brings it
    // back); at the low edge it lifts by up to window x slope, which is why the proxy only reads the grid's middle third.
    const c = close(slope, 9, 9, 2);
    for (let y = 0; y < 9; y++) for (let x = 2; x < 7; x++) expect(c[y * 9 + x]).toBeCloseTo(slope[y * 9 + x], 3);
    expect(c[0]).toBeGreaterThan(slope[0]);
  });
  it('fills a narrow pit, keeps a narrow spike no wider than the window, and keeps a wide valley', () => {
    const pit = grid(11, (x, y) => (x === 5 && y === 5 ? 200 : 300));
    expect(close(pit, 11, 11, 2)[5 * 11 + 5]).toBe(300);
    const spike = grid(11, (x, y) => (x === 5 && y === 5 ? 400 : 300));
    expect(close(spike, 11, 11, 2)[5 * 11 + 5]).toBe(400); // the camera never dips into a hill
    const valley = grid(21, (x) => (x >= 6 && x <= 14 ? 200 : 300)); // 9 cells wide, window 5: stays a valley
    const c = close(valley, 21, 21, 2);
    expect(c[10 * 21 + 10]).toBe(200); expect(c[10 * 21 + 6]).toBe(200); expect(c[10 * 21 + 5]).toBe(300); // kept whole
    const narrow = grid(21, (x) => (x >= 9 && x <= 11 ? 200 : 300)); // 3 cells wide, under the window: filled
    expect(close(narrow, 21, 21, 2)[10 * 21 + 10]).toBe(300);
    expect(dilate(pit, 11, 11, 1)[5 * 11 + 5]).toBe(300); expect(erode(spike, 11, 11, 1)[5 * 11 + 5]).toBe(300);
  });
});

describe('terrain proxy', () => {
  // A hill: 400 m at the centre falling to 300 m 600 m away, with a 20 m pothole 100 m east of the centre.
  const real = (lng: number, lat: number): number | null => {
    const dx = (lng - 23.6) * 111320 * Math.cos((46.77 * Math.PI) / 180), dy = (lat - 46.77) * 111320;
    const d = Math.hypot(dx, dy);
    const hill = Math.max(300, 400 - d / 6);
    return Math.abs(dx - 100) < 40 && Math.abs(dy) < 40 ? hill - 20 : hill;
  };
  it('reads a smooth height near the real one, without the pothole, and samples only once per grid', () => {
    let calls = 0;
    const p = new TerrainProxy((a, b) => { calls++; return real(a, b); });
    const centre = p.at(23.6, 46.77);
    expect(centre).toBeGreaterThan(380); expect(centre).toBeLessThanOrEqual(400);
    const built = calls;
    expect(built).toBe(CAMERA_GROUND.cells ** 2);
    const dLng = 100 / (111320 * Math.cos((46.77 * Math.PI) / 180));
    const pothole = p.at(23.6 + dLng, 46.77);
    expect(pothole).toBeGreaterThan(370); // the real ground there is ~363; the proxy stays on the hill's flank
    expect(calls).toBe(built); // still inside the grid: no new samples
    p.at(23.6 + 12 * dLng, 46.77); // 1.2 km east: outside the middle third, the grid is rebuilt
    expect(calls).toBe(2 * built);
  });
  it('eases towards the target by the rate, and lands at once on the first call', () => {
    const p = new TerrainProxy(() => 500, { ...CAMERA_GROUND, ease: 2 });
    expect(p.track(0, 0, 1 / 60)).toBe(500);
    const q = new TerrainProxy((lng) => (lng > 0.001 ? 600 : 500), { ...CAMERA_GROUND, ease: 2, cell: 50 });
    expect(q.track(0, 0, 1 / 60)).toBe(500);
    q.reset(); // a fresh grid around the new point
    const a = q.track(0.01, 0, 0.5);
    expect(a).toBe(600); // the first call after a reset lands directly
    const r = new TerrainProxy(() => 500, { ...CAMERA_GROUND, ease: 2 });
    r.track(0, 0, 0);
    const s = new TerrainProxy((lng) => (lng > 0.0005 ? 600 : 500), { ...CAMERA_GROUND, ease: 2, cell: 30, cells: 5, window: 0 });
    s.track(0, 0, 0);
    const after = s.track(0.001, 0, 0.5); // the target is now 600; half a second at rate 2 covers 1 - e^-1 of the gap
    expect(after).toBeGreaterThan(560); expect(after).toBeLessThan(570);
  });
  it('treats cells without terrain as the mean of the known ones, and is the raw sample when off', () => {
    const p = new TerrainProxy((lng) => (lng > 0 ? null : 300), { ...CAMERA_GROUND, cell: 50 });
    expect(p.at(0, 0)).toBeCloseTo(300, 3);
    const off = new TerrainProxy(() => 123, { ...CAMERA_GROUND, enabled: false });
    expect(off.at(1, 1)).toBe(123);
  });
});
