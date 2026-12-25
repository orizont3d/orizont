// A step's thin outline (core/outline-look.ts, fx.outline), from a file in apps/viewer/public/geo/, in the theme's ink by default.
import type { Map as MLMap } from 'maplibre-gl';
import { fxOf } from '../core/fx';
import type { Theme } from '../core/types';

const SRC = 'fx:outline', LAYER = 'fx:outline';

export function setOutline(m: MLMap, theme: Theme, before?: string) {
  const look = fxOf(theme).outline;
  const drop = () => { if (m.getLayer(LAYER)) m.removeLayer(LAYER); if (m.getSource(SRC)) m.removeSource(SRC); };
  if (!look.enabled || !look.file) { drop(); return; }
  const url = `${import.meta.env.BASE_URL}${look.file}`;
  const src = m.getSource(SRC) as { serialize?: () => { data?: unknown } } | undefined;
  if (src && src.serialize?.().data !== url) drop();
  if (!m.getSource(SRC)) m.addSource(SRC, { type: 'geojson', data: url });
  const paint = { 'line-color': look.color || theme.palette.ink, 'line-width': look.width, 'line-opacity': look.opacity };
  if (!m.getLayer(LAYER)) m.addLayer({ id: LAYER, type: 'line', source: SRC, layout: { 'line-join': 'round' }, paint }, before && m.getLayer(before) ? before : undefined);
  else for (const [k, v] of Object.entries(paint)) m.setPaintProperty(LAYER, k as keyof typeof paint, v);
}
