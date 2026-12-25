// A story that names a theme this build does not carry is shown in the fallback theme with one console warning,
// instead of "Unknown theme" stopping the app.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Theme } from './types';
import { FALLBACK_THEME, fillThemes, resolveTheme, themeAsShown, themeIds } from './config';

// the test setup may already have filled the real themes (civic among them); only the fixtures this file needs are added
const base = { id: 'civic', mode: 'light', palette: { bg: '#ffffff', ink: '#000000', accent: '#c00000', ramp: ['#eeeeee'] } };
fillThemes({ ...(themeIds.includes('civic') ? {} : { civic: base as Partial<Theme> & { id: string } }), 'test-public': { id: 'test-public', extends: 'civic', palette: { bg: '#f6f6f4' } } as never, 'test-orphan': { id: 'test-orphan', extends: 'test-private-parent', palette: { accent: '#00aa00' } } as never }, {});

describe('a theme the build does not carry', () => {
  afterEach(() => vi.restoreAllMocks());
  it('falls back to civic with one console warning per id, the app keeps going', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(FALLBACK_THEME).toBe('civic');
    expect(resolveTheme('test-private-a')).toEqual(resolveTheme('civic'));
    expect(themeAsShown('test-private-b').palette.bg).toBe(resolveTheme('civic').palette.bg);
    resolveTheme('test-private-a');
    expect(warn.mock.calls.map((c) => String(c[0]))).toEqual([
      'theme "test-private-a" is not in this build: shown as "civic"',
      'theme "test-private-b" is not in this build: shown as "civic"',
    ]);
  });
  it('a public theme is resolved as before, and a theme whose parent is missing keeps its own values', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(resolveTheme('test-public').palette.bg).toBe('#f6f6f4');
    expect(resolveTheme('test-orphan').palette.accent).toBe('#00aa00');
  });
});
