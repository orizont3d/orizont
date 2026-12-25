import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';
import { dataUrl as sourceUrl } from '@orizont3d/data/data';

/** Cabins on the real aerialways: while fx.lifts is on and the place has its OSM aerialways. */
export const liftsOf = new WeakMap<MLMap, import('../../three/lifts-layer').LiftsLayer>();
export async function setLifts(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = fxOf(theme).lifts;
  const has = liftsOf.get(m);
  if (!look.enabled || !place.sources.aerialways) { if (has && m.getLayer('three:lifts')) m.removeLayer('three:lifts'); liftsOf.delete(m); return; }
  const color = look.color || theme.ui?.['accent-graphic'] || theme.palette.accent;
  if (has) { has.setLook(look, color); if (!m.getLayer('three:lifts')) m.addLayer(has, before); return; }
  const fc = await fetch(sourceUrl(place.sources.aerialways.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null) as { features: { geometry: { coordinates: [number, number][] }; properties: { kind: import('../../core/lifts').LiftKind } }[] } | null;
  if (!fc?.features.length || liftsOf.get(m) || !m.getStyle()) return;
  const { LiftsLayer } = await import('../../three/lifts-layer');
  const layer = new LiftsLayer(fc.features.map((f) => ({ kind: f.properties.kind, coords: f.geometry.coordinates })), look, color);
  m.addLayer(layer, before);
  liftsOf.set(m, layer);
}
