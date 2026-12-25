import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';
import { sunDiscAtClock } from '../../core/sun-disc';
import { localIso } from '../../core/time';
import { latest } from './road-effects';

/** The Sun's disc anchored on the camera, while a step's fx.sunDisc is on (three/sun-disc-layer.ts): the layer is
 *  added once and removed when the flag goes; between steps only its moment changes. */
const SUN_DISC_LAYER = 'three:sun-disc';
export const sunDiscOf = new WeakMap<MLMap, import('../../three/sun-disc-layer').SunDiscLayer>();

/** The disc follows the clock: called with every moment the map is given. Nothing without the layer. */
export function sunDiscTick(m: MLMap, place: Place, t?: string) {
  const layer = sunDiscOf.get(m);
  if (!layer) return;
  const [lng, lat] = place.center as [number, number];
  layer.setSun(sunDiscAtClock(t ?? localIso(new Date(), place.timezone), lat, lng, place.timezone));
}

export async function setSunDisc(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = fxOf(theme).sunDisc;
  const has = sunDiscOf.get(m);
  if (!look.enabled) { if (has && m.getLayer(SUN_DISC_LAYER)) m.removeLayer(SUN_DISC_LAYER); sunDiscOf.delete(m); return; }
  if (!has) {
    const { SunDiscLayer } = await import('../../three/sun-disc-layer');
    if (sunDiscOf.get(m) || !m.getStyle()) return;
    sunDiscOf.set(m, new SunDiscLayer(look.color));
  }
  const layer = sunDiscOf.get(m)!;
  layer.setColor(look.color);
  if (!m.getLayer(SUN_DISC_LAYER) && m.getStyle()) m.addLayer(layer, before);
  sunDiscTick(m, place, latest(m).time);
}
