// The drops on the lens, over everything, as wet as the real rain at the clock's hour (core/lens-drops.ts).
import type { Map as MLMap } from 'maplibre-gl';
import { wetness, type LensDropsLook } from '../core/lens-drops';
import type { PrecipLook } from '../core/precip';
import { LensDropsLayer } from '../three/lens-drops-layer';

const ID = 'three:lens-drops';
const layers = new WeakMap<MLMap, LensDropsLayer>();

export function setLensDrops(m: MLMap, look: LensDropsLook, precip: PrecipLook | null) {
  const wet = wetness(look, precip);
  const has = layers.get(m);
  if (wet <= 0) { if (has && m.getLayer(ID)) m.removeLayer(ID); layers.delete(m); return; }
  if (has) { has.set(wet, look.size); if (!m.getLayer(ID)) m.addLayer(has); return; }
  const layer = new LensDropsLayer(wet, look.size);
  m.addLayer(layer);
  layers.set(m, layer);
}
