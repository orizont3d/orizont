import { type Map as MLMap } from 'maplibre-gl';
import { type Theme } from '../../core/types';
import { discRainOf } from '../../core/disc-rain';
import type { DiscRainLayer } from '../../three/disc-rain-layer';

const layers = new WeakMap<MLMap, DiscRainLayer>();

/** Rain inside the disc: loaded with the first step that turns it on, then kept (a later step's amounts are states:
 *  rain 0 / wet 0 draw nothing); removed only when the look turns it off. */
export async function setDiscRain(m: MLMap, theme: Theme, before?: string) {
  const look = discRainOf(theme.fx as Record<string, unknown> | undefined);
  const has = layers.get(m);
  if (!look.enabled) { if (m.getLayer('three:disc-rain')) m.removeLayer('three:disc-rain'); layers.delete(m); return; }
  if (has) { has.setLook(look); if (!m.getLayer('three:disc-rain') && m.getStyle()) m.addLayer(has, before); return; }
  const { DiscRainLayer } = await import('../../three/disc-rain-layer');
  if (layers.get(m) || !m.getStyle()) return;
  const layer = new DiscRainLayer(look);
  m.addLayer(layer, before && m.getLayer(before) ? before : undefined);
  layers.set(m, layer);
}
