// The floors of an interior stacked in 3D: each feature's outline as line segments at its floor's height. The
// heights are schematic (FLOOR_M a floor, level 0 just above the ground); underground floors go below it.

export const FLOOR_M = 5;

export interface IndoorFeature { geometry: { type: string; coordinates: unknown }; properties: { levels?: number[]; kind?: string } }

/** The height of a floor in metres. */
export const floorZ = (level: number) => level * FLOOR_M + 0.5;

/** The outlines' segments per floor: lng/lat pairs [a, b] of every ring and line, once for each floor the feature is on. */
export function outlinesByFloor(features: IndoorFeature[]): Map<number, [number, number][][]> {
  const out = new Map<number, [number, number][][]>();
  const lines = (g: IndoorFeature['geometry']): [number, number][][] => {
    const c = g.coordinates as never;
    if (g.type === 'LineString') return [c];
    if (g.type === 'MultiLineString' || g.type === 'Polygon') return c;
    if (g.type === 'MultiPolygon') return (c as [number, number][][][]).flat();
    return [];
  };
  for (const f of features) {
    const ls = lines(f.geometry);
    if (!ls.length) continue;
    for (const level of f.properties.levels ?? []) {
      const list = out.get(level) ?? [];
      list.push(...ls);
      out.set(level, list);
    }
  }
  return out;
}
