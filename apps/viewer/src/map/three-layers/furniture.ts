import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';
import { discFromFx, discKey, inDisc } from '../../core/disc-clip';
import { dataUrl as sourceUrl } from '@orizont3d/data/data';

/** Street furniture from OSM: while fx.furniture is on and the place has its mapped furniture. */
const builtDisc = new WeakMap<MLMap, string>();
export const furnitureOf = new WeakMap<MLMap, import('../../three/furniture-layer').FurnitureLayer>();
export async function setFurniture(m: MLMap, place: Place, theme: Theme, before?: string) {
  const on = fxOf(theme).furniture;
  const disc = discFromFx(fxOf(theme));
  if (furnitureOf.get(m) && builtDisc.get(m) !== discKey(disc)) { if (m.getLayer('three:furniture')) m.removeLayer('three:furniture'); furnitureOf.delete(m); }
  const has = furnitureOf.get(m);
  if (!on || !place.sources.furniture) { if (has && m.getLayer('three:furniture')) m.removeLayer('three:furniture'); furnitureOf.delete(m); return; }
  if (has) { if (!m.getLayer('three:furniture')) m.addLayer(has, before); return; }
  const fc = await fetch(sourceUrl(place.sources.furniture.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null) as { features: { geometry: { coordinates: [number, number] }; properties: { kind: import('../../three/furniture-layer').FurnitureKind; rot?: number; backrest?: boolean } }[] } | null;
  if (!fc?.features.length || furnitureOf.get(m) || !m.getStyle()) return;
  const { FurnitureLayer } = await import('../../three/furniture-layer');
  builtDisc.set(m, discKey(disc));
  const layer = new FurnitureLayer(fc.features.filter((f) => inDisc(disc, f.geometry.coordinates[0], f.geometry.coordinates[1])).map((f) => ({ lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], kind: f.properties.kind, rot: f.properties.rot, backrest: f.properties.backrest })));
  m.addLayer(layer, before);
  furnitureOf.set(m, layer);
}
