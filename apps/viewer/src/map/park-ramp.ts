// The ramp to the underground car park on the map (core/park-ramp.ts, three/park-ramp-layer.ts), added the first time
// a step turns fx.parkRamp on, its look updated on the next steps, taken away when a step turns it off. Its code
// loads only then. The landing pad (fx.carLift.at) is the place it keeps away from.
import type { Map as MLMap } from 'maplibre-gl';
import { carLiftLook } from '../core/car-lift';
import { parkRampLook } from '../core/park-ramp';
import type { Theme } from '../core/types';
import { footprintOf } from './park-trees';

const ID = 'three:park-ramp';
const rampOf = new WeakMap<MLMap, import('../three/park-ramp-layer').ParkRampLayer>();

export async function setParkRamp(m: MLMap, theme: Pick<Theme, 'fx'>, before?: string) {
  const fx = theme.fx as Record<string, unknown> | undefined;
  const lift = carLiftLook(fx);
  const look = { ...parkRampLook(fx), lift: lift.enabled ? lift.at : parkRampLook(fx).lift };
  const has = rampOf.get(m);
  if (!look.enabled) { if (has && m.getLayer(ID)) m.removeLayer(ID); rampOf.delete(m); return; }
  if (has) { has.setLook(look); if (!m.getLayer(ID)) m.addLayer(has, before); return; }
  const [polys, { ParkRampLayer }] = await Promise.all([footprintOf(look.src), import('../three/park-ramp-layer')]);
  if (rampOf.get(m) || !m.getStyle()) return;
  const layer = new ParkRampLayer(look, polys as [number, number][][][]);
  m.addLayer(layer, before);
  rampOf.set(m, layer);
}
