import { type Windows } from './chosen-edges';
import { type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';
import { kelvinToHex } from '../../core/light';

/** The lit windows' colour temperatures: a kelvin range when the theme sets one, the theme's colours otherwise. */
export function windowKelvin(layer: Windows, theme: Theme) {
  const w = fxOf(theme).windows;
  if (!w.kelvinWarm && !w.kelvinCool && !fxOf(theme).lightColor) return;
  layer.setWindowColors(fxOf(theme).lightColor || (w.kelvinWarm ? kelvinToHex(w.kelvinWarm) : theme.ui?.sun ?? '#ffd166'), fxOf(theme).lightColor || (w.kelvinCool ? kelvinToHex(w.kelvinCool) : theme.ui?.['accent-secondary'] ?? '#b4c3f3'));
}

/** The lit windows: as the theme says, or switched by a story. */
export const windowsOn = (theme: Theme) => { const w = fxOf(theme).windowLights; return w === 'on' || (w !== 'off' && (theme.effects ?? []).includes('windows')); };
