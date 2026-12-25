// The basemap's names in classes, for oblique views where everything else is the same size: the hills and peaks
// (mountain_peak) in a small brown italic with their height, the neighbourhoods (place: suburb, neighbourhood,
// quarter) in spaced capitals of a quiet grey, the city and towns larger and bolder. Water names keep their own style
// (streets.ts styleWaterNames). Applied only while fx.labels.hierarchy is on; a style reload undoes it.
import type { Map as MLMap } from 'maplibre-gl';
import type { Theme } from '../core/types';
import { mix } from './atmosphere';

export function styleLabelClasses(m: MLMap, theme: Theme) {
  const dark = theme.mode === 'dark';
  const hill = dark ? '#d8b98a' : '#7a5230';
  const quiet = mix([theme.palette.ink, theme.palette.bg], [0.62, 0.38]);
  for (const l of m.getStyle().layers) {
    if (l.type !== 'symbol' || !('source-layer' in l)) continue;
    const sl = String(l['source-layer']);
    if (sl === 'mountain_peak') {
      m.setLayoutProperty(l.id, 'text-font', ['Noto Sans Italic']);
      m.setLayoutProperty(l.id, 'text-size', 11);
      m.setPaintProperty(l.id, 'text-color', hill);
      m.setPaintProperty(l.id, 'text-halo-color', theme.palette.bg);
    } else if (sl === 'place') {
      m.setLayoutProperty(l.id, 'text-transform', ['match', ['get', 'class'], ['suburb', 'neighbourhood', 'quarter'], 'uppercase', 'none'] as never);
      m.setLayoutProperty(l.id, 'text-letter-spacing', ['match', ['get', 'class'], ['suburb', 'neighbourhood', 'quarter'], 0.18, 0.02] as never);
      m.setLayoutProperty(l.id, 'text-size', ['match', ['get', 'class'], 'city', 18, 'town', 15, ['suburb', 'neighbourhood', 'quarter'], 10.5, 12] as never);
      m.setPaintProperty(l.id, 'text-color', ['match', ['get', 'class'], ['suburb', 'neighbourhood', 'quarter'], quiet, theme.palette.ink] as never);
    }
  }
}
