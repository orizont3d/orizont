import { type Map as MLMap } from 'maplibre-gl';
import { type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';
import { hideOrDrop, showKept } from '../clip-plan';
import { fxOff } from '../fx-off';
import { sunAt } from '../atmosphere';
import { latest } from './road-effects';
import { cloudLookAt } from './real-weather-flags';
import { cloudTint } from './cloud-tint';
import { cloudsOf } from './chosen-edges';
import { clockNow } from '../style-layers';
import { raiseOfficialEdges, setOfficialFlood } from '../official-flood';
import { withFloodWater, setFloodBank } from '../flood-water';

/** Reflections in real water: while fx.reflections is on, inside the basemap's water only. */
export const reflectionsOf = new WeakMap<MLMap, import('../../three/reflection-layer').ReflectionLayer>();
export async function setReflections(m: MLMap, theme: Theme, before?: string) {
  // Which official flood scenario the step shows (fx.officialFlood), set with the water drawn inside it.
  setOfficialFlood(m, theme, before);
  // fx.floodWater (only with ?f=apa-z26): inside the extent, the surface with visible depth, and its wet bank.
  const look = fxOf(theme).reflections, water = fxOff('water') ? { ...fxOf(theme).waterMirror, enabled: false } : withFloodWater(m, theme, fxOf(theme).waterMirror);
  setFloodBank(m, theme, water, before);
  const has = reflectionsOf.get(m);
  // Fx.waterMirror (the bright mirror) is drawn by the same layer, from the same water and mirrored city.
  if (!look.enabled && !water.enabled) { hideOrDrop(m, 'three:reflections', fxOff('water') ? 'reflections' : ['reflections', 'waterMirror'], () => { if (has && m.getLayer('three:reflections')) m.removeLayer('three:reflections'); reflectionsOf.delete(m); }); return; }
  // The real sun of the place and moment: the mirror's glint (at blue hour, the afterglow's direction). The clip's
  // clock when one runs (applyTime keeps it), not the page's: a step that turns the mirror on in the middle of a clip
  // starts with the clip's sun and clouds.
  const now = clockNow.get(m) ?? latest(m).time;
  const sun = sunAt(latest(m).place, now);
  // The cloud layer's field of the moment, so the mirror holds the clouds that are in the sky (its origin asked
  // when the mirror is rebuilt: the layer re-centres as the map moves).
  const clouds = cloudLookAt(theme, latest(m).place, now), cloudColour = cloudTint(theme, sun), cloudOrigin = () => cloudsOf.get(m)?.centreLngLat() ?? null;
  if (has) { has.setLook(look); has.setWater(water); has.setSun(sun); has.setClouds(clouds, cloudColour, cloudOrigin); showKept(m, 'three:reflections'); if (!m.getLayer('three:reflections')) m.addLayer(has, before); if (water.enabled && water.extent) raiseOfficialEdges(m, before); return; }
  const { ReflectionLayer } = await import('../../three/reflection-layer');
  if (reflectionsOf.get(m) || !m.getStyle()) return;
  const layer = new ReflectionLayer(look, water);
  layer.setSun(sun);
  layer.setClouds(clouds, cloudColour, cloudOrigin);
  m.addLayer(layer, before);
  reflectionsOf.set(m, layer);
  // The official extent's outline stays over the water drawn inside it.
  if (water.enabled && water.extent) raiseOfficialEdges(m, before);
}
