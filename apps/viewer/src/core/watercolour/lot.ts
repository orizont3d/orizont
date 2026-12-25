// The view's data as the watercolour engine's input: the drawn paper's reading of the view (map/drawn-scene.ts:
// streets, water, green, buildings, trees in screen pixels, and the metres a pixel) turned into metres around the
// frame's centre, each feature given the engine's kind from its basemap class. Nothing is invented: a class the engine
// has no kind for is left out, and the trees are only the mapped ones and the canopy model's (as the drawn paper's).
import type { DrawnInput } from '../drawn-reveal';
import type { FeatureKind, Lot, LotFeature, Pt } from './engine/index.js';
import type { WatercolourLook } from './look';

/** The basemap's road classes (OpenMapTiles) as the engine's road kinds. */
export function roadKind(cls: string): FeatureKind | null {
  if (['motorway', 'trunk', 'primary', 'secondary'].includes(cls)) return 'road-major';
  if (['tertiary', 'minor', 'residential', 'unclassified', 'living_street', 'raceway'].includes(cls)) return 'road-minor';
  if (['service', 'track', 'busway'].includes(cls)) return 'track';
  if (['path', 'footway', 'cycleway', 'pedestrian', 'steps', 'bridleway'].includes(cls)) return 'path';
  return null;
}

/** The basemap's green classes as the engine's area kinds. */
export function greenKind(cls: string): FeatureKind | null {
  if (cls === 'wood' || cls === 'forest') return 'wood';
  if (cls === 'scrub') return 'scrub';
  if (cls === 'farmland') return 'farmland';
  if (cls === 'wetland') return 'wetland';
  if (['grass', 'meadow', 'park', 'garden', 'cemetery'].includes(cls)) return 'meadow';
  return null;
}

/** A circle of `n` points (closed by the engine), radius `r` around `c`. */
export function circle(c: Pt, r: number, n = 64): Pt[] {
  return Array.from({ length: n }, (_, i) => [c[0] + Math.cos((i / n) * Math.PI * 2) * r, c[1] + Math.sin((i / n) * Math.PI * 2) * r] as Pt);
}

/** The lot for a view: `input` read from the map, `boundaryPx` the look's boundary on the screen (null: the circle). */
export function lotFromView(input: DrawnInput, look: WatercolourLook, placeId: string, boundaryPx: Pt[] | null = null): Lot {
  const mpp = input.mpp && input.mpp > 0 ? input.mpp : 1;
  const { w, h } = input;
  const m = ([x, y]: Pt): Pt => [(x - w / 2) * mpp, (h / 2 - y) * mpp];
  const view: [number, number] = [w * mpp, h * mpp];
  const features: LotFeature[] = [];
  input.water.forEach((ring, i) => { if (ring.length >= 3) features.push({ id: `water:${i}`, kind: 'water', line: false, pts: ring.map(m) }); });
  input.green.forEach((ring, i) => {
    const kind = greenKind(input.greenClass?.[i] ?? '');
    if (kind && ring.length >= 3) features.push({ id: `green:${i}`, kind, line: false, pts: ring.map(m) });
  });
  input.roads.forEach((r, i) => {
    const kind = roadKind(r.cls);
    if (kind && r.line.length >= 2) features.push({ id: `road:${i}`, kind, line: true, pts: r.line.map(m) });
  });
  // An even pick of the buildings over the cap (the reading's own order kept).
  const step = input.buildings.length > look.maxBuildings && look.maxBuildings > 0 ? input.buildings.length / look.maxBuildings : 1;
  for (let k = 0; look.maxBuildings > 0 && Math.floor(k) < input.buildings.length; k += step) {
    const b = input.buildings[Math.floor(k)];
    if (b.ring.length >= 3) features.push({ id: `b:${b.id}`, kind: 'building', line: false, pts: b.ring.map(m) });
  }
  const trees = (input.trees ?? []).filter((t) => !t.symbol).map((t) => m(t.p));
  const from = m([w * look.cx, h * look.cy]);
  const boundary = boundaryPx && boundaryPx.length >= 3 ? boundaryPx.map(m) : circle(from, look.radius * Math.min(view[0], view[1]) / 2);
  return {
    id: `${placeId}:${look.seed}`, name: placeId, title: '', view, boundary, features, trees,
    dissolve: look.dissolve, from, maxTrees: look.maxTrees, outline: look.outline, cartouche: false,
  };
}
