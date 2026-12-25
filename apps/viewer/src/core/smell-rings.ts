// Smell isochrones: around each source of smell, rings that stretch and
// drift downwind with the hour's real wind; the number of rings is the source's intensity. A MODEL of
// dispersion after the wind, not a measurement: the layer says so. Pure; map/smell-rings.ts draws it.
import type { Feature, FeatureCollection, Polygon } from 'geojson';

export type Family = 'flowers' | 'bread' | 'malt' | 'waste';
/** Okabe-Ito, apart for every eye. */
export const FAMILY_COLOUR: Record<Family, string> = { flowers: '#CC79A7', bread: '#E69F00', malt: '#0072B2', waste: '#D55E00' };
/** The first ring's radius in metres: a flowering tree is smelt close, a landfill far. */
export const BASE_M: Record<Family, number> = { flowers: 25, bread: 45, malt: 220, waste: 450 };

export interface Source { lng: number; lat: number; family: Family; intensity: number; how: string; months?: number[]; tier?: string; profile?: string }
export interface Wind { kmh: number; from: number }

const M_LAT = 110540;
const mLng = (lat: number) => 111320 * Math.cos((lat * Math.PI) / 180);

/** The rings of one source: ring k (1..intensity) an ellipse of radius k x base, stretched along the wind by the wind's
 *  speed and pushed downwind; without wind, circles. 40 points each. */
export function ringsOf(s: Source, wind: Wind | null): Feature<Polygon>[] {
  const n = Math.max(0, Math.min(5, Math.round(s.intensity)));
  const base = BASE_M[s.family];
  const v = wind ? Math.min(40, Math.max(0, wind.kmh)) : 0;
  // Downwind: the wind blows FROM `from`, so the smell goes to from + 180 (degrees from north).
  const to = wind ? (((wind.from + 180) % 360) * Math.PI) / 180 : 0;
  const ux = Math.sin(to), uy = Math.cos(to);
  const out: Feature<Polygon>[] = [];
  for (let k = 1; k <= n; k++) {
    const r = base * k, stretch = 1 + v / 12, shift = r * (stretch - 1) * 0.8;
    const ring: [number, number][] = [];
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * 2 * Math.PI;
      const along = Math.cos(a) * r * stretch, across = Math.sin(a) * r;
      const x = ux * (along + shift) + uy * across, y = uy * (along + shift) - ux * across;
      ring.push([s.lng + x / mLng(s.lat), s.lat + y / M_LAT]);
    }
    out.push({ type: 'Feature', properties: { family: s.family, k, n, how: s.how }, geometry: { type: 'Polygon', coordinates: [ring] } });
  }
  return out;
}

/** Every source's rings at a moment: the flowers only in their months, the commercial profile without the
 *  non-commercial observations (and with the illustrative linden), the public one the other way round. */
export function smellRings(sources: Source[], wind: Wind | null, month: number, profile: 'public' | 'commercial'): FeatureCollection<Polygon> {
  const features: Feature<Polygon>[] = [];
  for (const s of sources) {
    if (s.intensity <= 0 || !(s.family in FAMILY_COLOUR)) continue;
    if (s.months && !s.months.includes(month)) continue;
    if (profile === 'commercial' && s.tier === 'B') continue;
    if (profile === 'public' && s.profile === 'commercial') continue;
    features.push(...ringsOf(s, wind));
  }
  return { type: 'FeatureCollection', features };
}
