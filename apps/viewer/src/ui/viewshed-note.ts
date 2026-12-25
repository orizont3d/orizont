// The live viewshed in the app: the spot to look from, and the inspector's line (what is being computed, or what came
// out, from where and on what).
import type { ViewshedInfo, ViewshedSpot } from '../map/viewshed-layer';
import { parseViewshedVariant } from '../core/viewshed-look';
import type { Lang, Place } from '../core/types';

import { text } from '../i18n';
/** The spot of the live viewshed (N9): a summit picked in the peaks layer, else the point a click picked (the Sight
 *  module's variant), else the place's first viewpoint; none without the Sight module (or a picked summit) or a
 *  raster terrain. */
export function viewshedSpotFor(place: Place, modules: string[], variant: string | undefined, eye: number, lang: Lang, peak?: string): ViewshedSpot | null {
  const terrain = place.sources.terrain;
  if (!terrain || terrain.kind !== 'raster-dem') return null;
  const summit = modules.includes('varfuri') ? parseViewshedVariant(peak) : undefined;
  if (summit) return { ...summit, eye, label: text(lang, 'map.chosenSummit'), tiles: terrain.url };
  if (!modules.includes('vedere')) return null;
  const picked = parseViewshedVariant(variant);
  if (picked) return { ...picked, eye, label: text(lang, 'map.chosenPoint'), tiles: terrain.url };
  const vp = place.viewpoints?.[0];
  return vp ? { lng: vp.lon, lat: vp.lat, eye: vp.height, label: vp.name[lang], tiles: terrain.url } : null;
}

/** The live viewshed's line in the inspector: what is being computed, or what came out and on which terrain. */
export function viewshedNote(info: ViewshedInfo | null, lang: 'ro' | 'en', radiusKm: number): string | undefined {
  if (!info) return undefined;
  const { spot } = info;
  if (info.error) return text(lang, 'map.theLiveViewCouldNot', { error: info.error });
  if (info.km2 === null) return text(lang, 'map.computingTheViewFromEye', { label: spot.label, eye: spot.eye });
  const share = Math.round((info.share ?? 0) * 100), cell = Math.round(info.mpp ?? 0);
  const miss = info.missing ? (text(lang, 'map.terrainTilesDidNotLoad', { missing: info.missing })) : '';
  return text(lang, 'map.liveFromEyeMKm2', { label: spot.label, eye: spot.eye, km2: Math.round(info.km2), radiusKm, share, cell, miss });
}
