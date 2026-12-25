// The "Maximum realism" themes: the New York facades themes with the closest level of
// detail (fx.detail 'max', fx.realismMax) switched on; the ground wet only after the hour's real rain, unless the
// after-rain preset is asked.
import { describe, expect, it } from 'vitest';
import { resolveTheme, themeAsShown } from './config';
import { fxOf } from './fx';
import { groundWetness } from './realism-max';

describe('the themes (themes/realism-max and its night)', () => {
  it('sit over the New York facades themes and turn the level on through the one switch', () => {
    const t = resolveTheme('realism-max'), fx = fxOf(t);
    expect(t.extends).toBe('realism-facades'); expect(t.mode).toBe('light');
    expect(fx.detail).toBe('max');
    expect(fx.realismMax).toEqual({ enabled: true, relief: 1, plaster: 0.6, splash: 0.6, streaks: 0.7, wetness: 0.75, wetSource: 'real', tar: 1, oil: 1, gum: 0.35 });
    expect(fx.facadeShader.enabled && fx.realFacade.enabled && fx.streetSurface.enabled && fx.streetLamps.enabled).toBe(true);
    const n = resolveTheme('realism-max-noapte'), nfx = fxOf(n);
    expect(n.extends).toBe('realism-facades-noapte'); expect(n.mode).toBe('dark');
    expect(nfx.realismMax.enabled).toBe(true); expect(nfx.realismMax.wetSource).toBe('real');
  });
  it('the ground is wet only after the hour\'s real rain, unless the after-rain preset is asked; the golden preset is the parent\'s', () => {
    const day = fxOf(resolveTheme('realism-max')).realismMax;
    expect(groundWetness(day, null)).toBe(0); expect(groundWetness(day, { wet: false, rainMm: 0 })).toBe(0);
    expect(groundWetness(day, { wet: true, rainMm: 2 })).toBe(0.75);
    const rain = fxOf(themeAsShown('realism-max', 'after-rain'));
    expect(rain.realismMax.enabled).toBe(true); expect(rain.realismMax.wetSource).toBe('manual'); expect(groundWetness(rain.realismMax, null)).toBe(0.75);
    expect(fxOf(themeAsShown('realism-max', 'golden')).grade.lut).toBe('film-golden');
    expect(fxOf(themeAsShown('realism-max', 'golden')).realismMax.enabled).toBe(true);
  });
  it('no other theme turns the level on, and a step can: fx.detail max over any realism theme', () => {
    for (const id of ['realism-facades', 'realism-facades-noapte', 'realism-detail', 'realism-today', 'civic']) expect(fxOf(resolveTheme(id)).realismMax.enabled).toBe(false);
    const step = fxOf({ ...resolveTheme('realism-detail'), fx: { ...resolveTheme('realism-detail').fx, detail: 'max' } } as never);
    expect(step.realismMax.enabled).toBe(true);
  });
});
