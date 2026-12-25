// The transit network between its geographic and its schematic drawing: each stretch between two
// stations carries both geometries resampled alike (pipeline/sources/schematic.py), so a morph is a point-by-point
// blend; the stations move with it. Pure; the export sets the progress frame by frame, the map listens.
import type { Feature, FeatureCollection } from 'geojson';

/** The network at progress k: 0 geographic, 1 schematic (the feature's own geometry), eased in between. */
export function morph(fc: FeatureCollection, k: number): FeatureCollection {
  const t = Math.min(1, Math.max(0, k));
  const e = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
  const lerp = (g: number[], s: number[]) => [g[0] + (s[0] - g[0]) * e, g[1] + (s[1] - g[1]) * e];
  return {
    type: 'FeatureCollection',
    features: fc.features.map((f): Feature => {
      const geo = (f.properties as { geo?: number[] | number[][] } | null)?.geo;
      if (!geo) return f;
      if (f.geometry.type === 'LineString') return { ...f, geometry: { type: 'LineString', coordinates: f.geometry.coordinates.map((c, i) => lerp((geo as number[][])[i] ?? c, c)) } };
      if (f.geometry.type === 'Point') return { ...f, geometry: { type: 'Point', coordinates: lerp(geo as number[], f.geometry.coordinates) } };
      return f;
    }),
  };
}

/** The clip's progress, set by the export each frame (null: the map shows the schematic as it is). */
let current: number | null = null;
let listener: ((k: number) => void) | null = null;
export function setMorph(k: number | null) { if (k === current) return; current = k; listener?.(k ?? 1); }
export const morphNow = () => current ?? 1;
export function onMorph(fn: ((k: number) => void) | null) { listener = fn; }
