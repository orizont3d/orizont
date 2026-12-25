// The flights over a place: recorded ADS-B tracks, one per aircraft per local day, anonymized by the
// pipeline; drawn as light trails on the shared clock (three/trails-layer.ts) and, faintly, as lines on the map.
import type { Feature, FeatureCollection } from 'geojson';

export { TRAILS, secondsOfDay, type TrailsLook } from './trails-look';

/** A point: lng, lat, altitude m (null unknown), ground speed m/s (null unknown), seconds of the local day. */
export type FlightPoint = [number, number, number | null, number | null, number];
export interface FlightTrack { id: string; day: string; kind: 'airline' | 'ga'; category: string | null; flight: string | null; ground: boolean; alt_max: number | null; pts: FlightPoint[] }
export interface FlightsIndex { days: string[]; per_day: Record<string, { tracks: number; aircraft: number; airline: number; points: number }>; airport?: { name?: string; ref?: string; runway?: [number, number][] } }
export interface FlightsDay { day: string; tracks: FlightTrack[] }

/** The recorded day to show for the clock's date: the same day when recorded, else the nearest recorded day. */
export function pickDay(days: string[], date: string | undefined): string | undefined {
  if (!days.length) return undefined;
  if (date && days.includes(date)) return date;
  if (!date) return days[0];
  const want = Date.parse(`${date}T00:00:00Z`);
  return [...days].sort((a, b) => Math.abs(Date.parse(`${a}T00:00:00Z`) - want) - Math.abs(Date.parse(`${b}T00:00:00Z`) - want))[0];
}

/** The low tracks near the airport, the pipeline's own rule (sources/flights_low.py, the manifest's `flights-low`):
 *  a position with a known altitude under LOW_CEILING_M (above sea level) within LOW_RADIUS_M of the runway's
 *  middle. A position without an altitude never counts. */
export const LOW_RADIUS_M = 8000;
export const LOW_CEILING_M = 3000;
const EARTH_M = 6371008.8;

/** The great-circle distance in metres (haversine, the mean Earth radius). */
export function metresBetween(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const r = Math.PI / 180, p1 = lat1 * r, p2 = lat2 * r;
  const a = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.sqrt(a));
}

/** The runway's middle (lng, lat), or undefined without a runway. */
export function runwayMiddle(runway: [number, number][] | undefined | null): [number, number] | undefined {
  return runway && runway.length >= 2 ? [(runway[0][0] + runway[1][0]) / 2, (runway[0][1] + runway[1][1]) / 2] : undefined;
}

export function isLowTrack(pts: FlightPoint[], airport: [number, number], radiusM = LOW_RADIUS_M, ceilingM = LOW_CEILING_M): boolean {
  return pts.some((p) => p[2] !== null && p[2] < ceilingM && metresBetween(airport[0], airport[1], p[0], p[1]) < radiusM);
}

/** The day's tracks as faint lines for the map (and the rows of the inspector). With the `airport` (the runway's
 *  middle), each line says whether it is a low track near it (`low` 1 / 0); without one the property is left out. */
export function tracksToGeoJSON(day: FlightsDay, generalAviation = true, airport?: [number, number]): FeatureCollection {
  const features: Feature[] = [];
  for (const t of day.tracks) {
    if (!generalAviation && t.kind !== 'airline') continue;
    if (t.pts.length < 2) continue;
    features.push({
      type: 'Feature',
      properties: { id: t.id, day: t.day, kind: t.kind, flight: t.flight, category: t.category, alt_max: t.alt_max, ground: t.ground ? 1 : 0, start: t.pts[0][4], end: t.pts[t.pts.length - 1][4], ...(airport ? { low: isLowTrack(t.pts, airport) ? 1 : 0 } : {}) },
      geometry: { type: 'LineString', coordinates: t.pts.map((p) => [p[0], p[1]]) },
    });
  }
  return { type: 'FeatureCollection', features };
}

/** 0..1 along the altitude ramp. */
export function altitudeT(alt: number | null, min: number, max: number): number {
  if (alt === null || max <= min) return 0;
  return Math.min(1, Math.max(0, (alt - min) / (max - min)));
}
