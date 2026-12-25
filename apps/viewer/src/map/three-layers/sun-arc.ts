import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';
import { sunArcAt } from './sun-arc-at';
import { latest } from './road-effects';


/** The Sun's path over the map: the layer while fx.sunArc is on; the arcs and the hour discs follow the clock's
 *  day, the Sun disc its moment. */
export const sunArcOf = new WeakMap<MLMap, { layer: import('../../three/sun-arc-layer').SunArcLayer; day: string; radius: number; place: string }>();
export async function setSunArc(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = fxOf(theme).sunArc;
  const has = sunArcOf.get(m);
  // Off, a new dome size (the discs are sized from it) or another place: the layer goes, and comes back new if on.
  if (!look.enabled || (has && (has.radius !== look.radius || has.place !== place.id))) { if (has && m.getLayer('three:sun-arc')) m.removeLayer('three:sun-arc'); sunArcOf.delete(m); if (!look.enabled) return; }
  if (!sunArcOf.get(m)) {
    const { SunArcLayer } = await import('../../three/sun-arc-layer');
    if (sunArcOf.get(m) || !m.getStyle()) return;
    sunArcOf.set(m, { layer: new SunArcLayer(place.center as [number, number], look.radius), day: '', radius: look.radius, place: place.id });
  }
  const entry = sunArcOf.get(m)!;
  entry.day = '';
  if (!m.getLayer('three:sun-arc') && m.getStyle()) m.addLayer(entry.layer, before);
  void sunArcAt(m, place, theme, latest(m).time);
}
