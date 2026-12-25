import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { type OdModule } from '../../core/module';
import { latest } from './road-effects';
import { dataUrl as sourceUrl } from '@orizont3d/data/data';

/** The floors of an interior stacked in 3D: while a module with the `indoor` effect is on; the floor of its
 *  sub-view stands out ('toate' or none = all alike). */
export const indoorOf = new WeakMap<MLMap, import('../../three/indoor-layer').IndoorLayer>();
export async function setIndoor(m: MLMap, place: Place, theme: Theme, modules: OdModule[], before?: string) {
  const mod = modules.find((x) => x.effect === 'indoor');
  const has = indoorOf.get(m);
  if (!mod) { if (has && m.getLayer('three:indoor')) m.removeLayer('three:indoor'); indoorOf.delete(m); return; }
  const v = latest(m).variant?.[mod.id];
  const floor = v && v !== 'toate' && Number.isFinite(Number(v)) ? Number(v) : null;
  if (has) { has.setColor(theme.palette.ink); has.setFloor(floor); if (!m.getLayer('three:indoor') && m.getStyle()) m.addLayer(has, before); return; }
  const src = place.sources[mod.requires[0]];
  if (!src) return;
  const [{ IndoorLayer }, fc] = await Promise.all([import('../../three/indoor-layer'), fetch(sourceUrl(src.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null)]);
  if (indoorOf.get(m) || !m.getStyle() || !fc) return;
  const layer = new IndoorLayer(place.center as [number, number], fc.features, theme.palette.ink);
  layer.setFloor(floor);
  m.addLayer(layer, before);
  indoorOf.set(m, layer);
}

/** `&fxoff=roofs,facades` in the link turns those layers off, to compare. */
export { fxOffOf } from '../fx-off';
