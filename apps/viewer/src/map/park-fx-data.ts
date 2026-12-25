// The data the effects share, read once per place: the hero car park's footprint (utopia-hero.geojson), every
// surface car park (the utopia candidates of kind 'parking', read from utopia.pmtiles at its lowest zoom, where the
// 4 tiles hold all 454 of them, one per OSM id) and the manifest's numbers. Nothing here is drawn.
import { PMTiles } from 'pmtiles';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { dataUrl } from '@orizont3d/data/data';
import { carParksOf, type CarPark } from '../core/park-fx-common';
import type { Place } from '../core/types';

const cache = new Map<string, Promise<unknown>>();
function once<T>(key: string, make: () => Promise<T>): Promise<T> {
  let p = cache.get(key) as Promise<T> | undefined;
  if (!p) { p = make(); cache.set(key, p); }
  return p;
}

/** The hero car park's polygons ([lng, lat] rings), empty when the place has none. */
export const heroPolygons = (place: Place, src?: string) => once(`hero:${place.id}:${src ?? ''}`, async () => {
  // 17:50: a step may name its hero (the Kaufland car park in Mărăști, utopia-first.geojson).
  const gj = await fetch(dataUrl(src ?? `data/${place.id}/utopia-hero.geojson`)).then((r) => (r.ok ? r.json() : null)).catch(() => null) as { features?: { geometry: { type: string; coordinates: unknown } }[] } | null;
  return (gj?.features ?? []).flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates as number[][][]] : f.geometry.type === 'MultiPolygon' ? (f.geometry.coordinates as number[][][][]) : []));
});

/** The place's manifest entry for a source (its stats, source and licence), null when missing. */
export const manifestOf = (place: Place) => once(`manifest:${place.id}`, () => fetch(dataUrl(`data/${place.id}/manifest.json`)).then((r) => (r.ok ? r.json() : null)).catch(() => null) as Promise<Record<string, { stats?: Record<string, unknown>; source?: string; license?: string }> | null>);
export const statsOf = async (place: Place, key: string) => (await manifestOf(place))?.[key]?.stats ?? {};

const tileX = (lon: number, z: number) => Math.floor(((lon + 180) / 360) * 2 ** z);
const tileY = (lat: number, z: number) => { const l = (lat * Math.PI) / 180; return Math.floor(((1 - Math.log(Math.tan(l) + 1 / Math.cos(l)) / Math.PI) / 2) * 2 ** z); };

/** Every surface car park of the place (empty without a utopia source). */
export const carParks = (place: Place) => once(`parks:${place.id}`, async (): Promise<CarPark[]> => {
  const src = place.sources?.utopia as { url?: string } | undefined;
  if (!src?.url) return [];
  try {
    const pm = new PMTiles(dataUrl(src.url));
    const h = await pm.getHeader();
    const z = h.minZoom, feats: { properties: Record<string, unknown>; geometry: { type: string; coordinates: unknown } }[] = [];
    for (let x = tileX(h.minLon, z); x <= tileX(h.maxLon, z); x++) for (let y = tileY(h.maxLat, z); y <= tileY(h.minLat, z); y++) {
      const t = await pm.getZxy(z, x, y);
      const layer = t && new VectorTile(new PbfReader(new Uint8Array(t.data))).layers.candidates;
      if (!layer) continue;
      for (let i = 0; i < layer.length; i++) { const f = layer.feature(i); if (f.properties.kind === 'parking') feats.push(f.toGeoJSON(x, y, z) as never); }
    }
    return carParksOf(feats);
  } catch { return []; }
});

/** The place's wind snapshot (Open-Meteo, data/<place>/wind.json): the direction it blows from and its speed; null
 *  when the place has none. */
export const windOf = (place: Place) => once(`wind:${place.id}`, () => fetch(dataUrl(`data/${place.id}/wind.json`)).then((r) => (r.ok ? r.json() : null)).catch(() => null) as Promise<{ direction_deg?: number; speed_kmh?: number; time?: string } | null>);

type GJ = { features?: { geometry: { type: string; coordinates: unknown }; properties?: Record<string, unknown> }[] };
/** A GeoJSON file of the data folder, read once (null when missing). */
export const geojsonOf = (url: string) => once(`gj:${url}`, () => fetch(dataUrl(url)).then((r) => (r.ok ? r.json() : null)).catch(() => null) as Promise<GJ | null>);
