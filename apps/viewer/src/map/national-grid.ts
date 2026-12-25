// The national grid, Stereo70 (EPSG:3844), over the web map: its kilometre lines as the pipeline computed them
// with PROJ (pipeline/sources/grid_stereo70.py), curved and turned a little from north here, named as the cadastre
// names them (X northwards, Y eastwards). Loaded only when fx.nationalGrid is on and the place has the grid.
import type { Map as MLMap } from 'maplibre-gl';
import { dataUrl } from '@orizont3d/data/data';
import { fxOf } from '../core/fx';
import type { Place, Theme } from '../core/types';

const SRC = 'fx:stereo70', LINES = 'fx:stereo70-lines', LABELS = 'fx:stereo70-labels';

export function setNationalGrid(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = fxOf(theme).nationalGrid;
  for (const id of [LABELS, LINES]) if (m.getLayer(id)) m.removeLayer(id);
  if (m.getSource(SRC)) m.removeSource(SRC);
  const src = place.sources.stereo70;
  if (!look.enabled || !src) return;
  const ink = look.color || (theme.ui?.['accent-secondary'] ?? theme.palette.ink);
  m.addSource(SRC, { type: 'geojson', data: dataUrl(src.url) });
  m.addLayer({ id: LINES, type: 'line', source: SRC, paint: { 'line-color': ink, 'line-opacity': look.opacity, 'line-width': look.width > 0 ? look.width : ['interpolate', ['linear'], ['zoom'], 11, 0.4, 15, 1] } }, before);
  if (look.labels === false) return;
  m.addLayer({ id: LABELS, type: 'symbol', source: SRC, minzoom: 11.5,
    layout: { 'symbol-placement': 'line', 'symbol-spacing': 420, 'text-field': ['concat', ['upcase', ['get', 'axis']], ' ', ['to-string', ['get', 'km']], ' km'],
      'text-font': theme.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 10, 'text-letter-spacing': 0.06, 'text-pitch-alignment': 'viewport' },
    paint: { 'text-color': ink, 'text-halo-color': theme.palette.bg, 'text-halo-width': 1.4 } }, before);
}
