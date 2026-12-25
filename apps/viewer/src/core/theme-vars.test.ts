// The theme's CSS variables: set from the tokens, removed when a theme does not name them (fonts.display, panel.*).
import { describe, expect, it } from 'vitest';
import { themeVars } from './theme-vars';

const palette = { bg: '#000', ink: '#fff', accent: '#f00', ramp: [] as string[] };

describe('themeVars', () => {
  it('sets the palette, the ui tokens and the faces a theme names', () => {
    const v = themeVars({ palette, ui: { 'text-primary': '#eee' }, fonts: { ui: 'Inter', display: 'Fraunces' } });
    expect(v['--bg']).toBe('#000'); expect(v['--text-primary']).toBe('#eee');
    expect(v['--font-ui']).toBe('Inter'); expect(v['--font-display']).toBe('Fraunces');
    expect('--font-mono' in v).toBe(false);
  });
  it('removes the display face and the panel values a theme leaves out', () => {
    const v = themeVars({ palette });
    expect(v['--font-display']).toBeNull(); expect(v['--panel-radius']).toBeNull(); expect(v['--panel-backdrop']).toBeNull();
  });
  it('turns the panel tokens into CSS', () => {
    const v = themeVars({ palette, panel: { radius: 10, blur: 6, shadow: '0 1px 2px #000' } });
    expect(v['--panel-radius']).toBe('10px'); expect(v['--panel-backdrop']).toBe('blur(6px)'); expect(v['--panel-shadow']).toBe('0 1px 2px #000');
  });
});
