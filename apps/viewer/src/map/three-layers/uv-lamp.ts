import { type Map as MLMap } from 'maplibre-gl';
import { type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';

/** The UV lamp, after the modules' layers (above the hidden waters), under the labels. */
export const uvLampOf = new WeakMap<MLMap, import('../../three/uv-lamp-layer').UvLampLayer>();
export async function setUvLamp(m: MLMap, theme: Theme, before?: string) {
  const look = fxOf(theme).uvLamp;
  const has = uvLampOf.get(m);
  if (!look.enabled) { if (has && m.getLayer('three:uv-lamp')) m.removeLayer('three:uv-lamp'); uvLampOf.delete(m); return; }
  if (has) { has.setLook(look); if (!m.getLayer('three:uv-lamp')) m.addLayer(has, before); return; }
  const { UvLampLayer } = await import('../../three/uv-lamp-layer');
  const layer = new UvLampLayer(look);
  m.addLayer(layer, before);
  uvLampOf.set(m, layer);
}
