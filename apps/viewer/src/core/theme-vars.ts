// The theme's tokens as CSS variables: the UI reads only these. A value is set, null removes the variable (the
// stylesheet's own comes back), a variable left out is not touched (the UI and mono faces stay until a theme names
// its own, as before).
import type { Theme } from './types';

export function themeVars(theme: Pick<Theme, 'palette' | 'ui' | 'fonts' | 'panel'> & { mode?: Theme['mode'] }): Record<string, string | null> {
  const v: Record<string, string | null> = { '--bg': theme.palette.bg, '--ink': theme.palette.ink, '--accent': theme.palette.accent };
  // The second accent, the original globe's orange (its --hud-warn, #ff6a00), only for the interface's
  // states: chosen, live / now, progress, warnings (gold stays for data). Darker on the light themes; both AA.
  v['--accent-warm'] = theme.mode === 'light' ? '#b34700' : '#ff6a00';
  // The brand palette: cyan the accent on the dark themes, teal on the light ones, ink
  // the dark text; the warm orange above for states. The themes' UI accents take these (themes/*.json).
  v['--brand-cyan'] = '#43d9cd'; v['--brand-teal'] = '#0b6370'; v['--brand-ink'] = '#0e2230';
  v['--brand-symbol'] = theme.mode === 'light' ? '#0b6370' : '#43d9cd';
  // The tokens only some themes name go with the theme that named them (the stylesheet's own back).
  for (const k of ['wave-p', 'wave-s', 'quake-today', 'quake-magnitude', 'quake-chart', 'quake-chart-today', 'distance-band', 'red-glow', 'red-glow-faint', 'label-soft', 'label-name', 'label-detail', 'label-stroke']) v[`--${k}`] = null;
  for (const [k, x] of Object.entries(theme.ui ?? {})) v[`--${k}`] = x;
  if (theme.fonts?.ui) v['--font-ui'] = theme.fonts.ui;
  if (theme.fonts?.mono) v['--font-mono'] = theme.fonts.mono;
  // The titles' face; without one they take the UI's.
  v['--font-display'] = theme.fonts?.display || null;
  // The panels' look; each value missing = the stylesheet's own.
  const panel = theme.panel ?? {};
  v['--panel-radius'] = panel.radius !== undefined ? `${panel.radius}px` : null;
  v['--panel-shadow'] = panel.shadow || null;
  v['--panel-backdrop'] = panel.blur ? `blur(${panel.blur}px)` : null;
  return v;
}
