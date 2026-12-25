// The same world drawn in one projection after another on the step's clock, the land and the graticule moving point by
// point from each map to the next (core/projection-morph.ts), over the whole frame; the last one, the globe, is the
// map's own globe as its camera sees it (the vertical perspective of a sphere of MapLibre's radius from MapLibre's
// camera distance, `globeViewOf`), so its lines stand on the map's, and the panel then dissolves into the map. Between
// the first map and the second a step may ask for a burst of other projections, each a morph or, where the blend of
// two maps would tear or fold (core/projection-morph.ts transitionOf), a quick dissolve. A step asks with
// `fx.projectionMorph`. Pure of time and state: the step's second in, the same strokes out; under reduced motion the
// maps change as stills and the panel leaves without a fade. The land is Natural Earth 1:110m (public domain;
// tools/world-land.py); the graticule is a cartographic aid. With `relief`, a picture of the world (the pipeline's
// world-relief step: Natural Earth's shaded relief in the sheet's palette, the same 1:110m land as its mask) is drawn
// on a mesh that goes through the same projections and the same blend as the lines
// (core/relief-mesh.ts,./relief-gl.ts), over the ocean and under the graticule, in place of the flat land; the flat
// land stays where the picture cannot be drawn.
import { ease, globePoint, graticule, bounds, isGlobe, limbRadius, morphAt, outline, project, stagesOf, transitionOf, withPoleLadder, PERIOD_Y, PROJECTION_NAME, type Centre, type Line, type MorphState, type Projection } from '@orizont3d/core/projection-morph';
import { maplibreGlobe, straightDown, zoomForOutline } from '@orizont3d/core/globe-camera';
import { keyCircleLines } from '../../core/atlas-labels';
import { catalogOf, KEEPS_SHORT } from '../../core/projection-catalog';
import { projectionMorph as projectionMorphDefaults } from '../../core/fx/defaults/projectionMorph';
import type { Format } from '../../core/series-cards';
import { safeInsets } from '../../core/series-cards';
import land from '../../core/world-land-110m.json';
import { drawAtlasLabels, type AtlasPoint } from './projection-atlas-draw';
import { drawRelief } from './relief-gl';
import type { Ctx } from './step-at-time';

export interface ProjectionMorphFx {
  enabled?: boolean;
  /** The projections in order, comma separated (core/projection-morph.ts PROJECTIONS). */
  stages?: string;
  /** Seconds of still on the first map (the camera has landed) and seconds at the step's end for the panel to leave. */
  lead?: number; tail?: number;
  /** The share of each change spent moving; the rest is a still on the arrival. */
  moving?: number;
  /** The burst after the first map: its projections in order, comma separated ('' = none), the seconds each one gets and
   *  the share of that spent changing. */
  burst?: string; burstEach?: number; burstMoving?: number;
  /** The graticule's step, degrees. */
  step?: number;
  /** The centre point (lng, lat), and the globe's outline when the frame has no camera of the map to take it from: a
   *  share of the frame's height in 16:9, of its width in 4:5 and 9:16. */
  centre?: [number, number]; globe?: number; globeTall?: number;
  /** A format's own globe radius (16:9 of the height, 4:5 and 9:16 of the width) over `globe` / `globeTall`. */
  globeFor?: Partial<Record<Format, number>>;
  /** The row of names over the maps; the dot at the centre point. */
  names?: boolean; dot?: boolean;
  /** The paper, the ocean inside the world's outline, the land, the ink of the lines ('' = the theme's: bg, none, muted
   *  at half, secondary); the graticule's and the outline's width (px at 1080) and the graticule's opacity. The
   *  defaults are the look before. */
  paper?: string; ocean?: string; land?: string; ink?: string; gridWidth?: number; gridAlpha?: number; edgeWidth?: number;
  /** The names' row in this CSS family ('' = the theme's UI font), e.g. '"Cormorant SC"'. */
  namesFont?: string;
  /** The world's shaded relief under the lines: `src` the plate carrée picture (the whole world,
   *  data/world/relief-topo-4096.webp; '' = none, the flat land), `opacity` its own over the flat land (1 = in its
   *  place). */
  relief?: { src?: string; opacity?: number };
  /** Seconds into the NEXT step over which the morph's last map, the globe, stays whole over the map, following the
   *  map's camera (so it grows with the zoom), then `holdFade` seconds to dissolve into the map's own. 0 (the default):
   *  the panel leaves over `tail` at the end of its own step. */
  holdInto?: number; holdFade?: number;
  atlas?: boolean; labelFont?: string; oceanInk?: string;
}
export const PROJECTION_MORPH = projectionMorphDefaults();

export interface MorphNow { state: MorphState; stages: Projection[]; alpha: number; look: Required<ProjectionMorphFx>; /** The names row's own share (1 when not given). */ names?: number }

const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** The morph at `u` seconds into a step `duration` long, or null when the step does not ask (or it is over). */
export function projectionMorphAt(fx: ProjectionMorphFx | undefined, u: number, duration: number, reducedMotion: boolean): MorphNow | null {
  if (!fx?.enabled || !(duration > 0) || !Number.isFinite(u) || u < 0 || u > duration) return null;
  const look = { ...PROJECTION_MORPH, ...fx } as Required<ProjectionMorphFx>;
  const stages = stagesOf(look.stages);
  const state = morphAt(u, duration, { stages, lead: look.lead, tail: look.tail, moving: look.moving, burst: stagesOf(look.burst), burstEach: look.burstEach, burstMoving: look.burstMoving }, reducedMotion);
  if (!state) return null;
  const tail = Math.max(0, Math.min(look.tail, duration));
  // held into the next step: whole to this step's end (the names leave first, the globe alone crosses the cut)
  if (holdsInto(look, stages)) return { state, stages, alpha: 1, look, names: reducedMotion ? 1 : 1 - smooth((u - (duration - NAMES_OUT)) / NAMES_OUT) };
  const alpha = tail <= 0 ? 1 : reducedMotion ? (u < duration - tail / 2 ? 1 : 0) : 1 - smooth((u - (duration - tail)) / tail);
  return alpha > 0.002 ? { state, stages, alpha, look } : null;
}
/** Seconds over which the names row leaves before a held globe crosses into the next step. */
const NAMES_OUT = 0.4;
const holdsInto = (look: { holdInto?: number }, stages: Projection[]) => (look.holdInto ?? 0) > 0 && stages.length > 0 && isGlobe(stages[stages.length - 1]);
/** The held globe `u` seconds into the step AFTER the morph's (`fx` is the morph step's): the last map alone, no
 *  names, whole for `holdInto` seconds and gone `holdFade` seconds later; null when the step does not hold or it is
 *  over. Under reduced motion it leaves at once half-way through the fade. */
export function projectionMorphHeld(fx: ProjectionMorphFx | undefined, u: number, reducedMotion: boolean): MorphNow | null {
  if (!fx?.enabled || !Number.isFinite(u) || u < 0) return null;
  const look = { ...PROJECTION_MORPH, ...fx } as Required<ProjectionMorphFx>, stages = stagesOf(look.stages);
  if (!holdsInto(look, stages)) return null;
  const hold = look.holdInto, fade = Math.max(0, look.holdFade ?? 0), last = stages[stages.length - 1];
  const alpha = u <= hold ? 1 : fade <= 0 ? 0 : reducedMotion ? (u < hold + fade / 2 ? 1 : 0) : 1 - smooth((u - hold) / fade);
  return alpha > 0.002 ? { state: { a: last, b: last, t: 1, stage: stages.length - 1, burst: -1 }, stages, alpha, look, names: 0 } : null;
}

/** The map's own globe on the frame: its outline's radius (px) and its view, the centre and the eye's distance from the
 *  globe's center in radii. MapLibre's globe (maplibre-gl 6: geo/projection/globe_utils.ts getGlobeRadiusPixels,
 *  geo/transform_helper.ts cameraToCenterDistance, vertical_perspective_transform.ts _calcMatrices) is a sphere of
 *  radius worldSize / 2 pi / cos(lat) CSS px (worldSize = 512 * 2 ** zoom) under a camera 0.5 / tan(fov / 2) = 1.5
 *  canvas heights from the centre point, the height the map's own in CSS px. That height is `mapH`, the map's canvas
 *  (the frame's own height when not given: Play and the export draw the map at the frame's size, 1440 tall for the
 *  whole 16:9 clip), not 1080 on the short side; the frame shows one map pixel as h / mapH. With the map's camera
 *  (straight down, north up) the view is that camera's; without it, the outline the step gives (`globe`, `globeTall`),
 *  read back to the zoom that draws it. */
/** The globe's radius on the frame, px, the step gives for a format (`globeFor`, else `globe` of the height in 16:9,
 *  `globeTall` of the width on 4:5 and 9:16): the outline the morph's camera is read back from (camFor's zoom). */
export function globeRadiusFor(w: number, h: number, format: Format, look: { globe: number; globeTall: number; globeFor?: Partial<Record<Format, number>> }): number {
  const k = look.globeFor?.[format];
  return format === '16x9' ? (k ?? look.globe) * h : (k ?? look.globeTall) * w;
}
export function globeViewOf(w: number, h: number, format: Format, look: { globe: number; globeTall: number; globeFor?: Partial<Record<Format, number>>; centre: readonly number[] }, cam?: readonly number[], mapH?: number): { r: number; view: Centre } {
  const canvasH = mapH && mapH > 0 ? mapH : h, px = h / canvasH;
  const own = !!cam && cam.length >= 3 && cam.slice(0, 3).every(Number.isFinite) && straightDown(cam);
  const lng = own ? cam![0] : look.centre[0], lat = own ? cam![1] : look.centre[1];
  const zoom = own ? cam![2] : zoomForOutline(globeRadiusFor(w, h, format, look) / px, canvasH, lat);
  const globe = maplibreGlobe(zoom, lat, canvasH, h);
  return { r: globe.outline, view: [lng, lat, globe.eye] };
}

export function globeOnFrame(w: number, h: number, format: Format, clip: { steps: { duration: number; fx?: unknown; projection?: string }[] }, time: number, cam: readonly number[], mapH?: number, reducedMotion = false): { cx: number; cy: number; r: number } | null {
  let start = 0, i = 0;
  while (i < clip.steps.length - 1 && time >= start + clip.steps[i].duration) { start += clip.steps[i].duration; i++; }
  const step = clip.steps[i], fx = (step.fx as { projectionMorph?: ProjectionMorphFx } | undefined)?.projectionMorph;
  if (!(cam.length >= 3 && straightDown(cam))) return null;
  const now = projectionMorphAt(fx, time - start, step.duration, reducedMotion);
  if (now) {
    const { a, b } = now.state, k = ease(now.state.t), share = (isGlobe(a) ? 1 - k : 0) + (isGlobe(b) ? k : 0);
    if (now.alpha >= 0.98 && share <= 0.02) return null;
  } else if (step.projection !== 'globe') return null;
  const look = { ...PROJECTION_MORPH, ...(fx ?? {}) } as Required<ProjectionMorphFx>;
  return { cx: w / 2, cy: h / 2, r: globeViewOf(w, h, format, look, cam, mapH).r };
}

/** The margin the flat maps leave for the graticule's ticks, px at 1080: at the left and the right, and under them. */
export const ATLAS_MARGIN = { x: 46, bottom: 28 } as const;
export interface MorphLayout { /** The names' row (`w`: the room it has). */ names: { x: number; y: number; size: number; w: number }; /** Where a cue set at the top hangs from (under the names), px. */ cueTop: number; /** The flat maps' box. */ box: { x: number; y: number; w: number; h: number }; /** The globe's disc and its view. */ globe: { cx: number; cy: number; r: number; view: Centre } }
/** Where the maps stand: the names under the chapter title, the flat maps in the room between them and the text box
 *  (`bottom`, px), the globe on the frame's centre (the map's globe under it stands there). */
export function morphLayout(w: number, h: number, format: Format, look: { globe: number; globeTall: number; centre: readonly number[]; atlas?: boolean }, top?: number, bottom?: number, cam?: readonly number[], mapH?: number, cueRoom = 0): MorphLayout {
  const s = safeInsets(format), wide = format === '16x9';
  const size = Math.round(wide ? 0.031 * h : 0.032 * w); // over the floor of 18 px at 1080 wide, in every format
  const y0 = cueRoom > 0 ? Math.max(top ?? 0, s.top * h) : Math.max(top ?? 0, (wide ? 0.15 : 0.16) * h);
  const cueTop = y0 + 1.7 * size;
  const y1 = Math.min(bottom ?? h, (wide ? 0.76 : format === '9x16' ? 0.66 : 0.7) * h);
  const x0 = Math.max(s.left, 0.05) * w, x1 = w - Math.max(s.right, 0.05) * w;
  const mapTop = cueRoom > 0 ? cueTop + cueRoom + 0.5 * size : y0 + 2.2 * size;
  // The flat maps leave a margin for the ticks' figures, left, right and under them
  const unit = Math.max(1, Math.min(w, h) / 1080), padX = look.atlas ? ATLAS_MARGIN.x * unit : 0, padB = look.atlas ? ATLAS_MARGIN.bottom * unit : 0;
  return { names: { x: (x0 + x1) / 2, y: y0 + 0.2 * size, size, w: x1 - x0 }, cueTop, box: { x: x0 + padX, y: mapTop, w: Math.max(10, x1 - x0 - 2 * padX), h: Math.max(10, y1 - mapTop - padB) }, globe: { cx: w / 2, cy: h / 2, ...globeViewOf(w, h, format, look, cam, mapH) } };
}

/** A map on the frame: where its origin stands and the px of one map unit. A flat map fills the box round the center
 *  of its own extent; a globe stands on its disc (its limb on the disc's edge). */
export type Screen = { cx: number; cy: number; s: number };
export const screenOf = (p: Projection, L: MorphLayout): Screen => {
  if (isGlobe(p)) return { cx: L.globe.cx, cy: L.globe.cy, s: p === 'perspective' ? L.globe.r / limbRadius(L.globe.view[2] ?? 1) : L.globe.r };
  const b = bounds(p), s = Math.min(L.box.w / (b[1] - b[0]), L.box.h / (b[3] - b[2]));
  return { cx: L.box.x + L.box.w / 2 - (s * (b[0] + b[1])) / 2, cy: L.box.y + L.box.h / 2 + (s * (b[2] + b[3])) / 2, s };
};

// The lines and the land in each projection, made once (the same arrays for every frame); the globes' for one view
// at a time (a new view drops the old one's).
const GRATICULES = new Map<number, Line[]>();
const linesOf = (step: number): Line[] => { if (!GRATICULES.has(step)) { const g = graticule(step, 3); GRATICULES.set(step, [...g.meridians, ...g.parallels]); } return GRATICULES.get(step)!; };
const EDGE = outline(3);
const CIRCLES = keyCircleLines(3);
// Read on first use, not at module load: this module and the JSON's chunk import each other in the build, and a
// top-level read found it not yet set.
let landCache: number[][][] | null = null;
const landRings = () => (landCache ??= (land as { polygons: number[][][] }).polygons.map((rings) => rings.map(withPoleLadder)));
type Placed = { xy: Float64Array; far: Uint8Array };
const placed = new Map<string, Placed>(), onGlobe = new Map<string, Placed>();
let globeKey = '';
function place(key: string, p: Projection, centre: Centre, n: number, at: (i: number) => readonly [number, number]): Placed {
  const globe = isGlobe(p), view = globe ? centre.join(',') : '';
  if (globe && view !== globeKey) { onGlobe.clear(); globeKey = view; }
  const store = globe ? onGlobe : placed, id = `${key}|${p}`;
  let out = store.get(id);
  if (!out) {
    out = { xy: new Float64Array(n * 2), far: new Uint8Array(n) };
    const period = PERIOD_Y[p];
    for (let i = 0; i < n; i++) {
      const [lng, lat] = at(i);
      if (globe) { const o = globePoint(p, lng, lat, centre); out.xy[2 * i] = o.x; out.xy[2 * i + 1] = o.y; out.far[i] = o.near ? 0 : 1; }
      else {
        const q = project(p, lng, lat);
        // a map that repeats along y: the line goes on past the cut (drawn again a period up and down, clipped to the map)
        if (period && i) { const prev = out.xy[2 * i - 1]; while (q[1] - prev > period / 2) q[1] -= period; while (q[1] - prev < -period / 2) q[1] += period; }
        out.xy[2 * i] = q[0]; out.xy[2 * i + 1] = q[1];
      }
    }
    store.set(id, out);
  }
  return out;
}

type Colors = { bg?: string; text: string; secondary: string; muted?: string; accent: string; ui: string; warm?: { ink: string } };
/** The world between map `a` and map `b` at `k` (0 = a, 1 = b; a = b for one map alone), at opacity `alpha`: the ocean,
 *  the land, the graticule, the map's edge, the centre point. */
function drawWorld(g: Ctx, w: number, h: number, L: MorphLayout, a: Projection, b: Projection, k: number, alpha: number, look: Required<ProjectionMorphFx>, colors: Colors, unit: number, atlas?: { share: number; stages: Projection[]; lang: 'en' | 'ro'; format: Format; row: boolean }) {
  const centre = L.globe.view, sa = screenOf(a, L), sb = screenOf(b, L);
  const far = a === b ? (isGlobe(a) ? 0 : 1) : (isGlobe(a) ? k : isGlobe(b) ? 1 - k : 1);
  const ink = look.ink || colors.secondary;
  // one point on the frame: each map's own place on the screen, blended as the maps are (`dy`: a repeat of a map that
  // repeats along y, in its own units)
  const X = (pa: Placed, pb: Placed, i: number) => (sa.cx + pa.xy[2 * i] * sa.s) * (1 - k) + (sb.cx + pb.xy[2 * i] * sb.s) * k;
  const Y = (pa: Placed, pb: Placed, i: number, dy = 0) => (sa.cy - (pa.xy[2 * i + 1] + dy) * sa.s) * (1 - k) + (sb.cy - (pb.xy[2 * i + 1] + dy) * sb.s) * k;
  // a map alone that repeats along y is drawn three times, a period apart, inside its own box
  const period = a === b ? PERIOD_Y[a] : undefined, repeats = period ? [-period, 0, period] : [0];
  let box: [number, number, number, number] | null = null;
  if (period) { const e = bounds(a); box = [sa.cx + e[0] * sa.s, sa.cy - e[3] * sa.s, (e[1] - e[0]) * sa.s, (e[3] - e[2]) * sa.s]; }
  const globeNow = (isGlobe(a) ? 1 - k : 0) + (isGlobe(b) ? k : 0);
  g.save();
  g.lineJoin = 'round'; g.lineCap = 'round';
  // the ocean (only when asked): the world's outline filled, under the land
  if (look.ocean) {
    g.fillStyle = look.ocean; g.globalAlpha = alpha * (1 - globeNow);
    if (box) g.fillRect(box[0], box[1], box[2], box[3]);
    else {
      const pa = place('edge0', a, centre, EDGE.length, (i) => EDGE[i] as readonly [number, number]), pb = place('edge0', b, centre, EDGE.length, (i) => EDGE[i] as readonly [number, number]);
      // the flat maps' outline, giving way to the globe's disc as the globe comes (no shape from a half-hidden outline)
      g.beginPath();
      let pen = false;
      for (let i = 0; i < EDGE.length; i++) { if (pa.far[i] || pb.far[i]) continue; if (!pen) { g.moveTo(X(pa, pb, i), Y(pa, pb, i)); pen = true; } else g.lineTo(X(pa, pb, i), Y(pa, pb, i)); }
      g.closePath(); if (globeNow < 0.98) g.fill();
    }
    if (globeNow > 0.02) { g.globalAlpha = alpha * globeNow; g.beginPath(); g.arc(L.globe.cx, L.globe.cy, L.globe.r, 0, Math.PI * 2); g.fill(); }
  }
  // the shaded relief (when asked and there): the world's picture on its mesh, through the same two maps and the same
  // blend; in full it stands in the flat land's place, under that it goes over it
  const reliefSrc = look.relief?.src || '', reliefOpacity = reliefSrc ? Math.max(0, Math.min(1, look.relief?.opacity ?? 1)) : 0;
  const relief = (share: number) => drawRelief(g, w, h, reliefSrc, a, b, centre, sa, sb, k, far, alpha * share);
  const inPlace = reliefOpacity >= 0.999 && relief(1);
  if (box) { g.beginPath(); g.rect(box[0], box[1], box[2], box[3]); g.clip(); }
  if (!inPlace) {
    // the land, one fill (the holes cut by the even-odd rule)
    g.fillStyle = look.land || colors.muted || colors.secondary;
    g.globalAlpha = alpha * (look.land ? 1 : 0.5);
    g.beginPath();
    for (const dy of repeats) landRings().forEach((rings, pi) => rings.forEach((ring, ri) => {
      const n = ring.length / 2, at = (i: number) => [ring[2 * i], ring[2 * i + 1]] as const;
      const pa = place(`land${pi}.${ri}`, a, centre, n, at), pb = place(`land${pi}.${ri}`, b, centre, n, at);
      for (let i = 0; i < n; i++) { if (i === 0) g.moveTo(X(pa, pb, i), Y(pa, pb, i, dy)); else g.lineTo(X(pa, pb, i), Y(pa, pb, i, dy)); }
      g.closePath();
    }));
    g.fill('evenodd');
    if (reliefOpacity > 0.002 && reliefOpacity < 0.999) relief(reliefOpacity);
  }
  // the graticule and the map's edge: the near side in full, the far side by the flat map's share
  const stroke = (lines: Line[], key: string, share: number, width: number, dash?: number[]) => {
    if (dash) g.setLineDash(dash);
    for (const hidden of [false, true]) {
      const al = alpha * share * (hidden ? far : 1);
      if (al < 0.004) continue;
      g.globalAlpha = al; g.lineWidth = width; g.strokeStyle = ink;
      g.beginPath();
      for (const dy of repeats) lines.forEach((line, li) => {
        const n = line.length, at = (i: number) => line[i] as readonly [number, number];
        const pa = place(`${key}${li}`, a, centre, n, at), pb = place(`${key}${li}`, b, centre, n, at);
        let pen = false;
        for (let i = 1; i < n; i++) {
          const isFar = !!(pa.far[i] || pb.far[i] || pa.far[i - 1] || pb.far[i - 1]);
          if (isFar !== hidden) { pen = false; continue; }
          if (!pen) { g.moveTo(X(pa, pb, i - 1), Y(pa, pb, i - 1, dy)); pen = true; }
          g.lineTo(X(pa, pb, i), Y(pa, pb, i, dy));
        }
      });
      g.stroke();
    }
    if (dash) g.setLineDash([]);
  };
  stroke(linesOf(look.step), `g${look.step}.`, look.gridAlpha, look.gridWidth * unit);
  if (box) { g.globalAlpha = alpha * 0.75; g.lineWidth = look.edgeWidth * unit; g.strokeStyle = ink; g.strokeRect(box[0], box[1], box[2], box[3]); }
  // The flat map's edge is the cut along the 180 degree meridian; on the globe there is no cut, so the edge leaves as
  // the globe comes (that meridian stays as one line of the graticule, the limb as the globe's own outline)
  else stroke([EDGE], 'edge', 0.75 * (1 - globeNow), look.edgeWidth * unit);
  // the globe's limb, there as the globe is (the far side's lines are gone by then)
  if (globeNow > 0.02) { g.globalAlpha = alpha * 0.75 * globeNow ** 4; g.lineWidth = look.edgeWidth * unit; g.strokeStyle = ink; g.beginPath(); g.arc(L.globe.cx, L.globe.cy, L.globe.r, 0, Math.PI * 2); g.stroke(); }
  // The key circles, fine dotted lines over the graticule, cut and hidden as its lines are
  const atlasOn = !!atlas && look.atlas && atlas.share > 0.004;
  if (atlasOn) { const lw = Math.max(1.4, 2.2 * look.gridWidth) * unit; stroke(CIRCLES, 'circle', 0.9 * atlas!.share, lw, [0.01, 2.6 * lw]); }
  // the centre point, the same place on every map
  if (look.dot) {
    const at = () => look.centre as readonly [number, number], pa = place('dot', a, centre, 1, at), pb = place('dot', b, centre, 1, at);
    g.globalAlpha = alpha; g.fillStyle = colors.warm?.ink || colors.accent;
    g.beginPath(); g.arc(X(pa, pb, 0), Y(pa, pb, 0), 5 * unit, 0, Math.PI * 2); g.fill();
  }
  // the atlas labels: the circles' names, the oceans, the ticks; each point placed as the lines' points are
  if (atlasOn) {
    const pos = (p: Projection, key: string, pts: readonly (readonly [number, number])[]): AtlasPoint[] => {
      const pl = place(`atlas.${key}`, p, centre, pts.length, (i) => pts[i]), sc = p === a ? sa : p === b ? sb : screenOf(p, L);
      return pts.map((_, i) => ({ x: sc.cx + pl.xy[2 * i] * sc.s, y: sc.cy - pl.xy[2 * i + 1] * sc.s, far: !!pl.far[i] }));
    };
    const sc = look.namesFont || colors.ui, italic = look.labelFont || (/Cormorant/.test(look.namesFont) ? 'Cormorant' : sc);
    drawAtlasLabels(g, { w, h, format: atlas!.format, lang: atlas!.lang, unit, a, b, k, alpha: alpha * atlas!.share, box: L.box, globe: L.globe, pos,
      ticked: (p) => atlas!.stages.includes(p), obstacles: atlas!.row ? [{ x: L.names.x - L.names.w / 2, y: L.names.y, w: L.names.w, h: L.cueTop - L.names.y }] : [],
      fonts: { sc, italic }, ink, oceanInk: look.ocean ? look.oceanInk || ink : ink, halo: look.ocean || look.paper || colors.bg || '#fff' });
  }
  g.restore();
}

/** Draws the frame of the morph. `top` and `bottom` (px): the room under the chapter title and above the text box;
 *  `cam`: the map's camera, for the globe to stand on the map's own. */
export function drawProjectionMorph(g: Ctx, w: number, h: number, format: Format, now: MorphNow, colors: Colors, lang: 'en' | 'ro', room: { top?: number; bottom?: number; cam?: readonly number[]; mapH?: number; cueRoom?: number } = {}) {
  const { state, look, stages } = now, { a, b } = state, k = ease(state.t);
  const L = morphLayout(w, h, format, look, room.top, room.bottom, room.cam, room.mapH, room.cueRoom), unit = Math.max(1, Math.min(w, h) / 1080);
  const paper = look.paper || colors.bg || '#000';
  g.save();
  g.globalAlpha = now.alpha;
  g.fillStyle = paper;
  g.fillRect(0, 0, w, h);
  // the atlas labels leave with the names before a held globe crosses the cut (the globe handed over is the lines alone)
  const atlas = look.atlas ? { share: now.names ?? 1, stages, lang, format, row: !!look.names } : undefined;
  if (transitionOf(a, b) === 'morph') drawWorld(g, w, h, L, a, b, k, now.alpha, look, colors, unit, atlas);
  else {
    // a dissolve: the first drawing, then the second over it (its paper too) by its share
    if (k < 1) drawWorld(g, w, h, L, a, a, 0, now.alpha, look, colors, unit, atlas);
    if (k > 0) {
      if (k < 1) { g.globalAlpha = now.alpha * k; g.fillStyle = paper; g.fillRect(0, 0, w, h); }
      drawWorld(g, w, h, L, b, b, 0, now.alpha * k, look, colors, unit, atlas);
    }
  }
  // the names, set once in a row: each comes in with its map and stays, the one on screen in full. Through the
  // burst the row is empty, the first name leaves as the burst's first map comes and is back, as a stop passed,
  // when the next named map arrives. Under each name, small, what the projection keeps
  // (core/projection-catalog.ts).
  const namesShare = now.names ?? 1;
  if (look.names && stages.length && namesShare > 0.004) {
    const names = stages.map((p) => PROJECTION_NAME[p][lang]), family = look.namesFont || colors.ui;
    const subs = look.atlas ? stages.map((p) => { const e = catalogOf(p); return e ? KEEPS_SHORT[e.keeps][lang] : ''; }) : [];
    // the row at its size, or smaller when the frame is narrow (never under 18 px at 1080 wide; the small line never under 14)
    let size = L.names.size, sub = 0, widths: number[] = [], cells: number[] = [], total = 0, gap = 0;
    for (let pass = 0; pass < 2; pass++) {
      g.font = `600 ${size}px ${family}`; gap = 1.4 * size;
      widths = names.map((t) => g.measureText(t).width);
      sub = subs.length ? Math.max(Math.ceil(14 * unit), Math.round(0.46 * size)) : 0;
      if (sub) g.font = `600 ${sub}px ${family}`;
      cells = widths.map((x, i) => (subs[i] ? Math.max(x, g.measureText(subs[i]).width) : x));
      total = cells.reduce((s, x) => s + x, 0) + gap * (names.length - 1);
      if (total <= L.names.w) break;
      size = Math.max(Math.ceil(18 * (w / 1080)), Math.floor((size * L.names.w) / total));
    }
    g.textBaseline = 'top';
    const coming = Math.min(1, state.t * 3);
    // the named stage the change leaves from, how much of its name is left, and the stage coming (if one is)
    const from = state.burst >= 0 ? 0 : Math.max(0, stages.indexOf(b) - 1);
    const fromAlpha = namesRowShare(state, stages);
    let x = L.names.x - total / 2;
    names.forEach((t, i) => {
      const al = i < from ? 0.5 : i === from ? fromAlpha : i === from + 1 && state.burst < 0 && a !== b ? coming : 0;
      if (al > 0.004) {
        g.globalAlpha = now.alpha * al * namesShare; g.fillStyle = colors.text;
        g.textAlign = 'left'; g.font = `600 ${size}px ${family}`; g.fillText(t, x + (cells[i] - widths[i]) / 2, L.names.y);
        if (subs[i]) { g.globalAlpha = now.alpha * al * namesShare * 0.85; g.textAlign = 'center'; g.font = `600 ${sub}px ${family}`; g.fillText(subs[i], x + cells[i] / 2, L.names.y + 1.02 * size); }
      }
      x += cells[i] + gap;
    });
  }
  g.restore();
}

/** How much of the name of the stage a change leaves from is on the row: whole on its own map; through the burst it
 *  leaves with the burst's first change and stays away (the map on screen is not that one); leaving the burst it comes
 *  back to the half of a stop passed as the next named map arrives; between two named maps it steps back to the half. */
export function namesRowShare(state: MorphState, stages: Projection[]): number {
  const coming = Math.min(1, state.t * 3), moving = state.t > 0 && state.a !== state.b;
  if (state.burst > 0) return 0;
  if (state.burst === 0) return 1 - coming;
  if (!stages.includes(state.a)) return 0.5 * coming;
  return moving ? 1 - 0.5 * coming : 1;
}
