// The main road drawn along its length (data/<place>/main-road.geojson, pipeline/main_road.py: the OSM ways with ref
// DN1 in the boundary) and the Dorling cartogram of Cluj-Napoca and its bordering units by the 2021 census
// (data/<place>/dorling.geojson, pipeline/cartogram/dorling.py); on the clip's clock (Play and the export). Pure here;
// map/floresti-look.ts draws them. Times are seconds into the step [from, to]; without one the step shows the final
// state.
import type { Story } from './stories';
import { dorlingPhase, type DorlingPhase } from './dorling-morph';

export interface MainRoadLook { enabled: boolean; draw?: [number, number]; color?: string; width?: number; /** A discreet landmark's label on the road, [lng, lat]. */ landmark?: { text: string; at: [number, number] };
  /** The strip of the buffer faded in over [from, to] (data/<place>/main-road-strip.geojson). */
  strip?: [number, number];
  /** The mapped places (main-road-places.geojson): the ones off the strip faded in with the strip, the ones
   *  on it one after another, west to east, over [from, to]. */
  places?: [number, number] }
/** V2: `outline` [a, b] the unit outlines fade out, `morph` [from, to] the circles grow from their units to
 *  their place, still after `to` with labels (core/dorling-morph.ts); `grow` (v1) kept: a fade in place. */
export interface DorlingLook { enabled: boolean; grow?: [number, number]; outline?: [number, number]; morph?: [number, number]; highlight?: string; labels?: boolean }
export const MAIN_ROAD: MainRoadLook = { enabled: false, color: '#ffb000', width: 5 };
export const DORLING: DorlingLook = { enabled: false, highlight: '57706', labels: true };

const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const span = (r: [number, number] | undefined, u: number) => (r ? smooth((u - r[0]) / Math.max(0.01, r[1] - r[0])) : 1);

export interface RoadPlaces { /** The strip's opacity share 0..1. */ strip: number; /** The places off the strip, 0..1. */ off: number; /** The share of the places on the strip shown so far, 0..1 (all at once under reduced motion). */ on: number; /** Their opacity, 0..1. */ onAlpha: number }
export interface FlorestiDraw { road: { share: number; color: string; width: number; landmark?: { text: string; at: [number, number] }; places?: RoadPlaces } | null; dorling: ({ share: number; highlight: string; labels: boolean; /** The numbers in the clip's language (RO 52.735). */ locale: string } & DorlingPhase) | null }

/** The strip and the places at `u` seconds into the step: under reduced motion no stagger, the places on the strip
 *  crossfaded in all together over the same span. */
export function roadPlaces(r: MainRoadLook, u: number, reduced = false): RoadPlaces {
  const strip = r.strip ? span(r.strip, u) : 0;
  const p = r.places;
  if (!p) return { strip, off: 0, on: 0, onAlpha: 0 };
  const off = span([p[0] - 0.4, p[0] + 0.4], u);
  if (reduced) { const a = span(p, u); return { strip, off, on: a > 0 ? 1 : 0, onAlpha: a }; }
  const lin = Math.min(1, Math.max(0, (u - p[0]) / Math.max(0.01, p[1] - p[0])));
  return { strip, off, on: lin, onAlpha: lin > 0 ? 1 : 0 };
}

/** The road's drawn share (0..1 of its length) and the cartogram's (0..1) `t` seconds into the clip; null on a step
 *  with neither. */
export function florestiAt(s: Pick<Story, 'steps'>, t: number, lang: string = 'en', reduced = false): FlorestiDraw | null {
  let start = 0;
  for (const st of s.steps) {
    if (t < start + st.duration || st === s.steps[s.steps.length - 1]) {
      const fx = st.fx as { mainRoad?: MainRoadLook; dorling?: DorlingLook } | undefined;
      const r = fx?.mainRoad?.enabled ? fx.mainRoad : null, d = fx?.dorling?.enabled ? fx.dorling : null;
      if (!r && !d) return null;
      const u = Math.max(0, t - start);
      return {
        road: r ? { share: span(r.draw, u), color: r.color ?? MAIN_ROAD.color!, width: r.width ?? MAIN_ROAD.width!, ...(r.landmark ? { landmark: r.landmark } : {}), ...(r.strip || r.places ? { places: roadPlaces(r, u, reduced) } : {}) } : null,
        dorling: d ? (() => { const ph = dorlingPhase(d, u, reduced); return { share: ph.circles, ...ph, highlight: d.highlight ?? DORLING.highlight!, labels: d.labels ?? true, locale: lang === 'ro' ? 'ro-RO' : 'en-US' }; })() : null,
      };
    }
    start += st.duration;
  }
  return null;
}

let current: FlorestiDraw | null = null;
let listener: ((r: FlorestiDraw | null) => void) | null = null;
const q = (x: number) => Math.round(x * 64) / 64;
export function setFloresti(r: FlorestiDraw | null) {
  const v = r && { road: r.road && { ...r.road, share: q(r.road.share), ...(r.road.places ? { places: { strip: q(r.road.places.strip), off: q(r.road.places.off), on: q(r.road.places.on), onAlpha: q(r.road.places.onAlpha) } } : {}) }, dorling: r.dorling && { ...r.dorling, share: q(r.dorling.share), circles: q(r.dorling.circles), outline: q(r.dorling.outline), label: q(r.dorling.label), k: Math.round(r.dorling.k * 512) / 512 } };

  if (JSON.stringify(v) === JSON.stringify(current)) return;
  current = v; listener?.(v);
}
export function onFloresti(fn: ((r: FlorestiDraw | null) => void) | null) { listener = fn; if (fn) fn(current); }
