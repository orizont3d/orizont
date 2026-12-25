import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';
import { dataUrl as sourceUrl } from '@orizont3d/data/data';
import { readRivers } from '../../core/river-pulses';

const ID = 'three:river-pulses';
/** The rivers round the place with pulses downstream and the basin outline, while
 *  fx.riverPulses is on and the place has the data (`rivers`, pipeline step rivers-context). The file is fetched once
 *  per map; the layer is removed (its geometry and material disposed, its listeners off) when the look turns off. */
export const riverPulsesOf = new WeakMap<MLMap, import('../../three/river-pulses-layer').RiverPulsesLayer>();
const loading = new WeakSet<MLMap>();
export async function setRiverPulses(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = fxOf(theme).riverPulses;
  const has = riverPulsesOf.get(m), src = place.sources.rivers;
  if (!look.enabled || !src) { if (has && m.getLayer(ID)) m.removeLayer(ID); riverPulsesOf.delete(m); return; }
  if (has) { has.setLook(look); if (!m.getLayer(ID)) m.addLayer(has, before); return; }
  if (loading.has(m)) return;
  loading.add(m);
  try {
    const fc = await fetch(sourceUrl(src.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const data = readRivers(fc);
    // the look may have turned off, or the style gone, while the file came
    if (!data.lines.length || riverPulsesOf.get(m) || !m.getStyle() || !fxOf(theme).riverPulses.enabled) return;
    const { RiverPulsesLayer } = await import('../../three/river-pulses-layer');
    const layer = new RiverPulsesLayer(data, place.center, look);
    m.addLayer(layer, before);
    riverPulsesOf.set(m, layer);
  } finally { loading.delete(m); }
}
