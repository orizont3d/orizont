import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../core/types';
import { fxOf } from '../core/fx';
import { addSource } from './style-layers';

const ID = 'three:tree-fireflies';
/** The tiles of a source load only while a style layer draws it: with fx.cityTrees off nothing
 *  did, and the fireflies read no tree. One see-through circle layer per source keeps them loading (nothing drawn). */
const FEEDERS = ['fx:tree-fireflies-feed-osm', 'fx:tree-fireflies-feed-canopy'];
function feed(m: MLMap, src: (string | undefined)[], on: boolean) {
  src.forEach((s, i) => {
    const id = FEEDERS[i];
    if (!on || !s || !m.getSource(s)) { if (m.getLayer(id)) m.removeLayer(id); return; }
    if (!m.getLayer(id)) m.addLayer({ id, type: 'circle', source: s, 'source-layer': 'trees', minzoom: 15, paint: { 'circle-opacity': 0, 'circle-radius': 1 } });
  });
}
/** The trees as fireflies (three/tree-fireflies-layer.ts) while fx.treeFireflies is on; removed, its
 *  geometry and material disposed, when it turns off. */
export const treeFirefliesOf = new WeakMap<MLMap, import('../three/tree-fireflies-layer').TreeFirefliesLayer>();
const loading = new WeakSet<MLMap>();
export async function setTreeFireflies(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = fxOf(theme).treeFireflies;
  const has = treeFirefliesOf.get(m);
  const osm = place.sources.trees ? `${place.id}/trees` : undefined, canopy = place.sources['trees-canopy'] ? `${place.id}/trees-canopy` : undefined;
  if (!look.enabled || !m.getStyle()) { if (m.getStyle()) feed(m, [osm, canopy], false); if (has && m.getLayer(ID)) m.removeLayer(ID); treeFirefliesOf.delete(m); return; }
  if (osm) addSource(m, place, 'trees');
  if (canopy) addSource(m, place, 'trees-canopy');
  feed(m, [osm, canopy], true);
  if (has) { has.setLook(look); if (!m.getLayer(ID)) m.addLayer(has, before); return; }
  if (loading.has(m)) return;
  loading.add(m);
  try {
    const { TreeFirefliesLayer } = await import('../three/tree-fireflies-layer');
    if (treeFirefliesOf.get(m) || !m.getStyle() || !fxOf(theme).treeFireflies.enabled) return;
    const layer = new TreeFirefliesLayer({ osm, canopy }, look);
    m.addLayer(layer, before);
    treeFirefliesOf.set(m, layer);
  } finally { loading.delete(m); }
}
