import { type Map as MLMap } from 'maplibre-gl';
import { type Theme } from '../core/types';
import { fxOf } from '../core/fx';

const ID = 'three:flight-fireflies';
/** The recorded flights as fireflies (three/flight-fireflies-layer.ts) while fx.flightFireflies is on and its
 *  layer (fx.flightFireflies.layer, the flights) is on the map; removed and disposed when it turns off. */
export const flightFirefliesOf = new WeakMap<MLMap, import('../three/flight-fireflies-layer').FlightFirefliesLayer>();
const loading = new WeakSet<MLMap>();
export async function setFlightFireflies(m: MLMap, theme: Theme, before?: string) {
  const look = (fxOf(theme) as unknown as { flightFireflies: import('../core/flight-fireflies').FlightFirefliesLook & { layer?: string } }).flightFireflies;
  const has = flightFirefliesOf.get(m);
  const source = look?.enabled && m.getStyle() ? (m.getLayer(look.layer ?? 'od:zboruri') as { source?: string } | undefined)?.source : undefined;
  if (!look?.enabled || !source) { if (has && m.getLayer(ID)) m.removeLayer(ID); flightFirefliesOf.delete(m); return; }
  if (has) { has.setLook(look); if (!m.getLayer(ID)) m.addLayer(has, before); return; }
  if (loading.has(m)) return;
  loading.add(m);
  try {
    const { FlightFirefliesLayer } = await import('../three/flight-fireflies-layer');
    if (flightFirefliesOf.get(m) || !m.getStyle()) return;
    const layer = new FlightFirefliesLayer(source, look);
    m.addLayer(layer, before);
    flightFirefliesOf.set(m, layer);
  } finally { loading.delete(m); }
}
