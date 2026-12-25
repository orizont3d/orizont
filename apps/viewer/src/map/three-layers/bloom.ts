import { type Map as MLMap } from 'maplibre-gl';
import { type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';
import { bloomOf } from './chosen-edges';

/** Selective bloom (M5): its own custom layer, last of the 3D layers and under the labels, when fx.bloom is on. */
export async function setBloom(m: MLMap, theme: Theme, before?: string) {
  const look = fxOf(theme).bloom;
  const has = bloomOf.get(m);
  if (!look.enabled) { if (has && m.getLayer('three:bloom')) m.removeLayer('three:bloom'); bloomOf.delete(m); return; }
  if (has) { has.setLook(look); if (m.getLayer('three:bloom')) m.moveLayer('three:bloom', before); return; }
  const { BloomLayer } = await import('../../three/bloom-layer');
  if (bloomOf.get(m) || !m.getStyle()) return;
  const layer = new BloomLayer(look);
  m.addLayer(layer, before);
  bloomOf.set(m, layer);
}
