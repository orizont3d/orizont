import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { type OdModule } from '../../core/module';
import { fxOf } from '../../core/fx';
import { fxOff } from '../fx-off';
import { GREY } from './chosen-edges';
import { hidden } from './maquettes';
import { sunAt } from '../atmosphere';
import { latest } from './road-effects';
import { sunLocal } from '../../core/ink';
import { litAltitude } from '../../core/light';

/** The facade textures: while the buildings in 3D are on and the theme turns fx.facades on (not in ink). */
export const facadesOf = new WeakMap<MLMap, import('../../three/facade-layer').FacadeLayer>();
export async function setFacades(m: MLMap, place: Place, theme: Theme, modules: OdModule[], before?: string) {
  const fx = fxOf(theme);
  const want = fx.facades.enabled && !fx.ink.enabled && !fxOff('facades') && modules.some((mod) => mod.id === 'cladiri-3d') && !!place.sources.buildings;
  const has = facadesOf.get(m);
  if (!want) { if (has && m.getLayer('three:facades')) m.removeLayer('three:facades'); facadesOf.delete(m); return; }
  const f = fx.facades;
  // The facades under the roofs layer,
  // whose wall skins (the scan) sit 0.25 m out and write no depth; drawn after them, the facades covered them.
  before = m.getLayer('three:roofs') ? 'three:roofs' : before;
  const look = { ramp: (fx.extrusion.mode === 'mono' || fx.extrusion.mode === 'grey') ? null : theme.palette.ramp, mono: (fx.extrusion.mode === 'grey' ? GREY : fx.extrusion.color) || theme.palette.ramp[theme.palette.ramp.length - 1], tagColours: fx.roofs.enabled && fx.roofs.tagColours,
    generic: f.generic, types: f.types, scale: f.scale, strength: f.strength, minZoom: f.minZoom, roofs: (fx.roofs.enabled ? (fx.roofs.parts ? 'parts' : 'roofs') : 'off') as 'off' | 'roofs' | 'parts', aerial: fx.aerial };
  if (has) { has.setLook(look); if (!m.getLayer('three:facades') && m.getStyle()) m.addLayer(has, before); return; }
  const { FacadeLayer } = await import('../../three/facade-layer');
  if (facadesOf.get(m) || !m.getStyle()) return;
  const layer = new FacadeLayer(`${place.id}/buildings`, `${place.id}/building-parts`, look);
  const sun = sunAt(place, latest(m).time);
  layer.setSun(sunLocal(sun.azimuth, litAltitude(sun.altitude, fxOf(theme).light)));
  m.addLayer(layer, before);
  facadesOf.set(m, layer);
  layer.setHidden(hidden.get(m)?.ids ?? []);
  // The lit windows stay in front of the facades.
  if (m.getLayer('three:city')) m.moveLayer('three:city', before);
}
