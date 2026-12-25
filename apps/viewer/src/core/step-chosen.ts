// The step's one object (point F14, the wireframe's yellow object): a story step names a building by its id, or by a
// point inside it, and the map lights that building in the theme's accent. Finding the building under a point is plain
// geometry, here, so it is tested without a map.
import type { Geometry } from 'geojson';

type Pt = [number, number];

/** Even-odd test over every ring of a polygon (holes count). */
function inRings(rings: Pt[][], x: number, y: number): boolean {
  let inside = false;
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Shoelace area of the outer ring, in square degrees (only compared between neighbours). */
const ringArea = (r: Pt[]) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]); return Math.abs(a / 2); };

/**
 * The id of the building whose footprint holds lng/lat; with several (a building in a courtyard of another), the
 * smallest. Null when none does: nothing is lit rather than a wrong building.
 */
export function buildingIdAt(features: { id: string; geometry: Geometry }[], lng: number, lat: number): string | null {
  let best: string | null = null, bestArea = Infinity;
  for (const f of features) {
    const g = f.geometry;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    for (const p of polys) {
      const rings = p as Pt[][];
      if (!rings.length || !inRings(rings, lng, lat)) continue;
      const a = ringArea(rings[0]);
      if (a < bestArea) { bestArea = a; best = f.id; }
    }
  }
  return best;
}

/** What a step names: a building id is used as is; a point is resolved against the buildings loaded on the map. */
export function chosenTarget(chosen: string | [number, number] | undefined): { id: string } | { at: Pt } | null {
  if (!chosen) return null;
  if (typeof chosen === 'string') return chosen ? { id: chosen } : null;
  return { at: chosen };
}
