// The hot air balloons (fx.balloons): off by default, the flight as a pure function of the time, the budget of
// instances, reduced motion, the shape, the keyboard's texts, the registry.
import { describe, expect, it } from 'vitest';
import { BALLOONS, BALLOON_PAIRS, STILL_SECONDS, balloonAt, balloonColors, balloonTexts, envelopeProfile, flightSeconds, liveBalloons, pruneBalloons, releasePlaces, type Balloon } from './balloons';
import { fxDefaults, fxOf, getPath } from './fx';
import { FX_FAMILIES } from './fx-families';
import { resolveTheme, themeIds } from './config';
import { balloonGeometry } from '../three/balloons-layer';

const one: Balloon = { x: 10, y: 20, z0: 340, t0: 5, seed: 0.3 };
const on = { ...BALLOONS, enabled: true };

describe('off unless a look asks for it', () => {
  it('defaults to off and releases nothing by itself', () => {
    expect(fxDefaults().balloons.enabled).toBe(false); expect(fxDefaults().balloons.release).toBe(0);
    expect(themeIds.length).toBeGreaterThan(10);
    for (const id of themeIds) expect(fxOf(resolveTheme(id)).balloons.enabled, id).toBe(false);
  });
  it('is in the registry once, every path with a default, the switch first', () => {
    const fams = FX_FAMILIES.filter((f) => f.id === 'balloons');
    expect(fams.length).toBe(1);
    const d = { fx: fxDefaults() };
    for (const p of fams[0].params) expect(getPath(d, p.path), p.path).not.toBeUndefined();
    expect(fams[0].params[0].path).toBe('fx.balloons.enabled');
  });
});

describe('the flight', () => {
  it('has not started before its launch and is over at the ceiling', () => {
    expect(balloonAt(one, 4.9, on, false)).toBeNull();
    expect(balloonAt(one, 5 + flightSeconds(on) + 0.01, on, false)).toBeNull();
    expect(balloonAt(one, 5 + flightSeconds(on) - 0.5, on, false)).not.toBeNull();
  });
  it('lifts off from its place without a jump, then climbs at the look\'s rate', () => {
    const s0 = balloonAt(one, 5, on, false)!;
    expect(s0.z).toBe(340); expect(s0.x).toBeCloseTo(10); expect(s0.scale).toBeCloseTo(0.25); expect(s0.alpha).toBe(1);
    const a = balloonAt(one, 15, on, false)!, b2 = balloonAt(one, 16, on, false)!;
    expect(b2.z - a.z).toBeCloseTo(on.rise); expect(a.scale).toBe(1);
    // No step where the easing ends (two seconds in).
    expect(balloonAt(one, 7.001, on, false)!.z - balloonAt(one, 6.999, on, false)!.z).toBeLessThan(0.01);
  });
  it('drifts no further than the sway and fades out by the ceiling', () => {
    for (let t = 5; t < 5 + flightSeconds(on); t += 1.3) {
      const s = balloonAt(one, t, on, false)!;
      expect(Math.abs(s.x - 10)).toBeLessThanOrEqual(on.sway + 1e-9); expect(Math.abs(s.y - 20)).toBeLessThanOrEqual(on.sway);
      expect(s.alpha).toBeGreaterThanOrEqual(0); expect(s.alpha).toBeLessThanOrEqual(1);
    }
    expect(balloonAt(one, 5 + flightSeconds(on) - 0.2, on, false)!.alpha).toBeLessThan(0.05);
  });
  it('is the same at the same time (an export draws every frame from its own time)', () => {
    expect(balloonAt(one, 33.3, on, false)).toEqual(balloonAt(one, 33.3, on, false));
  });
});

describe('reduced motion', () => {
  it('stands over its place, whole, without rising or drifting, then is gone', () => {
    const a = balloonAt(one, 5, on, true)!, b2 = balloonAt(one, 5 + STILL_SECONDS - 0.1, on, true)!;
    expect(a).toEqual(b2);
    expect(a.x).toBe(10); expect(a.y).toBe(20); expect(a.z).toBe(340 + on.size * 1.5); expect(a.scale).toBe(1); expect(a.alpha).toBe(1);
    expect(balloonAt(one, 5 + STILL_SECONDS + 0.1, on, true)).toBeNull();
  });
  it('releases all at once instead of one after another', () => {
    expect(new Set(releasePlaces(6, 300, 10, true).map((p) => p.t0)).size).toBe(1);
    expect(new Set(releasePlaces(6, 300, 10, false).map((p) => p.t0)).size).toBe(6);
  });
});

describe('the number of instances', () => {
  const many: Balloon[] = Array.from({ length: 500 }, (_, i) => ({ x: i, y: 0, z0: 0, t0: i * 0.01, seed: (i % 10) / 10 }));
  it('never passes the budget, and keeps the newest', () => {
    const live = liveBalloons(many, 6, on, false);
    expect(live.length).toBe(on.max);
    expect(live[live.length - 1].b).toBe(many[499]);
    expect(liveBalloons(many, 6, { ...on, max: 0 }, false).length).toBe(0);
  });
  it('forgets the flights that are over, so the list does not grow', () => {
    expect(pruneBalloons(many, 6, on, false).length).toBe(on.max);
    expect(pruneBalloons(many, 5 + flightSeconds(on) + 10, on, false).length).toBe(0);
    expect(pruneBalloons(many, 5 + STILL_SECONDS + 1, on, true).length).toBe(0);
  });
  it('a release is the count asked for, inside its radius, the same every time', () => {
    const a = releasePlaces(12, 350, 0, false);
    expect(a.length).toBe(12); expect(a).toEqual(releasePlaces(12, 350, 0, false));
    for (const p of a) expect(Math.hypot(p.x, p.y)).toBeLessThanOrEqual(350);
    expect(releasePlaces(0, 350, 0, false)).toEqual([]);
  });
});

describe('the shape', () => {
  it('is a teardrop: an open mouth, widest above the middle, closed at the crown', () => {
    const p = envelopeProfile(24);
    expect(p.length).toBe(25); expect(p[0]).toEqual([0.07, 0]); expect(p[24]).toEqual([0, 1]);
    const widest = p.reduce((a, q) => (q[0] > a[0] ? q : a));
    expect(widest[0]).toBeCloseTo(0.42, 1); expect(widest[1]).toBeGreaterThan(0.5); expect(widest[1]).toBeLessThan(0.85);
    for (const [r, h] of p) { expect(r).toBeGreaterThanOrEqual(0); expect(r).toBeLessThanOrEqual(0.42); expect(h).toBeGreaterThanOrEqual(0); expect(h).toBeLessThanOrEqual(1); }
  });
  it('is one small procedural geometry: the envelope and the basket, no model file', () => {
    const g = balloonGeometry();
    const part = g.getAttribute('aPart'), n = g.getAttribute('position').count;
    expect(part.count).toBe(n); expect(n).toBeLessThan(4000);
    let basket = 0; for (let i = 0; i < n; i++) if (part.getX(i) > 0.5) basket++;
    expect(basket).toBe(36);
    g.computeBoundingBox();
    expect(g.boundingBox!.max.z).toBeCloseTo(1); expect(g.boundingBox!.min.z).toBeLessThan(-0.1);
  });
  it('takes its stripes from the look, or a fixed pair by the balloon', () => {
    expect(balloonColors(0.99, BALLOONS)).toEqual(BALLOON_PAIRS[BALLOON_PAIRS.length - 1]);
    expect(balloonColors(0, BALLOONS)).toEqual(BALLOON_PAIRS[0]);
    expect(balloonColors(0.5, { colorA: '#112233', colorB: '' })[0]).toBe('#112233');
  });
});

describe('the keyboard\'s way', () => {
  it('names the button and what it says in both languages, in plain punctuation', () => {
    for (const lang of ['ro', 'en'] as const) {
      const t = balloonTexts(lang);
      for (const s of [t.button, t.hint, t.said(3)]) { expect(s.length).toBeGreaterThan(5); expect(/[\u2013\u2014]/.test(s)).toBe(false); }
      expect(t.said(3)).toContain('3');
    }
    expect(balloonTexts('en').hint).toContain('center');
  });
});
