// The model's file is the place's (pipeline/sources/mobility_day.py), read once; the layer follows the map's clock
// and the real Sun (map/style-layers.ts applyTime). Loaded only for a step that asks for it.
import type { Map as MLMap } from 'maplibre-gl';
import type { Place, Theme } from '../core/types';
import { fxOf } from '../core/fx';
import { dataUrl } from '@orizont3d/data/data';
import type { MobilityData } from '../core/mobility';
import { sunAt } from './atmosphere';
import { clockSeconds } from './three-layers/clock-seconds';
import { latest } from './three-layers/road-effects';

export const MOBILITY_LAYER = 'three:mobility';
const layerOf = new WeakMap<MLMap, import('../three/mobility-layer').MobilityLayer>();
const files = new Map<string, Promise<MobilityData | null>>();

const fileOf = (url: string) => {
  if (!files.has(url)) files.set(url, fetch(dataUrl(url)).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  return files.get(url)!;
};

export function dropMobility(m: MLMap) {
  if (m.getLayer(MOBILITY_LAYER)) m.removeLayer(MOBILITY_LAYER);
  layerOf.delete(m);
}

/** The firefly look's veil (map/firefly.ts) darkens what is under it: the movement stays over it, so at night it is
 *  light on the dark. The veil is put back on top with every change of look, so the order is checked on every tick. */
function overVeil(m: MLMap) {
  const order = m.getLayersOrder(), veil = order.indexOf('fx:firefly-veil'), own = order.indexOf(MOBILITY_LAYER);
  if (own >= 0 && veil > own) m.moveLayer(MOBILITY_LAYER);
}

/** The layer on the map's clock and under its Sun (called with every tick of the clock). */
export function tickMobility(m: MLMap, place: Place, t?: string) {
  const sun = sunAt(place, t);
  overVeil(m);
  layerOf.get(m)?.setMoment(clockSeconds(place, t), { azimuth: sun.azimuth, altitude: sun.altitude });
}

export async function setMobility(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = fxOf(theme).mobility;
  if (!look.enabled) { dropMobility(m); return; }
  const has = layerOf.get(m);
  if (has) { has.setLook(look); if (!m.getLayer(MOBILITY_LAYER) && m.getStyle()) m.addLayer(has, before); tickMobility(m, place, latest(m).time); return; }
  const [data, { MobilityLayer }] = await Promise.all([fileOf(`data/${place.id}/${look.src}`), import('../three/mobility-layer')]);
  if (!data || layerOf.get(m) || !m.getStyle() || !fxOf(latest(m).theme ?? theme).mobility.enabled) return;
  const layer = new MobilityLayer(place.center as [number, number], look);
  layer.setData(data);
  m.addLayer(layer, before);
  layerOf.set(m, layer);
  m.once('idle', () => overVeil(m));
  tickMobility(m, place, latest(m).time);
}
