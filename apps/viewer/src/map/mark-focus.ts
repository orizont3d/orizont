// The callout whose number is lit (core/marks.ts) gets a ring in the accent; none when no number is lit.
import type { Map as MLMap } from 'maplibre-gl';

export function showMark(m: MLMap, n: number | null, accent: string) {
  const callout = m.getLayer('fx:story-callout');
  if (!callout) return;
  if (!m.getLayer('fx:story-mark')) m.addLayer({ id: 'fx:story-mark', type: 'circle', source: callout.source, filter: ['==', ['get', 'n'], -1],
    paint: { 'circle-radius': 11, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-width': 2.5, 'circle-stroke-color': accent } }, 'fx:story-callout-pin');
  m.setPaintProperty('fx:story-mark', 'circle-stroke-color', accent);
  m.setFilter('fx:story-mark', ['==', ['get', 'n'], n ?? -1]);
}
