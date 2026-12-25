// The official flood hazard map on a story step (module `inundatii-oficiale`, source `flood-anar`). Two things, both
// pure here:
// 1. fx.officialFlood: which of the three official scenarios (a flood of 1 in 10, 1 in 100, 1 in 1000 years) a step
//    shows, one at a time or one after the other on the clip's clock. Three separate maps shown in turn with a short
//    cross-fade, never one water that rises: a hazard map is the deepest water of a scenario, not an event in time.
// 2. the realistic water of fx.waterMirror drawn inside ONE official extent (`fx.waterMirror.extent`): its surface is
//    the official polygons and nothing else, flat (no waves), semi-transparent, without the mirrored city, the shore
//    fade or the lamps, so the realism stays in the sky it mirrors and the scenario never reads as a simulation.
// Without the data (the `flood-anar` step has not run for the place) there is nothing: no polygon, no surface, and the
// story's steps play their `fallback` (core/licence-gate.ts dataGate). Null over wrong: no extent is ever invented.
import type { Manifest } from '@orizont3d/data/manifest';
import type { Story } from './stories';
import { stepAt } from './video-timeline/step-at';
import type { WaterLook } from './water';

export type ReturnPeriod = 10 | 100 | 1000;
export const RETURN_PERIODS: ReturnPeriod[] = [10, 100, 1000];
/** The manifest layer and the map source the pipeline step writes. */
export const FLOOD_SOURCE = 'flood-anar';
/** The flood source's id on the map: the place's sources are added as `<place>/<key>` (map/style-layers.ts addSource),
 *  so a bare 'flood-anar' was never found and the water inside the official extent was never built. */
export function floodSourceId(m: { getStyle(): { sources?: Record<string, unknown> } | undefined }): string | null {
  const ids = Object.keys(m.getStyle()?.sources ?? {});
  return ids.find((k) => k === FLOOD_SOURCE) ?? ids.find((k) => k.endsWith(`/${FLOOD_SOURCE}`)) ?? null;
}
export const FLOOD_MODULE = 'inundatii-oficiale';
/** The depth class of a polygon that is flooded on the extent raster but has no depth value (pipeline NO_DEPTH). */
export const NO_DEPTH_BAND = 4;

export interface OfficialFloodLook {
  enabled: boolean;
  /** One scenario, all three (the module as it is), or 'cycle': 1 in 10 from the step's start, 1 in 100 from `lead`
   *  seconds into the step, 1 in 1000 from `lead + run`; still after that. */
  show: 'all' | 'cycle' | ReturnPeriod;
  lead: number; run: number;
  /** Seconds of the cross-fade between two scenarios (on the clip's clock; 0 = a cut). */
  fade: number;
  /** The module's own fill and outline, as shares of their opacity: under the realistic water the fill steps back and
   *  the outline stays, so the official limit is what is read. */
  fill: number; edge: number;
  /** The transparent water that RISES in each scenario's own official extent, up to the depth of its official class,
   *  over `riseSeconds` from the start of that scenario on the clip's clock; the opacity of that water (0 = off). An
   *  animation between official maps, never a model of how the water moves: the step says so. */
  rise: number; riseSeconds: number;
  /** The vertical exaggeration of the rising water (1 = true height); any other value must be said on the frame ("depth ×N"). */
  riseScale: number;
}
export const OFFICIAL_FLOOD: OfficialFloodLook = { enabled: false, show: 'all', lead: 0, run: 0, fade: 0.4, fill: 1, edge: 1, rise: 0, riseSeconds: 2, riseScale: 1 };

/** The height (m) the rising water reaches in each official depth class (pipeline BANDS): the middle of a closed class,
 *  the lower bound of the open one (over 2 m -> 2 m) so it never stands above what the map says; a polygon without a
 *  depth value stays flat (0). */
export const RISE_DEPTH_M = [0.25, 0.75, 1.5, 2, 0] as const;

/** How far up each scenario's water has risen `t` seconds into the step (0..1): each scenario rises from the moment it
 *  starts (1 in 10 at 0, 1 in 100 at `lead`, 1 in 1000 at `lead + run` in a cycle; a single scenario or 'all' at 0) over
 *  `riseSeconds`. `t` null (reduced motion, the app outside a clip): risen. Pure. */
export function riseAt(look: Pick<OfficialFloodLook, 'show' | 'lead' | 'run' | 'riseSeconds'>, t: number | null): Shares {
  if (t === null) return { 10: 1, 100: 1, 1000: 1 };
  const d = Math.max(0, look.riseSeconds);
  const k = (start: number) => (d > 0 ? clamp01((t - start) / d) : t >= start ? 1 : 0);
  if (look.show !== 'cycle') return { 10: k(0), 100: k(0), 1000: k(0) };
  return { 10: k(0), 100: k(look.lead), 1000: k(look.lead + Math.max(0, look.run)) };
}

export type Shares = Record<ReturnPeriod, number>;
const only = (rp: ReturnPeriod): Shares => ({ 10: rp === 10 ? 1 : 0, 100: rp === 100 ? 1 : 0, 1000: rp === 1000 ? 1 : 0 });
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** How much of each scenario is shown `t` seconds into the step (0..1 each; a pure function of t, so two exports of
 *  the same clip draw the same frames). `t` null (the app outside a clip, reduced motion): the state the step ends
 *  on, at once. During a cross-fade the two shares add up to 1: never two full extents and never none. */
export function sharesAt(look: Pick<OfficialFloodLook, 'show' | 'lead' | 'run' | 'fade'>, t: number | null): Shares {
  if (look.show === 'all') return { 10: 1, 100: 1, 1000: 1 };
  if (look.show !== 'cycle') return only(look.show);
  if (t === null) return only(1000);
  const a = look.lead, b = look.lead + Math.max(0, look.run), f = Math.max(0, look.fade);
  const k1 = f > 0 ? clamp01((t - a) / f) : t >= a ? 1 : 0, k2 = f > 0 ? clamp01((t - b) / f) : t >= b ? 1 : 0;
  return { 10: 1 - k1, 100: k1 * (1 - k2), 1000: k1 * k2 };
}

/** The scenario a cycle is on at `t` (the one with the largest share; the later one at an equal share). */
export function scenarioAt(look: Pick<OfficialFloodLook, 'show' | 'lead' | 'run' | 'fade'>, t: number | null): ReturnPeriod | 'all' {
  if (look.show === 'all') return 'all';
  const s = sharesAt(look, t);
  return RETURN_PERIODS.reduce((best, rp) => (s[rp] >= s[best] ? rp : best), 10 as ReturnPeriod);
}

/** Seconds into the step at clip time `t` when that step shows the official map on the clock; null elsewhere. */
export function officialFloodAt(s: Story, t: number): number | null {
  if (!s.steps.length) return null;
  const { i, start } = stepAt(s, t);
  const look = (s.steps[i]?.fx as { officialFlood?: Partial<OfficialFloodLook> } | undefined)?.officialFlood;
  return look?.enabled && look.show === 'cycle' ? Math.max(0, t - start) : null;
}

// The clip's clock for the map (ui/ClipPreview.tsx and ui/VideoExport.tsx set it per frame; map/official-flood.ts listens).
let current: number | null = null;
let listener: ((t: number | null) => void) | null = null;
export function setOfficialFloodClock(t: number | null) { if (t === current) return; current = t; listener?.(t); }
export const officialFloodClock = () => current;
export function onOfficialFloodClock(fn: ((t: number | null) => void) | null) { listener = fn; }

/** 'ready' when the place's manifest has the official map with at least one polygon; 'no-data' otherwise (the step
 *  has not run, the manifest is still loading, or the service returned nothing for the place). */
export function floodDataState(manifest: Manifest | null | undefined): 'ready' | 'no-data' {
  return (manifest?.[FLOOD_SOURCE]?.count ?? 0) > 0 ? 'ready' : 'no-data';
}

type Ring = number[][];
interface FloodFeature { properties?: Record<string, unknown> | null; geometry: { type: string; coordinates: unknown } }
export interface ExtentPolygon { outer: Ring; holes: Ring[]; band: number }

/** The polygons of ONE official scenario among the source's features, as written by the pipeline (one feature per
 *  depth class, `rp` and `band` in its properties): nothing is added, closed, buffered or joined. A feature of another
 *  scenario, without `rp`, or that is not a polygon gives nothing. */
export function extentPolygons(features: readonly FloodFeature[], rp: ReturnPeriod): ExtentPolygon[] {
  const out: ExtentPolygon[] = [];
  for (const f of features) {
    if (Number(f.properties?.rp) !== rp) continue;
    const band = Number(f.properties?.band), g = f.geometry;
    const polys = (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []) as Ring[][];
    for (const [outer, ...holes] of polys) if (outer && outer.length >= 4) out.push({ outer, holes, band: Number.isFinite(band) ? band : NO_DEPTH_BAND });
  }
  return out;
}

/** The depth tint of each polygon, 0..1 (deeper = stronger), from the official depth classes. Only when EVERY polygon
 *  of the extent has a depth class: where the depth raster gave nothing for a part of it the whole surface stays
 *  uniform (a part shown as shallow because its depth is unknown would be a made-up depth). */
export function depthTints(polys: readonly Pick<ExtentPolygon, 'band'>[]): number[] {
  const known = polys.length > 0 && polys.every((p) => p.band >= 0 && p.band < NO_DEPTH_BAND);
  return polys.map((p) => (known ? (p.band + 1) / NO_DEPTH_BAND : 0));
}

/** The depth class of each polygon as the surface's vertex attribute (0..3; NO_DEPTH_BAND where the source gave none). */
export const bandsOf = (polys: readonly Pick<ExtentPolygon, 'band'>[]): number[] => polys.map((p) => (p.band >= 0 && p.band < NO_DEPTH_BAND ? p.band : NO_DEPTH_BAND));

const inRing = ([x, y]: number[], ring: Ring) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
/** Whether a point is on the surface: inside a polygon's outer ring and in none of its holes. */
export const onSurface = (p: number[], polys: readonly ExtentPolygon[]) => polys.some((q) => inRing(p, q.outer) && !q.holes.some((h) => inRing(p, h)));

/** The most a surface inside an official extent may cover the map under it. */
export const EXTENT_MAX_OPACITY = 0.8;
export interface WaterExtent { rp: ReturnPeriod; /** 0..1: how much the official depth classes darken the water (0 = uniform). */ depthTint?: number;
  /** The realistic water RISES up close, at true scale: F10 from the step's start, F100 from `lead`, F1000 from `lead +
   *  run`, each scenario's surface in its own official extent, lifted over `riseSeconds` by that scenario's official
   *  depth there (`depthM`, metres: the median of the WCS depth at the walls in the frame). */
  cycle?: { lead: number; run: number; riseSeconds: number; depthM: Record<ReturnPeriod, number>; /** when F10 starts rising (after the camera lands); 0 by default */ at?: number;
    /** Each scenario rises from the previous one's level, not from 0 */ fromPrev?: boolean };
  /** ONE level water surface, every vertex at this absolute height (metres, the river's level on the drawn terrain)
   *  lifted by the cycle; the depth test draws the line on walls and banks. Left out = the surface follows the terrain
   *  under it. */
  flatAt?: number;
  /** Corner-cutting passes (Chaikin) on the official polygons, so the 2 m pixel steps read as a smooth line; the
   *  polygon keeps its place (a pass moves a vertex at most a quarter of its edges). 0 / left out = as published. */
  smooth?: number;
  /** The level surface drawn on a square of `radius` metres around [lng, lat] instead of inside any polygon; the drawn
   *  terrain alone makes its shore. */
  around?: [number, number, number];
  /** The official extents SMOOTHED in the pipeline (sources/flood_scene.py: closing then opening by 8 m, 1 m
   *  simplify; the area change in the manifest), read from this GeoJSON (features kind 'extent', rp) instead of the
   *  pixel-stepped tiles. */
  sceneUrl?: string }

/** The scenario the rising surface stands in at `t` seconds into the step and how far it has lifted (metres). `t` null
 *  (reduced motion, the app outside a clip): the widest scenario, fully risen. Pure. */
export function extentAt(ext: Pick<WaterExtent, 'rp' | 'cycle'>, t: number | null): { rp: ReturnPeriod; lift: number } {
  const c = ext.cycle;
  if (!c) return { rp: ext.rp, lift: 0 };
  if (t === null) return { rp: 1000, lift: c.depthM[1000] };
  const b = c.lead + Math.max(0, c.run);
  const rp: ReturnPeriod = t < c.lead ? 10 : t < b ? 100 : 1000;
  const start = rp === 10 ? (c.at ?? 0) : rp === 100 ? c.lead : b;
  const k = c.riseSeconds > 0 ? Math.min(1, Math.max(0, (t - start) / c.riseSeconds)) : 1;
  const prev = c.fromPrev ? (rp === 10 ? 0 : rp === 100 ? c.depthM[10] : c.depthM[100]) : 0;
  return { rp, lift: Math.round((prev + k * (c.depthM[rp] - prev)) * 1000) / 1000 };
}

/** The water look as it is drawn inside an official extent: flat (`calm` 0: no wave, no ripple, no bent reflection),
 *  semi-transparent, the polygon's own hard edge (no shore fade by a 30 m terrain model), no mirrored city and no
 *  mirrored lamps. What stays is the sky and the clouds of the moment in a still surface. Without an extent, the look
 *  as it is. */
export function extentLook(look: WaterLook): WaterLook {
  if (!look.extent) return look.flood ? { ...look, flood: null } : look;
  // The level surface is the REALISTIC water (sky, clouds, sun, the mirrored facades, small waves, see-through),
  // not the flat official look: the estimate is ours, drawn as water.
  if (look.extent.flatAt != null) return { ...look, lamps: false };
  // fx.floodWater (core/flood-water.ts): the surface with visible depth keeps a share of the waves and of the ripples
  // (they bend the reflection, never the depth class color) and, only when asked, the mirrored city. Still the
  // polygon's own hard edge, no lamps, and never more opaque than EXTENT_MAX_OPACITY.
  const f = look.flood;
  if (f) return { ...look, calm: f.waves, ripple: look.ripple * f.ripple, distortion: look.distortion * f.waves, shoreFade: 0, lamps: false, cityFromZoom: f.city ? look.cityFromZoom : Infinity, mirrorSky: f.mirrorSky, targetScale: f.targetScale, opacity: Math.min(look.opacity, EXTENT_MAX_OPACITY) };
  return { ...look, calm: 0, ripple: 0, distortion: 0, shoreFade: 0, lamps: false, cityFromZoom: Infinity, opacity: Math.min(look.opacity, EXTENT_MAX_OPACITY) };
}

/** One Chaikin corner-cutting pass on a closed ring ([x, y] pairs, first = last). Pure. */
export function chaikin(ring: number[][], passes = 1): number[][] {
  let r = ring;
  for (let p = 0; p < passes && r.length >= 4; p++) {
    const out: number[][] = [];
    for (let i = 0; i < r.length - 1; i++) {
      const [ax, ay] = r[i], [bx, by] = r[i + 1];
      out.push([0.75 * ax + 0.25 * bx, 0.75 * ay + 0.25 * by], [0.25 * ax + 0.75 * bx, 0.25 * ay + 0.75 * by]);
    }
    out.push(out[0]);
    r = out;
  }
  return r;
}
