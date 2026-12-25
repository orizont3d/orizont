// The coloured roofs (core/roof-colors.ts) as one fill-extrusion layer over the place's buildings, a cap on the
// walls' top; the glass buildings (fx.extrusion.glass) keep their glass. Only with the 3D buildings on (the
// cladiri-3d layer in the style); taken away when the step turns it off. No Three.js: one draw per tile.
import type { Map as MLMap } from 'maplibre-gl';
import { fxOf } from '../core/fx';
import { roofCapStyle, roofColorsLook } from '../core/roof-colors';
import type { Place, Theme } from '../core/types';

export const ROOF_COLORS_LAYER = 'fx:roof-colors';

export function setRoofColors(m: MLMap, place: Pick<Place, 'id'>, theme: Theme, before?: string) {
  const look = roofColorsLook(theme.fx as Record<string, unknown> | undefined);
  const source = `${place.id}/buildings`;
  if (!look.enabled || !m.getSource(source) || !(m.getLayer('cladiri-3d') || m.getLayer('od:cladiri-3d'))) { if (m.getLayer(ROOF_COLORS_LAYER)) m.removeLayer(ROOF_COLORS_LAYER); return; }
  const fx = fxOf(theme);
  const s = roofCapStyle(look, fx.extrusion.glass?.fromH ?? 0, fx.roofs.enabled);
  const from = fx.extrusion.fromZoom ?? 0;
  // The green roofs alone show below the walls' own zoom too: the walls' fade would hide them.
  const opacity = from > 0 && !(look.green && look.greenOnly) ? ['interpolate', ['linear'], ['zoom'], from - 0.6, 0, from, 1] : 1;
  if (m.getLayer(ROOF_COLORS_LAYER)) m.removeLayer(ROOF_COLORS_LAYER);
  m.addLayer({ id: ROOF_COLORS_LAYER, type: 'fill-extrusion', source, 'source-layer': 'buildings', filter: s.filter as never,
    paint: { 'fill-extrusion-color': s.color as never, 'fill-extrusion-base': s.base as never, 'fill-extrusion-height': s.height as never, 'fill-extrusion-opacity': opacity as never, 'fill-extrusion-vertical-gradient': false } }, before);
}
