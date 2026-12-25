import { type Map as MLMap } from 'maplibre-gl';
import { type Theme } from '../../core/types';
import { type OdModule } from '../../core/module';
import { fxOf } from '../../core/fx';
import { hideOrDrop, showKept } from '../clip-plan';
import { fxOff } from '../fx-off';
import { sunLocal } from '../../core/ink';
import { lowSunShare } from '../../core/grass';
import { sunAt } from '../atmosphere';
import { latest } from './road-effects';

/** Finish F5: the relief ruler in the scene while 3D terrain is on (fx.reliefRuler). */
export const rulerOf = new WeakMap<MLMap, import('../../three/relief-ruler-layer').ReliefRulerLayer>();
/** Whether the ruler shows: asked for (fx.reliefRuler, off by default) and a module turns 3D terrain on. */
export const rulerShown = (theme: Theme, modules: OdModule[]) => fxOf(theme).reliefRuler.enabled && modules.some((x) => !!x.terrain);
export async function setReliefRuler(m: MLMap, theme: Theme, modules: OdModule[], before?: string) {
  const on = rulerShown(theme, modules);
  const has = rulerOf.get(m);
  if (!on) { if (has && m.getLayer('three:relief-ruler')) m.removeLayer('three:relief-ruler'); rulerOf.delete(m); return; }
  if (has) { if (!m.getLayer('three:relief-ruler')) m.addLayer(has, before); return; }
  const { ReliefRulerLayer } = await import('../../three/relief-ruler-layer');
  if (rulerOf.get(m) || !m.getStyle()) return;
  const layer = new ReliefRulerLayer();
  m.addLayer(layer, before);
  rulerOf.set(m, layer);
}

/** Wind in the grass while fx.grass is on, over the polygons of its `src` (core/grass.ts). */
export const grassOf = new WeakMap<MLMap, import('../../three/grass-layer').GrassLayer>();

export async function setGrass(m: MLMap, theme: Theme, before?: string) {
  const look = fxOf(theme).grass;
  const has = grassOf.get(m);
  if (!look.enabled || !look.src || fxOff('grass')) { hideOrDrop(m, 'three:grass', fxOff('grass') ? [] : 'grass', () => { if (has && m.getLayer('three:grass')) m.removeLayer('three:grass'); grassOf.delete(m); }); return; }
  // The Sun of the scene's clock for the blades' backscatter (core/grass.ts lowSunShare)
  const sun = sunAt(latest(m).place, latest(m).time), sunDir = sunLocal(sun.azimuth, sun.altitude), low = lowSunShare(sun.altitude);
  if (has) { has.setLook(look); has.setSun(sunDir, low); showKept(m, 'three:grass'); if (!m.getLayer('three:grass')) m.addLayer(has, before); return; }
  const { GrassLayer } = await import('../../three/grass-layer');
  if (grassOf.get(m) || !m.getStyle()) return;
  const layer = new GrassLayer(look);
  layer.setSun(sunDir, low);
  m.addLayer(layer, before);
  grassOf.set(m, layer);
}
