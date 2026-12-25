import { describe, expect, it } from 'vitest';
import { reliefScale, runScale } from './time-scale';

describe('the clip scales', () => {
  const schedule = [{ epoch: 1975, start: -Infinity, length: 0 }, { epoch: 1990, start: 1, length: 5 }, { epoch: 2020, start: 6, length: 5 }];
  it('one second of the run in years, only while it runs', () => {
    expect(runScale(schedule, { seconds: 10, from: 1975 }, 0.5, 'en')).toBeNull();
    // The wave running now, its own years over its own seconds (15 in 5 s, then 30 in 5 s).
    expect(runScale(schedule, { seconds: 10, from: 1975 }, 3, 'en')).toBe('1 s ≈ 3 years');
    expect(runScale(schedule, { seconds: 10, from: 1975 }, 3, 'ro')).toBe('1 s ≈ 3 ani');
    expect(runScale(schedule, { seconds: 10, from: 1975 }, 8, 'en')).toBe('1 s ≈ 6 years');
    expect(runScale(schedule, { seconds: 10, from: 1975 }, 12, 'en')).toBeNull();
    expect(runScale(schedule, { seconds: 0, from: 1975 }, 3, 'en')).toBeNull();
  });
  it('the relief exaggeration, none at 1', () => {
    expect(reliefScale(1.5, 'en')).toBe('relief ×1.5');
    expect(reliefScale(1.3, 'ro')).toBe('relief ×1,3');
    expect(reliefScale(1, 'en')).toBeNull();
    expect(reliefScale(undefined, 'en')).toBeNull();
  });
});

describe('the density relief scale on screen', () => {
  it('says what 100 m of height is, to 10 places per km²', async () => {
    const { densityScale } = await import('./time-scale');
    expect(densityScale(1239, 900, 'en')).toBe('100 m ≈ 140 places / km²');
    expect(densityScale(1239, 900, 'ro')).toBe('100 m ≈ 140 locuri / km²');
    expect(densityScale(undefined, 900, 'en')).toBeNull();
  });
});
