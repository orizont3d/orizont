// Finish F7: a halo along the water's edge: two blurred lines on the basemap's water outlines, darker than the
// water on a light map and lighter on a dark one, so rivers and lakes read with a soft shore. Off unless
// fx.shoreHalo is on. Loaded on demand.
import type { Map as MLMap } from 'maplibre-gl';
import { fxOf } from '../core/fx';
import type { Theme } from '../core/types';
import { vectorSource } from './streets';

const IDS = ['fx:shore-halo-wide', 'fx:shore-halo'];

/** The halo's colour: a deep blue on a light map, a pale blue on a dark one (or the tuned colour). */
export const shoreColour = (theme: Theme) => fxOf(theme).shoreHalo.color || (theme.mode === 'dark' ? '#a9d6ff' : '#2b5f84');

export function setShoreHalo(m: MLMap, theme: Theme, before?: string) {
  const look = fxOf(theme).shoreHalo;
  const src = vectorSource(m);
  if (!look.enabled || !src) { for (const id of IDS) if (m.getLayer(id)) m.removeLayer(id); return; }
  const color = shoreColour(theme);
  const layers = [
    { id: IDS[0], width: [10, 3, 15, 12], blur: [10, 3, 15, 10], opacity: 0.18 * look.strength },
    { id: IDS[1], width: [10, 0.8, 15, 2.5], blur: [10, 0.6, 15, 2], opacity: 0.45 * look.strength },
  ];
  for (const l of layers) {
    const paint = {
      'line-color': color,
      'line-width': ['interpolate', ['linear'], ['zoom'], l.width[0], l.width[1], l.width[2], l.width[3]] as never,
      'line-blur': ['interpolate', ['linear'], ['zoom'], l.blur[0], l.blur[1], l.blur[2], l.blur[3]] as never,
      'line-opacity': l.opacity,
    };
    if (m.getLayer(l.id)) { for (const [k, v] of Object.entries(paint)) m.setPaintProperty(l.id, k as never, v as never); continue; }
    m.addLayer({ id: l.id, type: 'line', source: src, 'source-layer': 'water', layout: { 'line-join': 'round' }, paint }, before);
  }
}
