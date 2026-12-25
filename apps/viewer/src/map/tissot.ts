// Tissot's indicatrices over the web map: a discreet grid of ring pairs from core/tissot-grid.ts, in the theme's
// neutral ink (never a data color), the middle pair labeled with the areal scale factors. Static: no animation,
// placed once. Loaded only when fx.tissot is on.
import type { GeoJSONSource, Map as MLMap } from 'maplibre-gl';
import { fxOf } from '../core/fx';
import { tissotGrid, tissotLabelPx } from '../core/tissot-grid';
import type { Place, Theme } from '../core/types';

const SRC = 'fx:tissot', FILL = 'fx:tissot-fill', RINGS = 'fx:tissot-rings', LABELS = 'fx:tissot-labels';

export function setTissot(m: MLMap, place: Place, theme: Theme) {
  const look = fxOf(theme).tissot;
  if (!look.enabled) {
    for (const id of [LABELS, RINGS, FILL]) if (m.getLayer(id)) m.removeLayer(id);
    if (m.getSource(SRC)) m.removeSource(SRC);
    return;
  }
  const lang = typeof document !== 'undefined' && document.documentElement.lang === 'ro' ? 'ro' : 'en';
  const data = tissotGrid({ center: place.center, radiusKm: look.radiusKm, spacingKm: look.spacingKm, reach: Math.round(look.reach), lang,
    compare: look.compareName ? { name: look.compareName, lat: look.compareLat } : null });
  const src = m.getSource(SRC) as GeoJSONSource | undefined;
  if (src) src.setData(data as never); else m.addSource(SRC, { type: 'geojson', data: data as never });
  // The format rules' floor for map labels (16 px at 1080 on the short side), from the frame the map draws in.
  const cv = m.getCanvas(), size = tissotLabelPx(cv.clientWidth || cv.width, cv.clientHeight || cv.height);
  const ink = theme.palette.ink, here = ['case', ['get', 'here'], 1, 0.55] as never;
  // Over the map's own labels, so the pair reads on any theme; the fill only inside the true-size (equal-area) ring.
  if (!m.getLayer(FILL)) m.addLayer({ id: FILL, type: 'fill', source: SRC, filter: ['==', ['get', 'ring'], 'equal'], paint: { 'fill-color': ink } });
  if (!m.getLayer(RINGS)) m.addLayer({ id: RINGS, type: 'line', source: SRC, filter: ['has', 'ring'], paint: { 'line-color': ink, 'line-width': ['case', ['get', 'here'], 1.6, 1] } });
  if (!m.getLayer(LABELS)) m.addLayer({ id: LABELS, type: 'symbol', source: SRC, filter: ['has', 'label'],
    layout: { 'text-field': ['get', 't'], 'text-font': theme.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': size, 'text-line-height': 1.15,
      'text-anchor': ['match', ['get', 'label'], 'web', 'bottom', 'compare', 'top', 'center'], 'text-offset': ['match', ['get', 'label'], 'web', ['literal', [0, -0.5]], 'compare', ['literal', [0, 0.5]], ['literal', [0, 0]]],
      'text-allow-overlap': true, 'text-ignore-placement': true, 'text-pitch-alignment': 'viewport' },
    paint: { 'text-color': ink, 'text-halo-color': theme.palette.bg, 'text-halo-width': 1.6 } });
  m.setPaintProperty(FILL, 'fill-color', ink); m.setPaintProperty(FILL, 'fill-opacity', ['*', 0.14 * look.opacity, here]);
  m.setPaintProperty(RINGS, 'line-color', ink); m.setPaintProperty(RINGS, 'line-opacity', ['*', look.opacity, here]);
  m.setLayoutProperty(LABELS, 'text-size', size);
  m.setPaintProperty(LABELS, 'text-color', ink); m.setPaintProperty(LABELS, 'text-halo-color', theme.palette.bg);
}
