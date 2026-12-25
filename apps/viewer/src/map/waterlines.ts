// Waterlining on the map: the place's lines just above the basemap's water, under every road and label; in a
// colour between the theme's ink and its water when none is set. Off: gone.
import type { Map as MLMap, LayerSpecification } from 'maplibre-gl';
import type { Place, Theme } from '../core/types';
import { fxOf } from '../core/fx';
import { mix } from './atmosphere';
import { WATERLINE_BANDS, waterlineLayers } from '../core/waterlines';
import { addSource } from './style-layers';

export function setWaterlines(m: MLMap, place: Place, theme: Theme) {
  for (const [band] of WATERLINE_BANDS) if (m.getLayer(`fx:waterlines-${band}`)) m.removeLayer(`fx:waterlines-${band}`);
  const look = fxOf(theme).water.lines;
  if (!look.enabled || !place.sources.waterlines) return;
  addSource(m, place, 'waterlines');
  const layers = m.getStyle().layers;
  const water = layers.findIndex((l) => l.id === 'water');
  const before = water >= 0 ? layers[water + 1]?.id : undefined;
  const color = look.color || mix([theme.palette.ink, theme.mode === 'dark' ? '#8fd3f4' : '#2a6f97'], [0.55, 0.45]);
  for (const spec of waterlineLayers(look, `${place.id}/waterlines`, color)) m.addLayer(spec as LayerSpecification, before);
}
