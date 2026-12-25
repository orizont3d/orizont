// The landing pad and the car lift on the map, added the first time a step turns fx.carLift on, its look updated on
// the next steps, taken away when a step turns it off. Its code loads only then. The light of the moment is the
// flying cars' own (map/flying-cars.ts flyingCarsMoment).
import type { Map as MLMap } from 'maplibre-gl';
import { carLiftLook } from '../core/car-lift';
import type { Theme } from '../core/types';
import { flyingCarsMoment } from './flying-cars';

const ID = 'three:car-lift';
const liftOf = new WeakMap<MLMap, import('../three/car-lift-layer').CarLiftLayer>();

export async function setCarLift(m: MLMap, theme: Pick<Theme, 'fx'>, before?: string) {
  const look = carLiftLook(theme.fx as Record<string, unknown> | undefined);
  const has = liftOf.get(m);
  if (!look.enabled) { if (has && m.getLayer(ID)) m.removeLayer(ID); liftOf.delete(m); return; }
  if (has) { has.setLook(look); if (!m.getLayer(ID)) m.addLayer(has, before); return; }
  const { CarLiftLayer } = await import('../three/car-lift-layer');
  if (liftOf.get(m) || !m.getStyle()) return;
  const layer = new CarLiftLayer(look, () => flyingCarsMoment(m));
  m.addLayer(layer, before);
  liftOf.set(m, layer);
}
