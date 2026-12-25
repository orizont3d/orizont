import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { type OdModule } from '../../core/module';
import { fxOf } from '../../core/fx';
import { skyFor, sunAt, warm } from '../atmosphere';
import { sunwardFor } from '../aerial-sun';
import { qualityLevel } from '../quality';
import { latest } from './road-effects';
import { hideOrDrop, showKept } from '../clip-plan';
import { kelvinToHex } from '../../core/light';
import { sunLocal } from '../../core/ink';
import { windowsOf } from './chosen-edges';
import { nightLights } from './night-lights';
import { hidden } from './maquettes';

/** The buildings' volumes by our shader (slop-newyork item 11): while fx.extrusion.shader is on and the buildings in 3D
 *  are, in place of the module's hidden fill-extrusion layers; the aerial perspective rides on it. */
export const volumesOf = new WeakMap<MLMap, import('../../three/volumes-layer').VolumesLayer>();
export async function setVolumes(m: MLMap, place: Place, theme: Theme, modules: OdModule[], before?: string) {
  const fx = fxOf(theme);
  const want = fx.extrusion.shader && modules.some((mod) => mod.id === 'cladiri-3d') && !!place.sources.buildings;
  const has = volumesOf.get(m);
  if (!want) { hideOrDrop(m, 'three:volumes', 'extrusion', () => { if (has && m.getLayer('three:volumes')) m.removeLayer('three:volumes'); volumesOf.delete(m); }); windowsOf.get(m)?.setWindowsElsewhere(false); return; }
  const under = m.getLayer('three:facades') ? 'three:facades' : m.getLayer('three:city') ? 'three:city' : before;
  // The realistic facade's look, the windows' colours, the real sun and the sky of the moment; while it
  // draws the lit windows, the city layer hides its own window mesh (its edges, traffic and lamps stay).
  const dress = (layer: import('../../three/volumes-layer').VolumesLayer) => {
    layer.setLook(fx);
    const w = fx.windows;
    layer.setWindowColors(fxOf(theme).lightColor || (w.kelvinWarm ? kelvinToHex(w.kelvinWarm) : theme.ui?.sun ?? '#ffd166'), fxOf(theme).lightColor || (w.kelvinCool ? kelvinToHex(w.kelvinCool) : theme.ui?.['accent-secondary'] ?? '#b4c3f3'));
    const sun = sunAt(place, latest(m).time), sky = skyFor(theme, sun);
    layer.setSun(sunLocal(sun.azimuth, sun.altitude), sun.altitude, fx.blueHour);
    layer.setSky(sky.fog, sky.horizon, sky.sky);
    layer.setAerialSun(sunwardFor(fx.aerial, sun, warm(theme), qualityLevel(m)));
    layer.setTime(0.4, nightLights(theme, sun));
    windowsOf.get(m)?.setWindowsElsewhere(layer.drawsWindows);
  };
  if (has) { has.setAerial(fx.aerial); dress(has); has.restyle(); showKept(m, 'three:volumes'); if (!m.getLayer('three:volumes') && m.getStyle()) m.addLayer(has, under); return; }
  const { VolumesLayer } = await import('../../three/volumes-layer');
  if (volumesOf.get(m) || !m.getStyle()) return;
  const layer = new VolumesLayer(`${place.id}/buildings`, `${place.id}/building-parts`, fx.aerial);
  dress(layer);
  m.addLayer(layer, under);
  volumesOf.set(m, layer); layer.setHidden(hidden.get(m)?.ids ?? []);
  // The theme's light was written before this layer existed (it
  // comes with the buildings' zoom); its own numbers (the Sun's colour, the bounce, the haze) are given now, not at the
  // next change of time or theme (a dynamic import: map/realism-light reads volumesOf from here)
  void import('../realism-light').then((r) => { if (volumesOf.get(m) === layer) r.applyRealismLight(m, place, theme, sunAt(place, latest(m).time), latest(m).time); });
}
