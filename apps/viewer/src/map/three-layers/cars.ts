import { type Map as MLMap } from 'maplibre-gl';
import { type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';
import { hideOrDrop, showKept } from '../clip-plan';

/** The cars as objects: while fx.cars is on; a model by the hour, credited as such. */
export const carsOf = new WeakMap<MLMap, import('../../three/cars-layer').CarsLayer>();
export async function setCars(m: MLMap, theme: Theme, before?: string) {
  const look = fxOf(theme).cars;
  before = (await import('../../core/cars')).carsBefore(m.getStyle()?.layers ?? [], before); // over the road names (DN1)
  const has = carsOf.get(m);
  if (!look.enabled) { hideOrDrop(m, 'three:cars', 'cars', () => { if (has && m.getLayer('three:cars')) m.removeLayer('three:cars'); carsOf.delete(m); }); return; }
  if (has) { has.setLook(look); showKept(m, 'three:cars'); if (!m.getLayer('three:cars')) m.addLayer(has, before); else if (before && m.getLayer(before)) m.moveLayer('three:cars', before); return; }
  const { CarsLayer } = await import('../../three/cars-layer');
  if (carsOf.get(m) || !m.getStyle()) return;
  const layer = new CarsLayer(look);
  m.addLayer(layer, before);
  carsOf.set(m, layer);
}

/** Trams, electric buses and cyclists on the real OSM lines, while fx.transit is on (illustrative). */
export const transitOf = new WeakMap<MLMap, import('../../three/transit-layer').TransitLayer>();

export async function setTransit(m: MLMap, theme: Theme, before?: string) {
  const look = fxOf(theme).transit;
  const has = transitOf.get(m);
  if (!look.enabled) { hideOrDrop(m, 'three:transit', 'transit', () => { if (has && m.getLayer('three:transit')) m.removeLayer('three:transit'); transitOf.delete(m); }); return; }
  if (has) { has.setLook(look); showKept(m, 'three:transit'); if (!m.getLayer('three:transit')) m.addLayer(has, before); return; }
  const { TransitLayer } = await import('../../three/transit-layer');
  if (transitOf.get(m) || !m.getStyle()) return;
  const layer = new TransitLayer(look);
  m.addLayer(layer, before);
  transitOf.set(m, layer);
}
