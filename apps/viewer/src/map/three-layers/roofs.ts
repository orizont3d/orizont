import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { type OdModule } from '../../core/module';
import { fxOf } from '../../core/fx';
import { discFromFx } from '../../core/disc-clip';
import { fxOff } from '../fx-off';
import { GREY } from './chosen-edges';
import { glassEdge } from '../../core/building-look';
import { snowAt } from './snow-at';
import { latest } from './road-effects';
import { loadCloudSnapshot } from './real-weather-flags';
import { sunAt } from '../atmosphere';
import { sunLocal } from '../../core/ink';
import { litAltitude } from '../../core/light';

/** The roofs: while the buildings in 3D are on and the theme turns fx.roofs on. */
export const roofsOf = new WeakMap<MLMap, import('../../three/roof-layer').RoofLayer>();
export async function setRoofs(m: MLMap, place: Place, theme: Theme, modules: OdModule[], before?: string) {
  const fx = fxOf(theme);
  const want = (fx.roofs.enabled || fx.snow.cover !== 'off') && !fxOff('roofs') && modules.some((mod) => mod.id === 'cladiri-3d') && !!place.sources.buildings;
  const has = roofsOf.get(m);
  if (!want) { if (has && m.getLayer('three:roofs')) m.removeLayer('three:roofs'); roofsOf.delete(m); return; }
  const mono = fx.ink.enabled ? fx.ink.paper : (fx.extrusion.mode === 'grey' ? GREY : fx.extrusion.color) || theme.palette.ramp[theme.palette.ramp.length - 1];
  const look = { ramp: fx.ink.enabled || (fx.extrusion.mode === 'mono' || fx.extrusion.mode === 'grey') ? null : theme.palette.ramp, mono, roofColor: fx.roofs.color, vary: fx.roofs.vary, tagColours: fx.roofs.tagColours, parts: fx.roofs.parts, minZoom: fx.roofs.minZoom, ...(fx.buildingDetail.enabled && fx.realFacade.enabled && fx.buildingDetail.palette !== 'off' ? { plaster: fx.buildingDetail.palette } : {}), ...(fx.facadeShader.enabled && fx.realFacade.enabled ? { facadeShader: { enabled: true, colour: fx.facadeShader.colour } } : {}), ...(fx.simulator.enabled && fx.facadeShader.enabled && fx.realFacade.enabled ? { sim: { enabled: true, palette: fx.simulator.palette, lowH: fx.simulator.lowH, tallH: fx.simulator.tallH } } : {}),
    ...(discFromFx(fx) ? { disc: discFromFx(fx)! } : {}), guessPitched: !!(fx.roofs as { guess?: boolean }).guess, textures: fx.roofs.textures, textureScale: fx.roofs.textureScale, textureStrength: fx.roofs.textureStrength, pitched: fx.roofs.enabled, slopeSeat: !!fx.extrusion.shader, snowColor: fx.snow.color, ...(fx.seen.enabled && fx.seen.key ? { seenKey: fx.seen.key, accent: theme.palette.accent, ...(fx.seen.glass ? { edgeColor: glassEdge(theme.palette.accent) } : {}) } : {}),
    ...(fx.sightLine.enabled && fx.sightLine.target ? { target: fx.sightLine.target, targetColor: fx.sightLine.targetColor || fx.sightLine.color || theme.palette.accent } : {}),
    ...(fx.viewshedReveal.enabled && fx.viewshedReveal.seenKey ? { scanKey: fx.viewshedReveal.seenKey, scanColor: theme.palette.accent } : {}) };
  if (has) { has.setLook(look); has.setSnow(snowAt(theme, place, latest(m).time)); if (!m.getLayer('three:roofs') && m.getStyle()) m.addLayer(has, before); return; }
  const { RoofLayer } = await import('../../three/roof-layer');
  if (roofsOf.get(m) || !m.getStyle()) return;
  if (fx.snow.cover === 'real') await loadCloudSnapshot(place);
  if (roofsOf.get(m) || !m.getStyle()) return;
  const layer = new RoofLayer(`${place.id}/buildings`, `${place.id}/building-parts`, look);
  const sun = sunAt(place, latest(m).time);
  layer.setSun(sunLocal(sun.azimuth, litAltitude(sun.altitude, fxOf(theme).light)));
  layer.setSnow(snowAt(theme, place, latest(m).time));
  m.addLayer(layer, before);
  roofsOf.set(m, layer);
}
