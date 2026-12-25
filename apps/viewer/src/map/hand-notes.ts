//  (after paper notebooks): the story's notes written by hand on the map, the map as a journal. A
// tilted line in Caveat (public/fonts/caveat, OFL) in the theme's ink on a paper halo, a dot where it points; no box.
import type { Map as MLMap } from 'maplibre-gl';
import type { Theme } from '../core/types';
import { WATER_FONT_FACES } from './streets';

export function setHandNotes(m: MLMap, source: string, theme: Theme) {
  if (!m.getSource(source)) return;
  if (typeof m.setFontFaces === 'function') m.setFontFaces(WATER_FONT_FACES);
  const ink = theme.ui?.['text-primary'] ?? theme.palette.ink;
  const accent = theme.ui?.['accent-graphic'] ?? theme.palette.accent;
  if (!m.getLayer('fx:story-note')) {
    m.addLayer({ id: 'fx:story-note-dot', type: 'circle', source, filter: ['==', ['get', 'kind'], 'note'],
      paint: { 'circle-radius': 2.5, 'circle-color': accent, 'circle-stroke-color': theme.palette.bg, 'circle-stroke-width': 1 } });
    m.addLayer({ id: 'fx:story-note', type: 'symbol', source, filter: ['==', ['get', 'kind'], 'note'],
      layout: { 'text-field': ['format', ['get', 'label'], {}, '\n', {}, ['get', 'value'], { 'font-scale': 0.85 }] as never,
        'text-font': ['Caveat Medium', 'Noto Sans Regular'], 'text-size': ['interpolate', ['linear'], ['zoom'], 12, 15, 16, 21],
        'text-anchor': 'bottom-left', 'text-offset': [0.4, -0.3], 'text-rotate': -4, 'text-max-width': 14, 'text-line-height': 1.05,
        'text-allow-overlap': true, 'text-ignore-placement': true },
      paint: { 'text-color': ink, 'text-halo-color': theme.palette.bg, 'text-halo-width': 1.6, 'text-halo-blur': 0.6 } });
  } else {
    m.setPaintProperty('fx:story-note', 'text-color', ink);
    m.setPaintProperty('fx:story-note', 'text-halo-color', theme.palette.bg);
    m.setPaintProperty('fx:story-note-dot', 'circle-color', accent);
  }
}
