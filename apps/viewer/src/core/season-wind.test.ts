import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { SEASON_WIND, SEASON_WIND_COLORS, changeTo, countAt, distanceAt, headOf, nowWindOf, particlesOf, seasonWindOf, stateAt, stateOf, trailPoint, turn, type WindState } from './season-wind';

const look = (o: Partial<typeof SEASON_WIND> = {}) => ({ ...SEASON_WIND, enabled: true, ...o });
const st = (toDeg: number, mps: number, opacity = 1): WindState => ({ toDeg, mps, head: [1, 1, 1], tail: [0, 0, 0], opacity });

describe('season wind: state', () => {
  it('colours each season by its own pair', () => {
    expect(stateOf(look({ season: 'spring' }), { toDeg: 0, kmh: 10 }).head).toEqual([0xc9 / 255, 0xf7 / 255, 0xb4 / 255]);
    expect(new Set(Object.values(SEASON_WIND_COLORS).map((c) => c.head)).size).toBe(4);
  });
  it('no wind data or a step turned off draws nothing', () => {
    expect(stateOf(look(), null).opacity).toBe(0);
    expect(stateOf(look({ enabled: false }), { toDeg: 0, kmh: 5 }).opacity).toBe(0);
    expect(stateOf(look({ opacity: 0 }), { toDeg: 0, kmh: 5 }).opacity).toBe(0);
  });
  it('reads the day wind from the manifest as degrees TOWARD', () => {
    expect(nowWindOf({ mm_now_wind_from_deg: 133, mm_now_wind_kmh: 13.2 })).toEqual({ toDeg: 313, kmh: 13.2 });
    expect(nowWindOf({ now_wind_from_deg: 133, now_wind_kmh: 13.2 })).toBeNull();   // legacy single run: not read
    expect(nowWindOf({ now_wind_kmh: 13.2 })).toBeNull();
  });
  it('the dominant season wind blows away from its sector', () => {
    const file = { hour: [10, 11, 12, 13], kmh: [10, 12, 8, 1], dir: [310, 320, 90, 0] } as never;
    const w = seasonWindOf(file)!;
    expect(w.toDeg).toBe(135); // from NW (315) toward SE
    expect(w.kmh).toBeCloseTo(11);
  });
  it('turns by the shorter way and eases colour and opacity', () => {
    expect(turn(350, 10)).toBe(20);
    expect(turn(10, 350)).toBe(-20);
    const c = changeTo(changeTo(null, st(350, 5), 0, 0), st(10, 5, 0), 10, 2);
    expect(stateAt(c, 10).toDeg).toBeCloseTo(350);
    expect(stateAt(c, 11).toDeg).toBeCloseTo(0);
    expect(stateAt(c, 12).toDeg).toBeCloseTo(10);
    expect(stateAt(c, 11).opacity).toBeCloseTo(0.5);
    expect(stateAt(c, 30).opacity).toBe(0);
  });
  it('the distance is continuous through a speed change and a pure function of t', () => {
    const a = changeTo(null, st(0, 4), 0, 0);
    const b = changeTo(a, st(0, 10), 5, 2);
    expect(b.dist0).toBeCloseTo(20);
    expect(distanceAt(b, 5)).toBeCloseTo(20);
    expect(distanceAt(b, 5.001)).toBeCloseTo(20 + 0.004, 3);
    expect(distanceAt(b, 7)).toBeCloseTo(20 + 4 * 2 + 6 * 1); // the eased half of the gain over the blend
    expect(distanceAt(b, 9)).toBeCloseTo(20 + 8 + 6 + 20);
    expect(distanceAt(b, 8.3)).toBe(distanceAt(b, 8.3));
  });
});

describe('season wind: the disc', () => {
  const R = 282;
  const parts = particlesOf(180, R, SEASON_WIND);
  it('is deterministic and inside the band of heights', () => {
    expect(particlesOf(180, R, SEASON_WIND)).toEqual(parts);
    for (const p of parts) { expect(p.height).toBeGreaterThanOrEqual(25); expect(p.height).toBeLessThanOrEqual(40); expect(Math.abs(p.offset)).toBeLessThan(R); }
  });
  it('every point of every trail stays inside the disc, at any time and direction', () => {
    for (const dist of [0, 37, 512.5, 9999]) for (const dir of [0, 135, 313]) for (const p of parts) for (const back of [0, 20, 45]) {
      const [x, y] = trailPoint(p, R, dist, dir, back);
      expect(Math.hypot(x, y)).toBeLessThanOrEqual(R + 1e-6);
    }
  });
  it('a particle is born on the upwind rim and dies on the downwind rim', () => {
    const p = { offset: 0, phase: 0, height: 30, speed: 1 };
    expect(headOf(p, R, 0)).toMatchObject({ s: -R, alive: true });
    expect(headOf(p, R, 2 * R).s).toBeCloseTo(R);
    expect(headOf(p, R, 2 * R + 10).alive).toBe(false);
    expect(headOf(p, R, 2 * R + 0.25 * R + 1).alive).toBe(true);
    const [x, y] = trailPoint(p, R, R + 100, 90, 0); // blowing east: 100 m east of the centre
    expect(x).toBeCloseTo(100); expect(y).toBeCloseTo(0);
  });
  it('fewer particles on a lower quality level', () => {
    expect(countAt(180, 0)).toBe(180);
    expect(countAt(180, 2)).toBe(90);
    expect(countAt(10, 3)).toBe(24);
  });
});

describe('season wind: the data of Cluj', () => {
  const file = (s: string) => {
    try { return JSON.parse(readFileSync(resolve(__dirname, `../../../../data/cluj-napoca/wind-flow-${s}.json`), 'utf8')); } catch { return null; }
  };
  it.each([['spring', 135], ['summer', 135], ['autumn', 315], ['winter', 315]])('%s blows toward %i', (s, to) => {
    const f = file(s);
    if (!f) return; // the data is a symlink outside the repo in some checkouts
    expect(seasonWindOf(f)?.toDeg).toBe(to);
  });
});
