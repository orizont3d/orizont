// Finish F8: labels readable over any fill: every text layer gets a halo in the theme's ground
// colour (light on a light map, dark on a dark one) at least `minWidth` px wide, slightly blurred, where its own halo is
// thinner or missing; wider halos a layer already chose are kept. Loaded on demand (fx.labelHalo).
import type { Map as MLMap } from 'maplibre-gl';
import { fxOf } from '../core/fx';
import type { Theme } from '../core/types';

/** The halo a label gets: null when its own (a number) is already at least as wide. */
export function haloFor(own: unknown, minWidth: number): number | null {
  return typeof own === 'number' && own >= minWidth ? null : minWidth;
}

export function setLabelHalo(m: MLMap, theme: Theme) {
  const look = fxOf(theme).labelHalo;
  if (!look.enabled) return;
  const color = theme.mode === 'dark' ? 'rgba(6, 12, 18, 0.85)' : theme.palette.bg;
  for (const l of m.getStyle().layers) {
    if (l.type !== 'symbol' || !l.layout || !('text-field' in l.layout)) continue;
    const width = haloFor(m.getPaintProperty(l.id, 'text-halo-width'), look.minWidth);
    if (width === null) continue;
    m.setPaintProperty(l.id, 'text-halo-width', width);
    m.setPaintProperty(l.id, 'text-halo-color', color);
    m.setPaintProperty(l.id, 'text-halo-blur', 0.5);
  }
}
