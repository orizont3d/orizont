// God rays (core/god-rays.ts, three/god-rays-layer.ts) on a map: the layer added under the labels while fx.godRays is
// on, the Sun read from the story's clock (map/atmosphere.ts sunAt, the Sun that lights the walls).
import type { Map as MLMap } from 'maplibre-gl';
import { godRaysLook } from '../core/god-rays';
import type { Place } from '../core/types';
import { sunAt } from './atmosphere';

const layers = new WeakMap<MLMap, import('../three/god-rays-layer').GodRaysLayer>();
export const GOD_RAYS_LAYER = 'three:god-rays';

export async function setGodRays(m: MLMap, place: Place, theme: { fx?: unknown }, timeOf: () => string | undefined, before?: string) {
  const look = godRaysLook(theme);
  const sun = () => sunAt(place, timeOf());
  const has = layers.get(m);
  if (!look.enabled) { if (m.getLayer(GOD_RAYS_LAYER)) m.removeLayer(GOD_RAYS_LAYER); layers.delete(m); return; }
  if (has && m.getLayer(GOD_RAYS_LAYER)) { has.setLook(look, sun); m.moveLayer(GOD_RAYS_LAYER, before); return; }
  const { GodRaysLayer } = await import('../three/god-rays-layer');
  if (!m.getStyle() || m.getLayer(GOD_RAYS_LAYER)) return;
  const layer = new GodRaysLayer(look, sun);
  m.addLayer(layer, before);
  layers.set(m, layer);
}
