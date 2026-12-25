import { describe, expect, it } from 'vitest';
import { clockShare } from './clock-curve';
import { clipClockMs } from './sunrise-front';
import { FX_FAMILIES } from './fx-families';
import { fxOf } from './fx';
import { hourlyBandsCut, hourlyBandsHidden, keepShare, KEEP_BY_LEVEL, resolveTraffic, scenarioCarsOn, setTrafficClock, setTrafficOn, TRAFFIC, trafficClock, trafficOn, trafficSourceKey, trafficTag, trafficTauAt, trafficTauNow, trafficVersion, type TrafficClip } from './traffic-source';

const clip: TrafficClip = { t: '2026-11-24T16:00', steps: [
  { duration: 8 },
  { duration: 12, t: '2026-11-24T16:00', t2: '2026-11-24T18:00' },
  { duration: 2, t: '2026-11-24T18:00', fx: { trafficScenario: { run: 0 } } },
  { duration: 6, t: '2026-11-24T17:30', fx: { trafficScenario: { run: 4 } } },
] };

describe('the default', () => {
  it('is the hourly model: nothing is asked of the scenario until a theme or a step says so', () => {
    expect(TRAFFIC.source).toBe('model');
    expect(fxOf({ ui: {}, fx: {} } as never).trafficScenario.source).toBe('model');
    expect(trafficTag('model')).toBeNull();
    expect(trafficTag(undefined)).toBeNull();
    expect(trafficTag('sumo-pm')).toBe('pm');
    expect(trafficTag('sumo-base')).toBe('base');
    expect(trafficSourceKey('pm')).toBe('traffic-pm');
  });
  it('every tuning path of the family exists in the defaults', () => {
    const fam = FX_FAMILIES.find((f) => f.id === 'trafficScenario')!;
    const look = fxOf({ ui: {}, fx: {} } as never).trafficScenario as Record<string, unknown>;
    for (const p of fam.params) expect(look[p.path.replace('fx.trafficScenario.', '')], p.path).not.toBeUndefined();
  });
  it('the older fx.traffic switch of the hourly ribbons is still its own key', () => {
    expect(fxOf({ ui: {}, fx: {} } as never).traffic).toBe('theme');
  });
});

describe('trafficTauAt: the scenario time of a clip second', () => {
  it('follows a running clock without rounding it to the minute', () => {
    expect(trafficTauAt(clip, 8)).toBe(16 * 3600);
    expect(trafficTauAt(clip, 14)).toBe(17 * 3600);
    // one frame at 30 fps is 20 simulated seconds here ("1 second = 10 minutes")
    expect(trafficTauAt(clip, 8 + 1 / 30)! - trafficTauAt(clip, 8)!).toBeCloseTo(20, 6);
    expect(trafficTauAt(clip, 9)).toBeCloseTo(16 * 3600 + 600, 6);
  });
  it('is the clip clock the sun runs on (core/sunrise-front.ts clipClockMs), second for second', () => {
    for (const t of [8, 8.4, 11.37, 15.2, 19.999]) {
      const ms = clipClockMs(clip as never, t)!;
      expect(trafficTauAt(clip, t)).toBeCloseTo(((ms / 1000) % 86400), 6);
    }
  });
  it('uses the clip clock curve (tSlow) as the clock does', () => {
    const slow: TrafficClip = { steps: [{ duration: 10, t: '2026-11-24T16:00', t2: '2026-11-24T18:00', tSlow: 2 }] };
    expect(trafficTauAt(slow, 2.5)).toBeCloseTo(16 * 3600 + 7200 * clockShare(0.25, 2), 6);
  });
  it('on a standing clock the cars drive in real time, or at the step own rate, or stand', () => {
    expect(trafficTauAt(clip, 0)).toBe(16 * 3600);
    expect(trafficTauAt(clip, 3)).toBe(16 * 3600 + 3);
    expect(trafficTauAt(clip, 21)).toBe(18 * 3600);          // run 0: the two static seconds after the series
    expect(trafficTauAt(clip, 24)).toBe(17.5 * 3600 + 8);    // run 4, two seconds into the step
  });
  it('under reduced motion a standing clock is a fixed frame', () => {
    expect(trafficTauAt(clip, 3, true)).toBe(16 * 3600);
    expect(trafficTauAt(clip, 24, true)).toBe(17.5 * 3600);
  });
  it('gives the same time for the same second, whatever was asked before (Play seeks, the export goes in order)', () => {
    const inOrder = Array.from({ length: 90 }, (_, f) => trafficTauAt(clip, f / 3));
    const shuffled = Array.from({ length: 90 }, (_, f) => (f * 37) % 90).map((f) => [f, trafficTauAt(clip, f / 3)] as const);
    for (const [f, tau] of shuffled) expect(tau).toBe(inOrder[f]);
  });
  it('has no time without a clock', () => {
    expect(trafficTauAt({ steps: [] }, 1)).toBeUndefined();
    expect(trafficTauAt({ steps: [{ duration: 5 }] }, 1)).toBeUndefined();
  });
});

describe('the time a layer reads', () => {
  it('is the clip time inside a clip, in Play and in the export alike', () => {
    setTrafficClock(trafficTauAt(clip, 9));
    expect(trafficTauNow({ clip: trafficClock(), hour: 3, sinceHour: 99, run: 1, still: false })).toBeCloseTo(58200, 6);
    setTrafficClock(null);
    expect(trafficClock()).toBeNull();
  });
  it('runs on from the page hour outside a clip, and stands under reduced motion', () => {
    expect(trafficTauNow({ clip: null, hour: 17, sinceHour: 12, run: 1, still: false })).toBe(61212);
    expect(trafficTauNow({ clip: null, hour: 17, sinceHour: 12, run: 0, still: false })).toBe(61200);
    expect(trafficTauNow({ clip: 58200, hour: 17, sinceHour: 12, run: 1, still: true })).toBe(61200);
  });
});

describe('what is drawn: the scenario, or the hourly model with its reason', () => {
  const win = { t0: 57600, t1: 64800 };
  it('the model when nothing else is asked', () => {
    expect(resolveTraffic('model', 'loaded', win, 60000)).toEqual({ drawn: 'model' });
    expect(resolveTraffic(undefined, 'none', null, 0)).toEqual({ drawn: 'model' });
  });
  it('the scenario only with its files in and the clock inside its window', () => {
    expect(resolveTraffic('sumo-pm', 'loaded', win, 57600)).toEqual({ drawn: 'sumo-pm' });
    expect(resolveTraffic('sumo-pm', 'loaded', win, 64800)).toEqual({ drawn: 'sumo-pm' });
  });
  it('otherwise the model, named with why: never a made-up scenario', () => {
    expect(resolveTraffic('sumo-pm', 'loading', null, 60000)).toEqual({ drawn: 'model', fallback: 'not loaded' });
    expect(resolveTraffic('sumo-pm', 'none', null, 60000)).toEqual({ drawn: 'model', fallback: 'not loaded' });
    expect(resolveTraffic('sumo-pm', 'failed', null, 60000)).toEqual({ drawn: 'model', fallback: 'load failed' });
    expect(resolveTraffic('sumo-pm', 'loaded', win, 57599.9)).toEqual({ drawn: 'model', fallback: 'outside the simulated window' });
    expect(resolveTraffic('sumo-base', 'loaded', { t0: 27000, t1: 34200 }, 60000)).toEqual({ drawn: 'model', fallback: 'outside the simulated window' });
  });
});

describe('the quality levels', () => {
  it('draw fewer vehicles at each level, all of them at 0 (an export)', () => {
    expect(keepShare(0)).toBe(1);
    for (let l = 1; l < KEEP_BY_LEVEL.length; l++) expect(keepShare(l)).toBeLessThan(keepShare(l - 1));
    expect(keepShare(9)).toBe(KEEP_BY_LEVEL[KEEP_BY_LEVEL.length - 1]);
    expect(keepShare(-1)).toBe(1);
  });
});

describe('the state the other layers read', () => {
  it('the hourly cars and ribbons stand down only while the scenario is really drawn', () => {
    const m = {};
    expect(scenarioCarsOn(m)).toBe(false);
    expect(hourlyBandsHidden(m)).toBe(false);
    const edges: [number, number][][] = [[[23.5, 46.76], [23.51, 46.76]]];
    setTrafficOn(m, { drawn: 'model', fallback: 'not loaded', asked: 'sumo-pm', cars: true, ribbons: true, rest: 'none' });
    expect(scenarioCarsOn(m)).toBe(false);
    expect(hourlyBandsHidden(m)).toBe(false);
    const v0 = trafficVersion(m);
    setTrafficOn(m, { drawn: 'sumo-pm', asked: 'sumo-pm', cars: true, ribbons: true, rest: 'none', edges });
    expect(trafficVersion(m)).toBeGreaterThan(v0);
    expect(scenarioCarsOn(m)).toBe(true);
    expect(hourlyBandsHidden(m)).toBe(true);
    expect(hourlyBandsCut(m)).toBeNull();
    setTrafficOn(m, { drawn: 'sumo-pm', asked: 'sumo-pm', cars: false, ribbons: true, rest: 'model', edges });
    expect(scenarioCarsOn(m)).toBe(false);
    expect(hourlyBandsHidden(m)).toBe(false);
    expect(hourlyBandsCut(m)).toBe(edges);
    const v1 = trafficVersion(m);
    setTrafficOn(m, { ...trafficOn(m)!, vehicles: 12, tau: 60000 });
    expect(trafficVersion(m)).toBe(v1);                      // a frame's figures do not rebuild anything
    setTrafficOn(m, null);
    expect(trafficOn(m)).toBeUndefined();
    expect(hourlyBandsCut(m)).toBeNull();
  });
});
