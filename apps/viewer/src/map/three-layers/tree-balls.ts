import { type Map as MLMap } from 'maplibre-gl';
import { type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';

/** Low-poly round trees: while fx.treeBalls is on, over the trees layer's points. */
export const treeBallsOf = new WeakMap<MLMap, import('../../three/tree-balls-layer').TreeBallsLayer>();
export async function setTreeBalls(m: MLMap, theme: Theme, before?: string) {
  const look = fxOf(theme).treeBalls;
  const has = treeBallsOf.get(m);
  if (!look.enabled) { if (has && m.getLayer('three:tree-balls')) m.removeLayer('three:tree-balls'); treeBallsOf.delete(m); return; }
  if (has) { has.setLook(look); if (!m.getLayer('three:tree-balls')) m.addLayer(has, before); return; }
  const { TreeBallsLayer } = await import('../../three/tree-balls-layer');
  if (treeBallsOf.get(m) || !m.getStyle()) return;
  const layer = new TreeBallsLayer(look);
  m.addLayer(layer, before);
  treeBallsOf.set(m, layer);
}
