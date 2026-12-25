import type { FilterSpecification, GeoJSONSource, Map as MLMap } from 'maplibre-gl';
import { fxOf } from '../core/fx';
import { maskOpacity, windowMask, windowOnScreen, windowRing, type SheetWindowLook } from '../core/sheet-window';
import type { Theme } from '../core/types';
import { SHEET_LIFE_LAYERS } from './sheet-life';
import { firstLabel } from './streets';

export const MASK = 'fx:sheet-window-mask', RING = 'fx:sheet-window-ring';
const own = new WeakMap<MLMap, Map<string, FilterSpecification | undefined>>();
const hidden = new WeakMap<MLMap, Map<string, string>>();

const inside = (look: SheetWindowLook) => ['<', ['distance', { type: 'Point', coordinates: [look.centre[0], look.centre[1]] }], look.radius] as unknown as FilterSpecification;

/** The layer the mask goes before: right above the last historic raster, else the first label. */
function above(m: MLMap): string | undefined {
  const layers = m.getStyle()!.layers;
  let last = -1;
  layers.forEach((l, i) => { if (l.type === 'raster' && /^istorie/.test(l.id)) last = i; });
  if (last < 0) return firstLabel(m);
  const next = layers.slice(last + 1).find((l) => l.id !== MASK);
  return next?.id;
}

export function setSheetWindow(m: MLMap, theme: Theme) {
  if (!m.getStyle()) return;
  const look = fxOf(theme).sheetWindow;
  let base = own.get(m); if (!base) { base = new Map(); own.set(m, base); }
  let hid = hidden.get(m); if (!hid) { hid = new Map(); hidden.set(m, hid); }
  if (!look.enabled) {
    for (const id of [MASK, RING]) if (m.getLayer(id)) m.removeLayer(id);
    for (const [id, o] of base) if (m.getLayer(id)) m.setFilter(id, o ?? null);
    base.clear();
    for (const [id, v] of hid) if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', v as 'visible' | 'none');
    hid.clear();
    return;
  }
  const paper = look.paper || theme.palette.bg, ink = theme.palette.ink;
  const { outer, hole } = windowMask(look);
  const mask = { type: 'Feature' as const, properties: {}, geometry: { type: 'Polygon' as const, coordinates: [outer, hole] } };
  const ring = { type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: windowRing(look) } };
  if (!m.getSource(MASK)) m.addSource(MASK, { type: 'geojson', data: mask }); else (m.getSource(MASK) as GeoJSONSource).setData(mask);
  if (!m.getSource(RING)) m.addSource(RING, { type: 'geojson', data: ring }); else (m.getSource(RING) as GeoJSONSource).setData(ring);
  const at = above(m);
  if (!m.getLayer(MASK)) m.addLayer({ id: MASK, type: 'fill', source: MASK, paint: { 'fill-color': paper, 'fill-opacity': maskOpacity(look) as number, 'fill-antialias': false } }, at);
  else { m.setPaintProperty(MASK, 'fill-color', paper); m.setPaintProperty(MASK, 'fill-opacity', maskOpacity(look) as number); if (at) m.moveLayer(MASK, at); }
  if (look.ring > 0 && look.ringOpacity > 0) {
    if (!m.getLayer(RING)) m.addLayer({ id: RING, type: 'line', source: RING, paint: { 'line-color': ink, 'line-width': look.ring, 'line-opacity': look.ringOpacity } }, firstLabel(m));
    else { m.setPaintProperty(RING, 'line-color', ink); m.setPaintProperty(RING, 'line-width', look.ring); m.setPaintProperty(RING, 'line-opacity', look.ringOpacity); }
  } else if (m.getLayer(RING)) m.removeLayer(RING);
  // The sheet's own layers inside the circle alone.
  for (const id of SHEET_LIFE_LAYERS) {
    if (!m.getLayer(id)) continue;
    if (!base.has(id)) base.set(id, m.getFilter(id) ?? undefined);
    const o = base.get(id);
    m.setFilter(id, (o ? ['all', o, inside(look)] : inside(look)) as FilterSpecification);
  }
  // Today's labels off on the window's frames (the basemap's symbols; our own fx / od layers stay).
  if (!look.labels) {
    for (const l of m.getStyle()!.layers) {
      if (l.type !== 'symbol' || /^(fx:|three:|od:)/.test(l.id) || hid.has(l.id)) continue;
      hid.set(l.id, (m.getLayoutProperty(l.id, 'visibility') as string | undefined) ?? 'visible');
      m.setLayoutProperty(l.id, 'visibility', 'none');
    }
  } else if (hid.size) { for (const [id, v] of hid) if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', v as 'visible' | 'none'); hid.clear(); }
  m.triggerRepaint();
}

/** The circle on this map's screen (for the drawn paper's window), null when the look is off. */
export function sheetWindowOnScreen(m: MLMap, theme: Theme) {
  return windowOnScreen((ll) => m.project(ll), m.getZoom(), fxOf(theme).sheetWindow);
}

/** Any circle (the portal's) on this map's screen, for the drawn paper's window. */
export function circleOnScreen(m: MLMap, at: { lng: number; lat: number; radius: number }) {
  return windowOnScreen((ll) => m.project(ll), m.getZoom(), { enabled: true, centre: [at.lng, at.lat], radius: at.radius });
}
