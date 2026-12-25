// The first stars by the Sun's depth, a pure function of the clock; off unless a look asks.
import { describe, expect, it } from 'vitest';
import { STARS, starsShare } from './night-stars';
import { fxOf } from './fx';
import { resolveTheme, themeAsShown } from './config';

describe('the night stars (fx.stars)', () => {
  it('are off by default and on in the realism night theme and the golden preset', () => {
    expect(STARS.enabled).toBe(false);
    expect(fxOf(resolveTheme('civic')).stars.enabled).toBe(false);
    expect(fxOf(resolveTheme('realism-today')).stars.enabled).toBe(false);
    expect(fxOf(resolveTheme('realism-today-noapte')).stars.enabled).toBe(true);
    expect(fxOf(themeAsShown('realism-today', 'golden')).stars.enabled).toBe(true);
  });
  it('come out as the Sun sinks: none above `from`, all under `full`, smooth between, the same for the same altitude', () => {
    expect(starsShare(10)).toBe(0);
    expect(starsShare(-4)).toBe(0);
    expect(starsShare(-8)).toBeCloseTo(0.5);
    expect(starsShare(-12)).toBe(1);
    expect(starsShare(-30)).toBe(1);
    expect(starsShare(-6)).toBeGreaterThan(0);
    expect(starsShare(-6)).toBeLessThan(starsShare(-10));
    expect(starsShare(-7.3)).toBe(starsShare(-7.3));
    // a look with from under full is still monotonic (a step at from)
    expect(starsShare(-5, { from: -4, full: -4 })).toBe(1);
    expect(starsShare(-3, { from: -4, full: -4 })).toBe(0);
  });
  it('the lamps\' mirror is off in the water look unless the night theme asks', () => {
    expect(fxOf(resolveTheme('civic')).waterMirror.lamps).toBeUndefined();
    expect(fxOf(resolveTheme('realism-today-noapte')).waterMirror.lamps).toBe(true);
  });
});
