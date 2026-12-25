// The VIVO! car park reads as a hollow of asphalt, the park as a carpet laid on it. The sun's azimuth is real
// (suncalc); the band is a drawing ('illustrative' in the method line). Pure: the edges with their facing, as GeoJSON
// lines MapLibre offsets inwards (map side in fx/apply.ts).
import type { Feature, FeatureCollection, LineString } from 'geojson';

export interface PressedZoneLook { enabled: boolean; /** GeoJSON with the zone's polygon(s), a data path. */ src: string; mode: 'pressed' | 'raised'; /** Band width (m). */ width: number; /** Darkness / lightness at most, 0..1. */ strength: number }
export const PRESSED_ZONE: PressedZoneLook = { enabled: false, src: '', mode: 'pressed', width: 9, strength: 0.55 };

type Ring = [number, number][];
/** Twice the signed area in a local metric frame (lng scaled by cos lat): > 0 counter-clockwise. */
export function signedArea(ring: Ring): number {
  const k = Math.cos((ring[0][1] * Math.PI) / 180);
  let a = 0;
  for (let i = 0; i < ring.length - 1; i++) a += ring[i][0] * k * ring[i + 1][1] - ring[i + 1][0] * k * ring[i][1];
  return a;
}

/** The ring's edges, clockwise (so the inside is on each line's right, MapLibre's positive line-offset), each with
 *  `facing` -1..1: the cosine between its outward normal and the direction of the sun (azimuth from north, clockwise)
 *  and `tone` the band's sign: -1 dark, +1 light (pressed: dark on the sunward edges). */
export function zoneEdges(rings: Ring[], azimuth: number, mode: PressedZoneLook['mode']): FeatureCollection<LineString> {
  const sx = Math.sin((azimuth * Math.PI) / 180), sy = Math.cos((azimuth * Math.PI) / 180);
  const features: Feature<LineString>[] = [];
  for (const raw of rings) {
    if (raw.length < 4) continue;
    const ring = signedArea(raw) > 0 ? [...raw].reverse() : raw;
    const k = Math.cos((ring[0][1] * Math.PI) / 180);
    for (let i = 0; i < ring.length - 1; i++) {
      const [a, b] = [ring[i], ring[i + 1]];
      const dx = (b[0] - a[0]) * k, dy = b[1] - a[1], L = Math.hypot(dx, dy);
      if (L === 0) continue;
      // Clockwise: the outward normal is on the left of the direction of travel.
      const nx = -dy / L, ny = dx / L;
      const facing = nx * sx + ny * sy;
      const tone = (mode === 'pressed' ? -1 : 1) * Math.sign(facing);
      features.push({ type: 'Feature', properties: { facing, tone, weight: Math.abs(facing) }, geometry: { type: 'LineString', coordinates: [a, b] } });
    }
  }
  return { type: 'FeatureCollection', features };
}

/** Metres to MapLibre pixels at zoom z and latitude (512 px tiles). */
export const metresToPx = (m: number, z: number, lat: number) => m / ((40075016.686 * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** z));
