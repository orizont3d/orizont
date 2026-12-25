// The wind's streaks (fx.windFlow): the direction convention, the replay in order, calm hours, determinism, the wrap
// around the box, the dominant sector, the quality tiers and the note.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fxDefaults, fxOf } from './fx';
import { FX_FAMILIES } from './fx-families';
import {
  WIND_FLOW, WIND_FLOW_MAX, arrowsOf, buildReplay, daytimeHours, displacementAt, dominantNote, dominantOf, drawnVelocity, fieldOf, hash01, hourIndexAt, levelOf,
  metersPerPixel, replayFor, sector8, seriesHours, streakAt, streakCount, windFlowNote, windFlowPath, type WindHour,
} from './wind-flow';

const steady = (kmh: number, from: number, n = 4): WindHour[] => Array.from({ length: n }, () => ({ kmh, from }));
const look = { ...WIND_FLOW, drawnTurbulence: 0 };

describe('direction convention: degrees FROM, x east, y north', () => {
  it('a wind from 270 at 10 km/h moves a streak 10 x travel metres east per second', () => {
    const [u, v] = drawnVelocity({ kmh: 10, from: 270 }, 30, 2);
    expect(u).toBeCloseTo(300, 9); expect(v).toBeCloseTo(0, 9);
    const r = buildReplay(steady(10, 270), { dt: 0.5, travel: 30, calmKmh: 2 });
    const d = [0, 0];
    displacementAt(r, 1, d);
    expect(d[0]).toBeCloseTo(300, 9); expect(d[1]).toBeCloseTo(0, 9);
  });
  it('from the north moves south, from the southeast moves northwest', () => {
    const n = drawnVelocity({ kmh: 5, from: 0 }, 1, 2), se = drawnVelocity({ kmh: 10, from: 135 }, 1, 2);
    expect(n[0]).toBeCloseTo(0, 9); expect(n[1]).toBeCloseTo(-5, 9);
    expect(se[0]).toBeCloseTo(-10 * Math.SQRT1_2, 9); expect(se[1]).toBeCloseTo(10 * Math.SQRT1_2, 9);
  });
  it('the head of a streak travels east under a wind from 270, by the documented scale', () => {
    const f = fieldOf({ ...look, radius: 50000, life: 1000, trail: 0.5, travel: 30 }, buildReplay(steady(10, 270), { dt: 1, travel: 30, calmKmh: 2 }));
    const a = new Float64Array(2 * (f.segments + 1)), b = new Float64Array(2 * (f.segments + 1));
    // a streak well inside its life and the box, so neither a new life nor the wrap falls between the two times
    let i = 0;
    for (; i < streakCount(f); i++) { streakAt(f, i, 10, a); const phase = hash01(i, 1, f.seed) * f.life; if ((10 + phase) % f.life < f.life - 2 && (10 + phase) % f.life > 2 && Math.abs(a[0]) < 40000) break; }
    streakAt(f, i, 10, a); streakAt(f, i, 10.5, b);
    expect(b[0] - a[0]).toBeCloseTo(150, 6); expect(b[1] - a[1]).toBeCloseTo(0, 6);
    // the trail lies behind the head (to the west), 10 km/h x 30 x 0.5 s = 150 m long
    expect(a[0] - a[2 * f.segments]).toBeCloseTo(150, 6); expect(a[1] - a[2 * f.segments + 1]).toBeCloseTo(0, 6);
  });
});

describe('the replay follows the series in order', () => {
  const hours: WindHour[] = [{ kmh: 10, from: 270 }, { kmh: 10, from: 180 }, { kmh: 1, from: 90 }, { kmh: 20, from: 0 }];
  const r = buildReplay(hours, { dt: 0.25, travel: 1, calmKmh: 2 });
  it('hour 0, 1, 2, 3 and again from 0', () => {
    expect([0.1, 0.3, 0.6, 0.9, 1.1, 1.3, 2.05].map((t) => hourIndexAt(r, t))).toEqual([0, 1, 2, 3, 0, 1, 0]);
    expect(hourIndexAt(r, 0.25)).toBe(1); expect(hourIndexAt(r, -0.1)).toBe(3);
    expect(hourIndexAt(buildReplay([], { dt: 1, travel: 1, calmKmh: 2 }), 3)).toBe(-1);
  });
  it('without a loop the last hour is held and nothing is before the start', () => {
    const once = buildReplay(hours, { dt: 0.25, travel: 1, calmKmh: 2, loop: false });
    expect(hourIndexAt(once, 5)).toBe(3); expect(hourIndexAt(once, -1)).toBe(-1);
    const d = [0, 0], e = [0, 0];
    displacementAt(once, 1, d); displacementAt(once, 9, e);
    expect(e).toEqual(d);
  });
  it('the displacement is the sum of the hours so far, each for its quarter second', () => {
    const d = [0, 0];
    displacementAt(r, 0.25, d); expect(d[0]).toBeCloseTo(2.5, 9); expect(d[1]).toBeCloseTo(0, 9);          // east
    displacementAt(r, 0.5, d); expect(d[0]).toBeCloseTo(2.5, 9); expect(d[1]).toBeCloseTo(2.5, 9);         // then north
    displacementAt(r, 0.75, d); expect(d[0]).toBeCloseTo(2.5, 9); expect(d[1]).toBeCloseTo(2.5, 9);        // calm: nothing
    displacementAt(r, 1, d); expect(d[0]).toBeCloseTo(2.5, 9); expect(d[1]).toBeCloseTo(-2.5, 9);          // then south, 20 km/h
    displacementAt(r, 1.25, d); expect(d[0]).toBeCloseTo(5, 9); expect(d[1]).toBeCloseTo(-2.5, 9);         // the loop goes on from there
    displacementAt(r, 0.625, d); const e = [0, 0]; displacementAt(r, 0.7, e); expect(e).toEqual(d);        // inside the calm hour
  });
  it('the season mode gives each day its seconds, shared by the 13 daytime hours', () => {
    const r2 = replayFor({ ...look, mode: 'season', secondsPerDay: 1.3 }, steady(8, 300, 26));
    expect(r2.n).toBe(26); expect(r2.dt).toBeCloseTo(0.1, 12); expect(r2.duration).toBeCloseTo(2.6, 12);
  });
});

describe('the file and the daytime hours', () => {
  const file = { hour: [6, 7, 8, 9, 20, 21, 8], kmh: [5, 5, 6, null, 7, 9, 3], dir: [10, 10, 20, 30, 40, 50, 60] };
  it('keeps the local hours 8..20 in order, null where there is no value', () => {
    expect(daytimeHours(file, 8, 20)).toEqual([{ kmh: 6, from: 20, hour: 8 }, { kmh: null, from: 30, hour: 9 }, { kmh: 7, from: 40, hour: 20 }, { kmh: 3, from: 60, hour: 8 }]);
    expect(daytimeHours(null, 8, 20)).toEqual([]);
    expect(daytimeHours({ hour: [8] } as never, 8, 20)).toEqual([]);
  });
  it('an explicit series is taken as given', () => {
    expect(seriesHours([[10, 270], [null, 90]])).toEqual([{ kmh: 10, from: 270 }, { kmh: null, from: null }].map((h, i) => (i ? { kmh: null, from: 90 } : h)));
    expect(seriesHours(null)).toEqual([]);
  });
  it('reads from the place\'s data, the window\'s name cleaned', () => {
    expect(windFlowPath('cluj-napoca', 'winter')).toBe('data/cluj-napoca/wind-flow-winter.json');
    expect(windFlowPath('cluj-napoca', '../x')).toBe('data/cluj-napoca/wind-flow-x.json');
  });
});

describe('calm hours', () => {
  it('under 2 km/h or without a value: no velocity', () => {
    expect(drawnVelocity({ kmh: 1.9, from: 90 }, 30, 2)).toEqual([0, 0]);
    expect(drawnVelocity({ kmh: null, from: 90 }, 30, 2)).toEqual([0, 0]);
    expect(drawnVelocity({ kmh: 9, from: null }, 30, 2)).toEqual([0, 0]);
    expect(drawnVelocity({ kmh: 2, from: 90 }, 30, 2)[0]).toBeCloseTo(-60, 9);
  });
  it('a calm series draws no streak at any time, wobble or not', () => {
    for (const turbulence of [0, 0.5]) {
      const f = fieldOf({ ...look, drawnTurbulence: turbulence }, buildReplay(steady(1.5, 120, 30), { dt: 0.1, travel: look.travel, calmKmh: 2 }));
      const out = new Float64Array(2 * (f.segments + 1));
      for (const t of [0, 0.7, 3.3, 12]) for (let i = 0; i < streakCount(f); i += 7) expect(streakAt(f, i, t, out)).toBe(0);
    }
  });
  it('an empty series draws nothing', () => {
    const f = fieldOf(look, buildReplay([], { dt: 0.1, travel: 1, calmKmh: 2 }));
    expect(streakAt(f, 0, 1, new Float64Array(2 * (f.segments + 1)))).toBe(0);
  });
  it('a steady wind over the threshold is drawn', () => {
    const f = fieldOf(look, buildReplay(steady(8, 300, 50), { dt: 0.1, travel: look.travel, calmKmh: 2 }));
    const out = new Float64Array(2 * (f.segments + 1));
    let drawn = 0;
    for (let i = 0; i < streakCount(f); i++) if (streakAt(f, i, 2.2, out) > 0.5) drawn++;
    expect(drawn).toBeGreaterThan(streakCount(f) * 0.3);
  });
});

describe('determinism and the box', () => {
  const hours: WindHour[] = Array.from({ length: 200 }, (_, i) => ({ kmh: 3 + 12 * hash01(i, 5, 1), from: 360 * hash01(i, 6, 1) }));
  const make = (seed: number, turbulence = 0.4) => fieldOf({ ...look, seed, drawnTurbulence: turbulence }, replayFor({ ...look, mode: 'season' }, hours), 0);
  it('the same time and seed give the same streaks, whatever was asked before', () => {
    const f = make(19), g = make(19);
    const a = new Float64Array(2 * (f.segments + 1)), b = new Float64Array(2 * (f.segments + 1));
    for (const t of [0, 0.033, 1.7, 44.1]) for (const i of [0, 3, 411, streakCount(f) - 1]) {
      const alphaA = streakAt(f, i, t, a);
      streakAt(g, (i + 5) % streakCount(g), t + 9, b); // another call in between
      const alphaB = streakAt(g, i, t, b);
      expect(alphaB).toBe(alphaA); expect(Array.from(b)).toEqual(Array.from(a));
    }
  });
  it('another seed gives other streaks', () => {
    const a = new Float64Array(22), b = new Float64Array(22);
    streakAt(make(19), 5, 1.7, a); streakAt(make(20), 5, 1.7, b);
    expect(Array.from(b)).not.toEqual(Array.from(a));
  });
  it('the head stays inside the box at every time (it wraps around)', () => {
    const f = make(19, 0);
    const out = new Float64Array(2 * (f.segments + 1));
    for (let t = 0; t < 60; t += 0.37) for (let i = 0; i < streakCount(f); i += 13) {
      streakAt(f, i, t, out);
      expect(Math.abs(out[0])).toBeLessThanOrEqual(f.half + 1e-6); expect(Math.abs(out[1])).toBeLessThanOrEqual(f.half + 1e-6);
    }
  });
  it('a streak that leaves on the east comes back on the west, its trail in one piece', () => {
    const f = fieldOf({ ...look, radius: 1000, density: 4, life: 1000, trail: 0.5, travel: 30 }, buildReplay(steady(10, 270), { dt: 1, travel: 30, calmKmh: 2 }));
    const out = new Float64Array(2 * (f.segments + 1));
    let wrapped = 0;
    for (let i = 0; i < streakCount(f); i++) {
      let last = NaN;
      for (let t = 100; t < 110; t += 0.1) {
        streakAt(f, i, t, out);
        if (out[0] < last - 1000) wrapped++;       // jumped back by about the box's side
        last = out[0];
        expect(out[0] - out[2 * f.segments]).toBeGreaterThan(0); // the tail is always behind the head, never across the box
        expect(out[0] - out[2 * f.segments]).toBeLessThanOrEqual(150 + 1e-6);
      }
    }
    expect(wrapped).toBeGreaterThan(0);
  });
  it('the wobble only bends: it never moves a point farther than its amplitude', () => {
    const straight = make(19, 0), bent = make(19, 1);
    const a = new Float64Array(2 * (straight.segments + 1)), b = new Float64Array(2 * (bent.segments + 1));
    expect(straight.wobble).toBe(0); expect(bent.wobble).toBeGreaterThan(0);
    let moved = 0;
    for (let i = 0; i < streakCount(bent); i += 11) {
      streakAt(straight, i, 3.1, a); streakAt(bent, i, 3.1, b);
      for (let j = 0; j <= bent.segments; j++) { const d = Math.hypot(b[j * 2] - a[j * 2], b[j * 2 + 1] - a[j * 2 + 1]); moved = Math.max(moved, d); expect(d).toBeLessThanOrEqual(bent.wobble + 1e-9); }
    }
    expect(moved).toBeGreaterThan(0);
  });
});

describe('the dominant sector', () => {
  it('counts the 45 degree sectors as the analysis does (N spans -22.5 to +22.5)', () => {
    expect([0, 22.4, 22.5, 135, 292.5, 337.4, 337.5, 359, -10, 720].map(sector8)).toEqual([0, 0, 1, 3, 7, 7, 0, 0, 0, 0]);
  });
  it('the sector, its share of the hours that are not calm, the mean speed in it', () => {
    const hours: WindHour[] = [{ kmh: 10, from: 130 }, { kmh: 6, from: 140 }, { kmh: 8, from: 150 }, { kmh: 12, from: 315 }, { kmh: 1, from: 315 }, { kmh: null, from: 315 }];
    const d = dominantOf(hours, 2)!;
    expect(d.name).toBe('SE'); expect(d.fromDeg).toBe(135); expect(d.hours).toBe(4); expect(d.share).toBeCloseTo(0.75, 12); expect(d.meanKmh).toBeCloseTo(8, 12);
    expect(d.shares.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    expect(dominantOf([{ kmh: 1, from: 10 }], 2)).toBeNull();
  });
  it('the dominant mode replays one steady hour from the sector\'s center at its mean speed', () => {
    const hours: WindHour[] = [{ kmh: 10, from: 130 }, { kmh: 6, from: 140 }, { kmh: 12, from: 315 }];
    const r = replayFor({ ...look, mode: 'dominant', travel: 1 }, hours);
    expect(r.n).toBe(1);
    expect(r.u[0]).toBeCloseTo(-8 * Math.SQRT1_2, 9); expect(r.v[0]).toBeCloseTo(8 * Math.SQRT1_2, 9);
    expect(replayFor({ ...look, mode: 'dominant' }, []).n).toBe(0);
  });
  it('says the share only when there is one', () => {
    const d = dominantOf([{ kmh: 10, from: 130 }, { kmh: 6, from: 140 }, { kmh: 12, from: 315 }], 2);
    expect(dominantNote('en', d)).toBe('The wind blows from the southeast in 66.7% of daytime hours (3 hours, calm ones left out).');
    expect(dominantNote('ro', d)).toBe('Vântul bate dinspre sud-est în 66,7 % din orele de zi (3 ore, fără cele de calm).');
    expect(dominantNote('en', null)).toBe('');
  });
});

describe('reduced motion: static arrows', () => {
  it('point where the wind blows to: from 270, east', () => {
    const arrows = arrowsOf(6000, 270);
    expect(arrows).toHaveLength(81);
    for (const a of arrows) { expect(a.x1 - a.x0).toBeGreaterThan(0); expect(a.y1 - a.y0).toBeCloseTo(0, 6); expect(Math.abs(a.x1)).toBeLessThan(6000); }
    const se = arrowsOf(6000, 135)[0];
    expect(se.x1 - se.x0).toBeLessThan(0); expect(se.y1 - se.y0).toBeGreaterThan(0);
  });
  it('no dominant direction, no arrows', () => { expect(arrowsOf(6000, null)).toEqual([]); });
});

describe('the budget', () => {
  it('never more than the cap, fewer at each quality tier', () => {
    const r = buildReplay(steady(8, 300), { dt: 1, travel: 1, calmKmh: 2 });
    const counts = [0, 1, 2, 3].map((lv) => streakCount(fieldOf({ ...look, density: 60, radius: 30000 }, r, lv)));
    expect(counts[0]).toBeLessThanOrEqual(WIND_FLOW_MAX);
    expect(counts[0]).toBeGreaterThan(WIND_FLOW_MAX * 0.95);
    expect(counts[1]).toBeLessThan(counts[0]); expect(counts[2]).toBeLessThan(counts[1]); expect(counts[3]).toBeLessThan(counts[2]);
    expect([0, 1, 2, 3].map((lv) => fieldOf(look, r, lv).segments)).toEqual([10, 8, 5, 3]);
    expect(fieldOf({ ...look, drawnTurbulence: 1 }, r, 3).wobble).toBe(0);
    // the default look: 10 per km2 on a 12 km box
    expect(streakCount(fieldOf(look, r, 0))).toBe(37 * 37);
  });
  it('the tier is the look\'s own or the map\'s level', () => {
    expect(levelOf('auto', 2)).toBe(2); expect(levelOf('auto', 9)).toBe(3); expect(levelOf('full', 3)).toBe(0); expect(levelOf('minimal', 0)).toBe(3);
  });
  it('a pixel at zoom 12 at Cluj-Napoca is about 13 m', () => { expect(metersPerPixel(46.77, 12)).toBeCloseTo(13.09, 1); });
});

describe('the note and the family', () => {
  it('says what is data and what is drawn, in both languages', () => {
    expect(windFlowNote('en', 0.15)).toBe('Wind: hourly reanalysis at one point, replayed faster. The swirl is drawn.');
    expect(windFlowNote('ro', 0.15)).toBe('Vânt: reanaliză orară într-un singur punct, redată accelerat. Vârtejul este desenat.');
    expect(windFlowNote('en', 0)).toBe('Wind: hourly reanalysis at one point, replayed faster.');
    expect(windFlowNote('ro', 0)).toBe('Vânt: reanaliză orară într-un singur punct, redată accelerat.');
  });
  it('is off by default, registered, and every panel path has a default', () => {
    expect(fxDefaults().windFlow.enabled).toBe(false);
    const family = FX_FAMILIES.find((f) => f.id === 'windFlow')!;
    expect(family).toBeTruthy();
    for (const p of family.params) expect(p.path.split('.')[2] in WIND_FLOW, p.path).toBe(true);
    const tuned = fxOf({ fx: { windFlow: { enabled: true, mode: 'dominant', series: [[10, 270]], center: [23.6, 46.77] } } } as never).windFlow;
    expect(tuned.mode).toBe('dominant'); expect(tuned.series).toEqual([[10, 270]]); expect(tuned.center).toEqual([23.6, 46.77]); expect(tuned.trail).toBe(WIND_FLOW.trail);
  });
  it('the core, the layer and the map file read no wall clock and no unseeded random', () => {
    for (const f of ['core/wind-flow.ts', 'three/wind-flow-layer.ts', 'map/wind-flow.ts']) {
      expect(readFileSync(join(__dirname, '..', f), 'utf8'), f).not.toMatch(/performance\.now\(\)|Date\.now\(\)|Math\.random\(\)|new Date\(\)|requestAnimationFrame/);
    }
  });
});
