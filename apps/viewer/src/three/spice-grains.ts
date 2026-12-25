// The places on the plate as colored spices, one bead per place, in the scene of the taste layer
// (three/taste-relief-layer.ts: its group, its local meters around the block's middle, x east, y north, z up). Each
// bead is one point drawn as a flat disc of a fixed size on screen: the fill is the kind's exact color (no light on
// it: nothing bends a data color), an ink ring, a hairline in the plate's cream around it (the casing that keeps
// every kind readable on the cream plate and on the four leaves). The fall (a drop and two small bounces that end on
// the place's own coordinate, never past the plate's rim) and the resting height are computed here from the state
// the layer gives (the clip's clock): no clock of its own, no random.
import * as THREE from 'three';
import { WINDOW_GLSL } from '../core/taste-scene';
import { SPICE_KINDS, spiceFlight, spiceP, spicesState, type SpicePlan, type SpicesLook, type TableBead } from '../core/spices';

/** The scene's local frame, as the taste layer builds it (three/layer-camera.ts localFrame around the block's middle)
 *  and the plate in it (its center and radius, m). */
export interface SceneFrame { toLocal: (lng: number, lat: number) => [number, number]; plate: { x: number; y: number; r: number } }

const VERT = /* glsl */ `
attribute vec3 aColor; attribute vec3 aRing; attribute float aIn;
uniform float uPx; uniform float uHalo; uniform float uGobo; uniform float uBarDim; uniform vec3 uDisc;
varying vec3 vColor; varying vec3 vRing; varying float vPx;
${WINDOW_GLSL}
void main() {
  // the scene's one light: in the shade of the window's frame a bead keeps uBarDim of its own color (a plain factor on
  // the three channels: its hue does not move); in a pane's light it is exactly its kind's color
  float lightHere = uGobo > 0.5 ? mix(uBarDim, 1.0, windowAt(position.xy - uDisc.xy, position.z)) : 1.0;
  vColor = aColor * lightHere; vRing = aRing * lightHere; vPx = uPx * aIn;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aIn > 0.001 ? vPx + 2.0 * uHalo + 2.0 : 0.0;
}`;
const FRAG = /* glsl */ `
uniform vec3 uHaloColor; uniform float uHalo; uniform float uRingPx;
varying vec3 vColor; varying vec3 vRing; varying float vPx;
void main() {
  // pixels from the bead's center; the bead's radius, the ring inside it, the hairline outside it
  float size = vPx + 2.0 * uHalo + 2.0, r = length(gl_PointCoord - 0.5) * size, R = 0.5 * vPx;
  float a = 1.0 - smoothstep(R + uHalo - 0.5, R + uHalo + 0.5, r);
  if (a < 0.01) discard;
  // the edge: a hairline in a darker shade of the bead's own color (never black), and toward it the fill deepens a
  // little, as a round thing's does (the middle 70 % is the kind's exact color)
  vec3 c = mix(vColor, mix(vColor, vRing, 0.45), smoothstep(0.7 * R, R, r));
  c = mix(c, vRing, smoothstep(R - uRingPx - 0.5, R - uRingPx + 0.5, r));
  c = mix(c, uHaloColor, smoothstep(R - 0.5, R + 0.5, r));
  gl_FragColor = vec4(c, a);
}`;

export interface SpiceEnv {
  /** The leaf's height (m) under bead `i` of the plan at this frame (core/taste-relief.ts spotHeight); absent: the plate. */
  heightAt?: (i: number) => number;
  /** A gathered bead (core/spice-gather.ts): where bead `i` is at this frame, in the layer's own meters (x, y) and its
   *  height over the plate (m), in place of its coordinate; null: the bead is on its coordinate. */
  at?: (i: number) => { x: number; y: number; z: number } | null;
  /** Reduced motion: every bead at rest at once. */
  still?: boolean;
}
export interface SpiceGrains {
  readonly points: THREE.Points;
  readonly count: number;
  /** The fall at `k` (core/spices.ts spicesState: 0 none has left .. 1 all at rest). */
  set(k: number, env?: SpiceEnv): void;
  /** The same from the step's own seconds on the clip's clock. */
  update(u: number, env?: SpiceEnv): void;
  /** The frame's size in device pixels (every render), and the meters one pixel covers at the plate when known. */
  setViewport(w: number, h: number, metersPerPx?: number): void;
  setLook(look: SpicesLook): void;
  dispose(): void;
}

const rgb = (hex: string) => { const n = parseInt(hex.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

/** The beads of a plan (core/spices.ts spicePlan: the places on the plate, one each), added to `group`. */
/** The scene's one light, as the taste layer shares it (its own uniform objects: uGobo, uBarDim, uDisc, uWinA..uWinD); absent: no window. */
export type SceneLight = Record<string, { value: unknown }>;
const noLight = (): SceneLight => ({ uGobo: { value: 0 }, uBarDim: { value: 1 }, uDisc: { value: new THREE.Vector3() }, uWinA: { value: new THREE.Vector4() }, uWinB: { value: new THREE.Vector4() }, uWinC: { value: new THREE.Vector4() }, uWinD: { value: new THREE.Vector4() } });
export function buildSpiceGrains(group: THREE.Group, frame: SceneFrame, plan: SpicePlan, lookIn: SpicesLook, light: SceneLight = noLight()): SpiceGrains {
  let look = lookIn, lift = 16, lastK = -1, lastEnv: SpiceEnv | undefined;
  const n = plan.beads.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), grow = new Float32Array(n);
  const xy = plan.beads.map((b) => frame.toLocal(b.lng, b.lat));
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  const ringCol = new Float32Array(n * 3);
  geom.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  geom.setAttribute('aRing', new THREE.BufferAttribute(ringCol, 3));
  geom.setAttribute('aIn', new THREE.BufferAttribute(grow, 1).setUsage(THREE.DynamicDrawUsage));
  // the colors as written (sRGB), straight to the frame: the shader converts nothing
  const uniforms = { ...light, uPx: { value: look.sizePx }, uHalo: { value: 0.75 }, uRingPx: { value: 0.6 }, uHaloColor: { value: new THREE.Vector3() } };
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthTest: true, depthWrite: false });
  const points = new THREE.Points(geom, mat);
  points.frustumCulled = false; points.renderOrder = 5; points.visible = false; points.name = 'spice-grains';
  const paint = () => {
    plan.beads.forEach((b, i) => { const k = look.colors[b.kind] ? b.kind : SPICE_KINDS[SPICE_KINDS.length - 1]; col.set(rgb(look.colors[k]), i * 3); ringCol.set(rgb(look.rings[k]), i * 3); });
    geom.getAttribute('aColor').needsUpdate = true; geom.getAttribute('aRing').needsUpdate = true;
    uniforms.uHaloColor.value.set(...(rgb(look.halo) as [number, number, number]));
  };
  const set = (k: number, env?: SpiceEnv) => {
    lastK = k; lastEnv = env;
    points.visible = look.enabled && k > 0 && n > 0;
    if (!points.visible) return;
    for (let i = 0; i < n; i++) {
      // the bead's own flight (core/spices.ts spiceFlight): a drop, two bounces toward its place, then it lies there
      const own = env?.still ? 1 : spiceP(k, plan.beads[i].turn, look.air), c = frame.plate, at = spiceFlight(own, plan.beads[i].i, [xy[i][0] - c.x, xy[i][1] - c.y], c.r, look.drop);
      // gathered (the dish is drawn): the bead is where its flight or its heap puts it, not on its coordinate
      const g = own >= 1 ? env?.at?.(i) : null;
      if (g) { pos[i * 3] = g.x; pos[i * 3 + 1] = g.y; pos[i * 3 + 2] = g.z + lift; grow[i] = 1; continue; }
      pos[i * 3] = c.x + at.x; pos[i * 3 + 1] = c.y + at.y; pos[i * 3 + 2] = (env?.heightAt?.(i) ?? 0) + lift + at.z;
      // a bead appears as it leaves (full size after the first third of its drop), and is not there before its turn
      grow[i] = Math.min(1, own * 6);
    }
    geom.getAttribute('position').needsUpdate = true; geom.getAttribute('aIn').needsUpdate = true;
  };
  paint();
  group.add(points);
  return {
    points, count: n, set,
    update: (u, env) => set(spicesState(look, u, env?.still), env),
    setViewport: (w, h, metersPerPx) => {
      const scale = Math.min(w, h) / 1080;
      uniforms.uPx.value = look.sizePx * scale; uniforms.uHalo.value = Math.max(0.6, 0.75 * scale); uniforms.uRingPx.value = Math.max(0.5, look.ringPx * scale);
      // the bead sits on its leaf: its center half a bead over the surface
      const next = metersPerPx && metersPerPx > 0 ? Math.max(4, 0.5 * look.sizePx * scale * metersPerPx) : 16;
      if (Math.abs(next - lift) > 0.05 * lift) { lift = next; if (lastK >= 0) set(lastK, lastEnv); }
    },
    setLook: (l) => { look = l; paint(); if (lastK >= 0) set(lastK, lastEnv); },
    dispose: () => { group.remove(points); geom.dispose(); mat.dispose(); },
  };
}

export interface TableBeads { set(k: number): void; setViewport(w: number, h: number, metersPerPx?: number): void; setLook(look: SpicesLook): void; dispose(): void; readonly count: number }
/** The places beyond the plate as beads on the table (core/spices.ts beyondBeads): the same bead (fill by kind, ink
 *  ring, cream hairline, the same size on screen), lying on the table at `z` m. `k` 0..1: how far they are in. */
export function buildTableBeads(group: THREE.Group, frame: SceneFrame, beads: readonly TableBead[], lookIn: SpicesLook, z = 3, light: SceneLight = noLight()): TableBeads {
  let look = lookIn, lift = 16;
  const n = beads.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), grow = new Float32Array(n);
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  const ringCol = new Float32Array(n * 3);
  geom.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  geom.setAttribute('aRing', new THREE.BufferAttribute(ringCol, 3));
  geom.setAttribute('aIn', new THREE.BufferAttribute(grow, 1).setUsage(THREE.DynamicDrawUsage));
  const uniforms = { ...light, uPx: { value: look.sizePx }, uHalo: { value: 0.75 }, uRingPx: { value: 0.6 }, uHaloColor: { value: new THREE.Vector3() } };
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthTest: true, depthWrite: false });
  const points = new THREE.Points(geom, mat);
  points.frustumCulled = false; points.renderOrder = 5; points.visible = false; points.name = 'table-beads';
  const place = () => { beads.forEach((b, i) => { pos[i * 3] = frame.plate.x + b.x; pos[i * 3 + 1] = frame.plate.y + b.y; pos[i * 3 + 2] = z + lift; }); geom.getAttribute('position').needsUpdate = true; };
  const paint = () => {
    beads.forEach((b, i) => { const k = look.colors[b.kind] ? b.kind : SPICE_KINDS[SPICE_KINDS.length - 1]; col.set(rgb(look.colors[k]), i * 3); ringCol.set(rgb(look.rings[k]), i * 3); });
    geom.getAttribute('aColor').needsUpdate = true; geom.getAttribute('aRing').needsUpdate = true;
    uniforms.uHaloColor.value.set(...(rgb(look.halo) as [number, number, number]));
  };
  place(); paint();
  group.add(points);
  return {
    count: n,
    set: (k) => { points.visible = look.enabled && look.beyond && k > 0.001 && n > 0; if (points.visible) { grow.fill(Math.min(1, Math.max(0, k))); geom.getAttribute('aIn').needsUpdate = true; } },
    setViewport: (w, h, metersPerPx) => {
      const scale = Math.min(w, h) / 1080;
      uniforms.uPx.value = look.sizePx * scale; uniforms.uHalo.value = Math.max(0.6, 0.75 * scale); uniforms.uRingPx.value = Math.max(0.5, look.ringPx * scale);
      const next = metersPerPx && metersPerPx > 0 ? Math.max(4, 0.5 * look.sizePx * scale * metersPerPx) : 16;
      if (Math.abs(next - lift) > 0.05 * lift) { lift = next; place(); }
    },
    setLook: (l) => { look = l; paint(); },
    dispose: () => { group.remove(points); geom.dispose(); mat.dispose(); },
  };
}
