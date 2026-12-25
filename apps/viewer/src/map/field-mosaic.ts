// The warm terrain: the fields and meadows of the basemap (OpenMapTiles landcover: farmland, meadow, grassland) as a
// mosaic of parcels, each its own tone from a short warm list picked by the parcel's id, with a thin paper-coloured
// edge between them; over the background, under the roads. Loaded only when fx.fieldMosaic is on.
import type { Map as MLMap } from 'maplibre-gl';
import { fxOf } from '../core/fx';
import type { Theme } from '../core/types';
import { vectorSource } from './streets';

const FILL = 'fx:field-mosaic', EDGE = 'fx:field-mosaic-edge';

export function setFieldMosaic(m: MLMap, theme: Theme) {
  const look = fxOf(theme).fieldMosaic;
  for (const id of [EDGE, FILL]) if (m.getLayer(id)) m.removeLayer(id);
  const source = vectorSource(m);
  if (!look.enabled || !source || !look.colors.length) return;
  const filter = ['any', ['==', ['get', 'class'], 'farmland'], ['in', ['get', 'subclass'], ['literal', ['meadow', 'grassland']]]] as never;
  const tone = ['match', ['%', ['coalesce', ['id'], 0], look.colors.length], ...look.colors.flatMap((c, i) => [i, c]).slice(0, -2), look.colors[look.colors.length - 1]] as never;
  const before = m.getStyle().layers.find((l) => l.type === 'line')?.id;
  m.addLayer({ id: FILL, type: 'fill', source, 'source-layer': 'landcover', filter, paint: { 'fill-color': tone, 'fill-opacity': look.opacity } }, before);
  m.addLayer({ id: EDGE, type: 'line', source, 'source-layer': 'landcover', filter, minzoom: 12,
    paint: { 'line-color': look.edge || theme.palette.bg, 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.4, 16, 1.6] as never } }, before);
}
