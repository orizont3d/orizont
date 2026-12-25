// The footbridges of the Grigorescu street view (three/footbridge-layer.ts), added when a step's fx.footbridges is on,
// updated on the next steps, taken away when a step turns it off. Its code loads only then.
import type { Map as MLMap } from 'maplibre-gl';
import type { Place, Theme } from '../core/types';
import type { FootbridgesLook } from '../three/footbridge-layer';
import { setBuildingOverrides, type BuildingOverride } from '../core/building-overrides';

const ID = 'three:footbridges';
const layerOf = new WeakMap<MLMap, import('../three/footbridge-layer').FootbridgeLayer>();

export async function setFootbridges(m: MLMap, theme: Pick<Theme, 'fx'>, before?: string, place?: Place) {
  // The demolished buildings out of the 3D layers: the place's list (everywhere: Explore, Story, Play) and a step's
  // own. The place's checked buildings (height, flat roof, a canopy's underside), the volumes built again.
  if (setBuildingOverrides((place as { buildingOverrides?: Record<string, BuildingOverride> } | undefined)?.buildingOverrides)) void import('./three-layers/volumes').then((x) => x.volumesOf.get(m)?.refresh());
  void import('./three-layers/maquettes').then((x) => x.setDemolished(m, [...new Set([...((place as { demolished?: { ids?: string[] } } | undefined)?.demolished?.ids ?? []), ...((theme.fx as { demolished?: { ids?: string[] } } | undefined)?.demolished?.ids ?? [])])]));
  const look = (theme.fx as { footbridges?: FootbridgesLook } | undefined)?.footbridges;
  const has = layerOf.get(m);
  if (!look?.enabled || !look.bridges?.length) { if (has && m.getLayer(ID)) m.removeLayer(ID); layerOf.delete(m); return; }
  if (has) { has.setLook(look); if (!m.getLayer(ID)) m.addLayer(has, before); return; }
  const { FootbridgeLayer } = await import('../three/footbridge-layer');
  if (layerOf.get(m) || !m.getStyle()) return;
  const layer = new FootbridgeLayer(look);
  m.addLayer(layer, before);
  layerOf.set(m, layer);
}
