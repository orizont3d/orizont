// The load of the nearest simulated street, for the layers that only echo the bundles (the cyberCity lines, their
// spill and mist, the street's light on the walls). Two textures:
//  - the edge map, built once: over the scenario's box, per texel the index of the nearest simulated edge within
//    LOAD_REACH metres (0 = none: nothing is colored where the scenario says nothing);
//  - the load classes, one texel per edge, written again when the scenario's minute changes: 0 = nobody drove,
//    1..4 = the class of the travel time index in the look's `loadSteps` (the ribbons' own rule), the worse of the
//    street's two directions (an echo lies on the whole street, not on one side of it).
// The traffic layer owns both and offers them per map; the readers sample them in their own frame. Never a second
// coding: the same ramp, the same steps, fainter. A SCENARIO, NOT A MEASUREMENT. The numbers are pure; tested.
import type * as THREE from 'three';
import { type EdgeFlowFile } from './traffic-edges';
import { type EdgeLooks } from './traffic-ribbons';

/** The edge map's side, texels (the scenario's box is some 16 km: 8 m a texel). */
export const LOAD_MAP_PX = 2048;
/** A point takes the load of the nearest simulated edge within this many metres (a wall is up to ~25 m from the axis). */
export const LOAD_REACH = 30;
/** The load classes' texture is this many texels wide. */
export const LOAD_TEX_W = 256;
/** How strong the echo of each class is, the jam's red the strongest (the same order as the ramp, no new meaning). */
export const LOAD_WEIGHT = [0.55, 0.7, 0.85, 1];

const KY = 111_320;

export interface EdgeRaster { /** [minLng, minLat, maxLng, maxLat] */ box: [number, number, number, number]; size: number; /** Two bytes a texel: edge index + 1, low byte first; row 0 at minLat. */ data: Uint8Array }

/** The edge map: the nearest edge to every texel's middle, within `reach` metres. */
export function rasterEdges(file: Pick<EdgeFlowFile, 'edges'>, size = LOAD_MAP_PX, reach = LOAD_REACH): EdgeRaster {
  let lo0 = Infinity, la0 = Infinity, lo1 = -Infinity, la1 = -Infinity;
  for (const e of file.edges) for (const [lng, lat] of e.coords) { lo0 = Math.min(lo0, lng); lo1 = Math.max(lo1, lng); la0 = Math.min(la0, lat); la1 = Math.max(la1, lat); }
  const data = new Uint8Array(size * size * 2);
  if (!(lo1 >= lo0)) return { box: [0, 0, 0, 0], size, data };
  const kx = KY * Math.cos((((la0 + la1) / 2) * Math.PI) / 180), pad = reach + 1;
  lo0 -= pad / kx; lo1 += pad / kx; la0 -= pad / KY; la1 += pad / KY;
  const W = (lo1 - lo0) * kx, H = (la1 - la0) * KY, sx = W / size, sy = H / size;
  const dist = new Float32Array(size * size).fill(Infinity);
  file.edges.forEach((e, ei) => {
    for (let i = 0; i < e.coords.length - 1; i++) {
      const x0 = (e.coords[i][0] - lo0) * kx, y0 = (e.coords[i][1] - la0) * KY, x1 = (e.coords[i + 1][0] - lo0) * kx, y1 = (e.coords[i + 1][1] - la0) * KY;
      const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy;
      const c0 = Math.max(0, Math.floor((Math.min(x0, x1) - reach) / sx)), c1 = Math.min(size - 1, Math.floor((Math.max(x0, x1) + reach) / sx));
      const r0 = Math.max(0, Math.floor((Math.min(y0, y1) - reach) / sy)), r1 = Math.min(size - 1, Math.floor((Math.max(y0, y1) + reach) / sy));
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
        const px = (c + 0.5) * sx, py = (r + 0.5) * sy;
        const t = l2 > 1e-9 ? Math.min(1, Math.max(0, ((px - x0) * dx + (py - y0) * dy) / l2)) : 0;
        const d = Math.hypot(px - (x0 + t * dx), py - (y0 + t * dy)), k = r * size + c;
        if (d <= reach && d < dist[k]) { dist[k] = d; data[k * 2] = (ei + 1) & 255; data[k * 2 + 1] = (ei + 1) >> 8; }
      }
    }
  });
  return { box: [lo0, la0, lo1, la1], size, data };
}

/** The edge at a point of the map (-1 = none), as the shader reads it. */
export function edgeAtLngLat(r: EdgeRaster, lng: number, lat: number): number {
  const c = Math.floor(((lng - r.box[0]) / (r.box[2] - r.box[0])) * r.size), q = Math.floor(((lat - r.box[1]) / (r.box[3] - r.box[1])) * r.size);
  if (!(c >= 0 && q >= 0 && c < r.size && q < r.size)) return -1;
  const k = (q * r.size + c) * 2;
  return r.data[k] + r.data[k + 1] * 256 - 1;
}

/** Each edge's opposite direction (SUMO names it with a leading minus), -1 when the street is one way in the net. */
export function edgeTwins(file: Pick<EdgeFlowFile, 'edges'>): Int32Array {
  const at = new Map(file.edges.map((e, i) => [e.id, i]));
  return Int32Array.from(file.edges, (e) => at.get(e.id.startsWith('-') ? e.id.slice(1) : `-${e.id}`) ?? -1);
}

/** The class of a load (the travel time index): 0 = nobody drove, 1..4 by the look's steps, as the ribbons' shader. */
export const loadClass = (load: number, steps: number[]): number => (load > 0 ? 1 + (load >= steps[2] ? 3 : load >= steps[1] ? 2 : load >= steps[0] ? 1 : 0) : 0);

/** Every edge's class at `tau` into `out` (one byte an edge), the worse of its two directions. The load holds its
 *  minute, as on the ribbons. Returns the minute written, or -1 outside the simulated window (nothing written). */
export function loadClassesAt(L: EdgeLooks, tau: number, steps: number[], twins: Int32Array, out: Uint8Array): number {
  if (!(tau >= L.t0 && tau <= L.t0 + L.n * L.step) || L.n < 1) return -1;
  const k = Math.min(L.n - 1, Math.floor((tau - L.t0) / L.step));
  for (let e = 0; e < L.edges; e++) {
    const own = loadClass(L.load[e * L.n + k], steps), tw = twins[e];
    out[e] = tw >= 0 ? Math.max(own, loadClass(L.load[tw * L.n + k], steps)) : own;
  }
  return k;
}

// ---- the textures on a map ----

export interface LoadField {
  /** [minLng, minLat, maxLng, maxLat] of the edge map. */
  box: [number, number, number, number];
  map: THREE.Texture; classes: THREE.Texture;
  /** The classes' texture's width and height, texels. */
  dim: [number, number];
  /** The ramp's four colors and the steps (the look's loadColors / loadSteps). */
  colors: string[];
  /** False outside the simulated window: nothing to echo. */
  live: boolean;
}

const fields = new WeakMap<object, () => LoadField | undefined>();
/** The traffic layer offers its field (built on the first ask, so a map with no reader pays nothing); null takes it away. */
export const offerLoadField = (m: object, get: (() => LoadField | undefined) | null) => { if (get) fields.set(m, get); else fields.delete(m); };
/** The field on a map now, or undefined (no scenario drawn): the reader then draws nothing in the load's name. */
export const loadFieldOf = (m: object | undefined): LoadField | undefined => (m ? fields.get(m)?.() : undefined);

/** The reader's uniforms and the lookup, for a fragment shader: `loadLight(p)` at a point of the reader's own metres
 *  gives the ramp's color of the nearest street's class and its weight (0 where the scenario says nothing). */
export const LOAD_GLSL = /* glsl */ `
uniform sampler2D uLoadMap; uniform sampler2D uLoadTex; uniform vec4 uLoadBox; uniform vec2 uLoadDim; uniform vec3 uLoadCols[4]; uniform float uLoadOn;
vec4 loadLight(vec2 p) {
  vec2 q = clamp((p - uLoadBox.xy) / max(vec2(1e-3), uLoadBox.zw - uLoadBox.xy), 0.0, 1.0);
  vec2 e = floor(texture2D(uLoadMap, q).rg * 255.0 + 0.5);
  float idx = e.x + e.y * 256.0;
  float i = max(0.0, idx - 1.0);
  float k = floor(texture2D(uLoadTex, (vec2(mod(i, uLoadDim.x), floor(i / uLoadDim.x)) + 0.5) / uLoadDim).r * 255.0 + 0.5) * step(0.5, idx) * uLoadOn;
  vec3 c = k < 1.5 ? uLoadCols[0] : k < 2.5 ? uLoadCols[1] : k < 3.5 ? uLoadCols[2] : uLoadCols[3];
  float w = k < 0.5 ? 0.0 : k < 1.5 ? ${LOAD_WEIGHT[0].toFixed(2)} : k < 2.5 ? ${LOAD_WEIGHT[1].toFixed(2)} : k < 3.5 ? ${LOAD_WEIGHT[2].toFixed(2)} : ${LOAD_WEIGHT[3].toFixed(2)};
  return vec4(c, w);
}`;
