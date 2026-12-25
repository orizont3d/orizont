import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';
import { titleText } from '../../core/scene-title';

/** The title standing in the scene: while fx.sceneTitle is on, the place's name as a wall behind the view. */
export const titleOf = new WeakMap<MLMap, import('../../three/scene-title-layer').SceneTitleLayer>();
export async function setSceneTitle(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = fxOf(theme).sceneTitle;
  const has = titleOf.get(m);
  if (!look.enabled) { if (has && m.getLayer('three:scene-title')) m.removeLayer('three:scene-title'); titleOf.delete(m); return; }
  const text = titleText(look, place.name.ro), color = look.color || theme.palette.ink;
  if (has) { has.set(text, look, color); if (!m.getLayer('three:scene-title')) m.addLayer(has, before); return; }
  const { SceneTitleLayer } = await import('../../three/scene-title-layer');
  if (titleOf.get(m) || !m.getStyle()) return;
  const layer = new SceneTitleLayer(text, look, color);
  m.addLayer(layer, before);
  titleOf.set(m, layer);
}
