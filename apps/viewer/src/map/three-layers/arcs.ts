import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { type OdModule } from '../../core/module';
import { fxOf } from '../../core/fx';
import { dataUrl as sourceUrl } from '@orizont3d/data/data';

/** The arcs: the lines of a module with the `arcs` effect, raised, with a head on the shared clock. */
export const arcsOf = new WeakMap<MLMap, import('../../three/arcs-layer').ArcsLayer>();
export async function setArcs(m: MLMap, place: Place, theme: Theme, modules: OdModule[], before?: string) {
  const mod = modules.find((x) => x.effect === 'arcs');
  const has = arcsOf.get(m);
  const colors = { arc: theme.palette.accent, head: theme.ui?.sun ?? '#ffd166' };
  if (!mod) { if (has && m.getLayer('three:arcs')) m.removeLayer('three:arcs'); arcsOf.delete(m); return; }
  if (has) { has.setLook(fxOf(theme).arcs, colors); if (!m.getLayer('three:arcs') && m.getStyle()) m.addLayer(has, before); return; }
  const src = place.sources[mod.requires[0]];
  if (!src) return;
  const [{ ArcsLayer }, fc] = await Promise.all([import('../../three/arcs-layer'), fetch(sourceUrl(src.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null)]);
  if (arcsOf.get(m) || !m.getStyle() || !fc) return;
  const layer = new ArcsLayer(place.center as [number, number], fxOf(theme).arcs, colors);
  layer.setRoutes((fc.features as { properties: { id: string; km: number; passengers: number | null }; geometry: { coordinates: [number, number][] } }[])
    .map((f) => ({ id: f.properties.id, km: f.properties.km, passengers: f.properties.passengers, coords: f.geometry.coordinates })));
  m.addLayer(layer, before);
  arcsOf.set(m, layer);
}
