// Rain and snow: the layer is loaded with the first theme that asks for it (its own chunk) and sits on top of the
// style, so it falls over the labels too. Removed when the kind goes back to none.
import type { Map as MLMap } from 'maplibre-gl';
import type { PrecipLook } from '../core/precip';
import type { PrecipLayer } from '../three/precip-layer';

const layers = new WeakMap<MLMap, PrecipLayer>();

export async function setPrecip(m: MLMap, look: PrecipLook) {
  const has = layers.get(m);
  if (look.kind === 'none') { if (m.getLayer('three:precip')) m.removeLayer('three:precip'); layers.delete(m); return; }
  if (has) { has.setLook(look); if (!m.getLayer('three:precip') && m.getStyle()) m.addLayer(has); return; }
  const { PrecipLayer } = await import('../three/precip-layer');
  if (layers.get(m) || !m.getStyle()) return;
  const layer = new PrecipLayer(look);
  m.addLayer(layer);
  layers.set(m, layer);
}
