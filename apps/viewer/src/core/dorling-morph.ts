// The Dorling cartogram's transition, pure. The units' real outlines first (dorling-units.geojson), then they fade
// while each circle grows from its own unit (its centroid, the radius of its real area: `from`, `from_r_m` in
// dorling.geojson, pipeline/cartogram/dorling.py) to its cartogram place (centre, r_m), centre and radius interpolated
// per frame; then the circles stay still with their labels to the end of the step. Under reduced motion nothing moves:
// the outlines crossfade to the final circles over the same window. Times are seconds into the step.

export interface DorlingTiming { grow?: [number, number]; outline?: [number, number]; morph?: [number, number]; labels?: boolean }
export interface DorlingPhase { /** The circles' place between their units (0) and the cartogram (1). */ k: number; /** The circles' opacity 0..1. */ circles: number; /** The unit outlines' opacity 0..1. */ outline: number; /** The labels' opacity 0..1. */ label: number }

/** The outlines' own fade in at the step's start (s). */
export const OUTLINE_IN = 0.4;
/** The labels' fade in once the circles are still (s). */
export const LABEL_IN = 0.4;

const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const span = (r: [number, number] | undefined, u: number) => (r ? smooth((u - r[0]) / Math.max(0.01, r[1] - r[0])) : 1);

/** The phase `u` seconds into the step. With `morph` (v2): outlines, then the morph, then still with labels. With
 *  only `grow` (v1, kept): the circles fade in in place, labels with them, outlines only if `outline` is set. */
export function dorlingPhase(d: DorlingTiming, u: number, reduced = false): DorlingPhase {
  const labelsOn = d.labels ?? true;
  if (d.morph) {
    const [m0, m1] = d.morph;
    const label = labelsOn ? span([m1, m1 + LABEL_IN], u) : 0;
    const fadeIn = span([0, OUTLINE_IN], u);
    // Reduced: no move, no growth; the outlines go out as the final circles come in, on the morph's window.
    if (reduced) return { k: 1, circles: span(d.morph, u), outline: fadeIn * (1 - span(d.morph, u)), label };
    return { k: span(d.morph, u), circles: span([m0, m0 + 0.25 * (m1 - m0)], u), outline: fadeIn * (1 - span(d.outline ?? d.morph, u)), label };
  }
  const s = span(d.grow, u);
  return { k: 1, circles: s, outline: d.outline ? span([0, OUTLINE_IN], u) * (1 - span(d.outline, u)) : 0, label: labelsOn ? s : 0 };
}

/** When the circles are still from (s into the step): the morph's end, the grow's end, or 0. */
export function stillFrom(d: DorlingTiming): number { return d.morph ? d.morph[1] : d.grow ? d.grow[1] : 0; }

/** One circle at `k`: centre and radius interpolated linearly (k is already eased). */
export function morphCircle(from: [number, number], fromR: number, to: [number, number], toR: number, k: number): { centre: [number, number]; r: number } {
  const c = Math.min(1, Math.max(0, k));
  return { centre: [from[0] + (to[0] - from[0]) * c, from[1] + (to[1] - from[1]) * c], r: fromR + (toR - fromR) * c };
}

const M_LAT = 110574;
/** The circle's ring (closed, `n` vertices), on the pipeline's local plane: metres to degrees with the longitude
 *  scale at `lat0` (the pipeline's: Cluj-Napoca's centroid), as dorling.py draws the final circles. */
export function circleRing(centre: [number, number], r: number, lat0: number, n = 72): [number, number][] {
  const k = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = (2 * Math.PI * i) / n;
    out.push([centre[0] + (r * Math.cos(t)) / k, centre[1] + (r * Math.sin(t)) / M_LAT]);
  }
  return out;
}

export interface DorlingProps { siruta: string; name: string; pop: number; r_m: number; centre: [number, number]; from?: [number, number]; from_r_m?: number }
type Feat = { type: 'Feature'; properties: DorlingProps; geometry: { type: 'Polygon'; coordinates: [number, number][][] } };

/** The circles at `k`. At k = 1 (or a unit without `from`: no start, so no move, null over wrong) the published
 *  polygon itself; otherwise rebuilt from the interpolated centre and radius. */
export function circlesAt(features: Feat[], k: number): Feat[] {
  const cluj = features.find((f) => f.properties.siruta === '54975');
  const lat0 = cluj?.properties.from?.[1] ?? features.reduce((a, f) => a + f.properties.centre[1], 0) / Math.max(1, features.length);
  return features.map((f) => {
    const p = f.properties;
    if (k >= 1 || !p.from || p.from_r_m == null) return f;
    const c = morphCircle(p.from, p.from_r_m, p.centre, p.r_m, k);
    return { ...f, geometry: { type: 'Polygon', coordinates: [circleRing(c.centre, c.r, lat0)] } };
  });
}
