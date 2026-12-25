import { type Map as MLMap } from 'maplibre-gl';
import { type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';
import { fxOff } from '../fx-off';


/** Conifers in miniature: while fx.cones is on, cones in the basemap's woods with shadows from the real Sun. */
export const conesOf = new WeakMap<MLMap, import('../../three/cones-layer').ConesLayer>();
export async function setCones(m: MLMap, theme: Theme, sun: { azimuth: number; altitude: number }, before?: string) {
  const look = fxOf(theme).cones;
  const has = conesOf.get(m);
  if (!look.enabled || fxOff('trees')) { if (has && m.getLayer('three:cones')) m.removeLayer('three:cones'); conesOf.delete(m); return; }
  if (has) { has.setLook(look); has.setSun(sun.azimuth, sun.altitude); if (!m.getLayer('three:cones')) m.addLayer(has, before); return; }
  const { ConesLayer } = await import('../../three/cones-layer');
  if (conesOf.get(m) || !m.getStyle()) return;
  const layer = new ConesLayer(look);
  m.addLayer(layer, before);
  layer.setSun(sun.azimuth, sun.altitude);
  conesOf.set(m, layer);
}
