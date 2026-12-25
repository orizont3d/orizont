// The map's side of fx.floodWater (core/flood-water.ts). Two things, both only on a visit that carries `?f=apa-z26`
// and on a step whose fx.waterMirror draws inside an official extent (the step turns fx.floodWater on, or the visit
// also carries `apa-z26-demo`, for a look before any story asks):
//  - the water look gets the resolved surface (`flood`), by the map's quality level and the reduced-motion choice;
//  - the wet bank, one MapLibre line layer on the official polygons of the shown scenario, under the water's layer.
// Without the flag, the look or the extent, the look passes through unchanged and the bank is taken away.
import type { LayerSpecification, Map as MLMap } from 'maplibre-gl';
import { fxOf } from '../core/fx';
import { BANK_LAYER, bankLayer, floodSurface, floodWaterDemoOn, floodWaterFlagOn } from '../core/flood-water';
import { floodSourceId } from '../core/official-flood';
import { prefersReducedMotion } from '../core/motion';
import type { Theme } from '../core/types';
import type { WaterLook } from '../core/water';
import { qualityLevel } from './quality';

/** Whether this step draws the flood surface: the look on, the flag in the link, the water inside an extent. */
export function floodWaterOn(theme: Theme, water: WaterLook, flagged = floodWaterFlagOn(), demo = floodWaterDemoOn()): boolean {
  return flagged && (fxOf(theme).floodWater.enabled || demo) && water.enabled && !!water.extent;
}

/** The water look with the flood surface for this map's quality level; the look itself when the effect is off. */
export function withFloodWater(m: MLMap, theme: Theme, water: WaterLook, flagged = floodWaterFlagOn()): WaterLook {
  if (!floodWaterOn(theme, water, flagged)) return water.flood ? { ...water, flood: null } : water;
  return { ...water, flood: floodSurface(fxOf(theme).floodWater, { level: qualityLevel(m), reduced: prefersReducedMotion() }) };
}

/** The wet bank under the water's layer (`before`: where the water's layer goes); taken away when the step has none. */
export function setFloodBank(m: MLMap, theme: Theme, water: WaterLook, before?: string) {
  if (!m.getStyle()) return;
  const spec = water.flood && water.extent && floodSourceId(m) ? bankLayer(water.extent.rp, fxOf(theme).floodWater, m.getCenter().lat) : null;
  if (m.getLayer(BANK_LAYER)) m.removeLayer(BANK_LAYER);
  if (!spec) return;
  // Under the water's own layer when it is already on the map: where two depth classes meet the band is under water.
  const under = m.getLayer('three:reflections') ? 'three:reflections' : before && m.getLayer(before) ? before : undefined;
  m.addLayer(spec as unknown as LayerSpecification, under);
}
