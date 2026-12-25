import { hidden } from './maquettes';
import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { type OdModule } from '../../core/module';
import { fxOf } from '../../core/fx';
import { drawnStyle } from '../../core/building-style';
import { chosenEdgesOf, windowsOf } from './chosen-edges';
import { windowKelvin } from './window-kelvin';
import { roadEffects } from './road-effects';
import { orderThree } from './order-three';
import { liftWindows } from '../lift-windows';
import { windowsOn } from './window-kelvin';
import { volumesOf } from './volumes';

export async function setWindows(m: MLMap, place: Place, theme: Theme, modules: OdModule[], before?: string) {
  const fx = theme.effects ?? [];
  // The building style kit (fx.buildingStyle) is drawn by this layer too.
  const styleOn = drawnStyle(fxOf(theme).buildingStyle, fxOf(theme).extrusion.mode) !== 'off';
  const want = (fx.includes('windows') || fx.includes('traffic') || fx.includes('lamps') || fxOf(theme).ink.enabled || fxOf(theme).edges.enabled || styleOn) && modules.some((mod) => mod.requires.includes('buildings') && mod.id === 'cladiri-3d');
  const has = m.getLayer('three:city');
  if (!want) { if (has) m.removeLayer('three:city'); windowsOf.delete(m); return; }
  const live = windowsOf.get(m);
  if (has && live) {
    // Another theme on the same map: new light colours, windows on or off, the look tokens and the ink.
    live.setColors({ warm: fxOf(theme).lightColor || (theme.ui?.sun ?? '#ffd166'), cool: fxOf(theme).lightColor || (theme.ui?.['accent-secondary'] ?? '#b4c3f3') }, windowsOn(theme));
    windowKelvin(live, theme);
    live.setLook(fxOf(theme));
    live.setInk(fxOf(theme).ink.enabled ? fxOf(theme).ink : null);
    live.setBuildingStyle(fxOf(theme).buildingStyle, fxOf(theme).extrusion.mode);
    live.setWindowsElsewhere(!!volumesOf.get(m)?.drawsWindows);
    // AddModules removes and adds the module's layers again whenever a step changes their variant, and puts them
    // before the first label, which is ABOVE this layer; the windows write no depth, so the buildings' extrusion drawn
    // after them covered every window. Back above the modules (and the fog and the bloom back over the windows) on
    // every call.
    if (liftWindows(m)) orderThree(m, before);
    return;
  }
  if (has) return;
  try {
    const { CityLayer } = await import('../../three/city-layer');
    if (m.getLayer('three:city') || !m.getStyle()) return;
    const layer = new CityLayer(`${place.id}/buildings`, { warm: fxOf(theme).lightColor || (theme.ui?.sun ?? '#ffd166'), cool: fxOf(theme).lightColor || (theme.ui?.['accent-secondary'] ?? '#b4c3f3'), edge: theme.ui?.['border-strong'] ?? '#1f5a66' }, roadEffects(theme, m), windowsOn(theme));
    layer.setLook(fxOf(theme));
    layer.setInk(fxOf(theme).ink.enabled ? fxOf(theme).ink : null);
    layer.setBuildingStyle(fxOf(theme).buildingStyle, fxOf(theme).extrusion.mode);
    windowKelvin(layer, theme);
    layer.setWindowsElsewhere(!!volumesOf.get(m)?.drawsWindows);
    m.addLayer(layer, before);
    windowsOf.set(m, layer);
    // The buildings a maquette replaces, hidden here too when
    // the windows come after the maquettes (as the volumes layer does)
    layer.setHidden(hidden.get(m)?.ids ?? []);
    const pick = chosenEdgesOf.get(m);
    if (pick) layer.setChosen(pick.id, pick.color, pick.width);
    // The fog and the bloom stay over the windows, the traffic and the lamps.
    orderThree(m, before);
  } catch (e) { console.warn('lit windows unavailable', e); }
}
