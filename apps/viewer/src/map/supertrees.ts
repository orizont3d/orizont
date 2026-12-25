// The Supertrees on the map, added the first time a step turns fx.supertrees on, rebuilt only when their
// look changes, taken away when a step turns them off. Their code loads only then.
import type { Map as MLMap } from 'maplibre-gl';
import { supertreesLook } from '../core/supertrees';
import type { Theme } from '../core/types';

const ID = 'three:supertrees';
const treesOf = new WeakMap<MLMap, import('../three/supertrees-layer').SupertreesLayer>();

export async function setSupertrees(m: MLMap, theme: Pick<Theme, 'fx'>, before?: string) {
  const look = supertreesLook(theme.fx as Record<string, unknown> | undefined);
  const has = treesOf.get(m);
  if (!look.enabled) { if (has && m.getLayer(ID)) m.removeLayer(ID); treesOf.delete(m); return; }
  if (has) { has.setLook(look); if (!m.getLayer(ID)) m.addLayer(has, before); return; }
  const { SupertreesLayer } = await import('../three/supertrees-layer');
  if (treesOf.get(m) || !m.getStyle()) return;
  const layer = new SupertreesLayer(look);
  m.addLayer(layer, before);
  treesOf.set(m, layer);
}
