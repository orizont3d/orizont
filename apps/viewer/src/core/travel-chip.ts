// The chip over a drive or a flight (finish F18): the street under the car (its OSM name), the neighbourhood, the
// speed and, in the air, the height above the ground. Read live in the drive panel and per frame in the clip; a part
// the data does not know is left out, never guessed.
import type { FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import { inPolygon } from './area-stats';
import type { Lang } from './types';

/** The name of the neighbourhood whose outline holds lng/lat, or null. */
export function unitAt(units: FeatureCollection | null, lng: number, lat: number): string | null {
  const f = (units?.features ?? []).find((u) => (u.geometry?.type === 'Polygon' || u.geometry?.type === 'MultiPolygon') && inPolygon(lng, lat, u.geometry as Polygon | MultiPolygon));
  const name = f?.properties?.name;
  return typeof name === 'string' && name ? name : null;
}

export interface ChipInput { kind: 'car' | 'plane' | 'bike'; street: string | null; area: string | null; kmh: number; agl: number | null }

/** The chip's parts in reading order: street, neighbourhood, speed, then the height in the air. */
export function chipParts(c: ChipInput, lang: Lang): string[] {
  const parts: string[] = [];
  if (c.kind !== 'plane' && c.street) parts.push(c.street);
  if (c.area) parts.push(c.area);
  parts.push(`${Math.round(Math.max(0, c.kmh))} km/h`);
  if (c.kind === 'plane' && c.agl !== null) parts.push(`${lang === 'ro' ? 'la' : ''} ${Math.round(Math.max(0, c.agl))} m ${lang === 'ro' ? 'deasupra solului' : 'above the ground'}`.trim());
  return parts;
}

export const chipText = (c: ChipInput, lang: Lang) => chipParts(c, lang).join(' · ');
