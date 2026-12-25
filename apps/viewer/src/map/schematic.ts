// The schematic network's morph on the map: while the module `retea` is on, its source follows the clip's
// progress (core/schematic-morph.ts), point by point between the geographic and the octilinear drawing. Loaded on
// demand (not in the entry).
import type { Map as MLMap } from 'maplibre-gl';
import type { FeatureCollection } from 'geojson';
import { dataUrl } from '@orizont3d/data/data';
import { morph, morphNow, onMorph } from '@orizont3d/core/schematic-morph';
import type { Place } from '../core/types';
import { putGeoJson } from './geojson-source';

const cache = new Map<string, Promise<FeatureCollection | null>>();

export async function setSchematic(m: MLMap, place: Place, on: boolean) {
  if (!on) { onMorph(null); return; }
  const url = place.sources['transit-schematic']?.url;
  if (!url) return;
  if (!cache.has(url)) cache.set(url, fetch(dataUrl(url)).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  const fc = await cache.get(url)!;
  if (!fc) return;
  const draw = (k: number) => { if (m.getSource('transit-schematic')) putGeoJson(m, 'transit-schematic', morph(fc, k)); };
  onMorph(draw);
  draw(morphNow());
}
