import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';

/** The painted marks of the streets: while fx.navMarks is on and the place has its streets source (added with a
 *  transparent line so its tiles load, as the drive does). */
export const navMarksOf = new WeakMap<MLMap, import('../../three/nav-marks-layer').NavMarksLayer>();
export async function setNavMarks(m: MLMap, place: Place, theme: Theme, before?: string) {
  const f = fxOf(theme).navMarks;
  const has = navMarksOf.get(m);
  if (!f.enabled || !place.sources.streets) { if (has && m.getLayer('three:nav-marks')) m.removeLayer('three:nav-marks'); navMarksOf.delete(m); return; }
  const look = { color: f.color || theme.palette.ink, opacity: f.opacity, lanes: f.lanes, zebras: f.zebras, arrows: f.arrows, minZoom: f.minZoom };
  const key = `${place.id}/streets`;
  const { addSource } = await import('../style-layers');
  if (!m.getStyle()) return;
  if (!m.getSource(key)) addSource(m, place, 'streets');
  if (!m.getLayer('od:streets-probe')) m.addLayer({ id: 'od:streets-probe', type: 'line', source: key, 'source-layer': 'ways', paint: { 'line-opacity': 0, 'line-width': 1 } }, before);
  if (has) { has.setLook(look); if (!m.getLayer('three:nav-marks')) m.addLayer(has, before); return; }
  const { NavMarksLayer } = await import('../../three/nav-marks-layer');
  if (navMarksOf.get(m) || !m.getStyle()) return;
  const layer = new NavMarksLayer(key, look);
  m.addLayer(layer, before);
  navMarksOf.set(m, layer);
}
