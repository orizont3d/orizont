// The GHSL hectare cells as one instanced layer of columns in the map's WebGL context, each rising (an ease-out
// over `rise` seconds) when its epoch arrives (core/hectare-rise.ts), the earlier epochs settled. Per cell its four
// corners (the Mollweide grid's slant kept), its start time, its height and its epoch's colour (the flat map's own
// ramp); per frame one uniform, the step's seconds. A cell not yet risen is not drawn; a rising one's top is lit a
// little brighter until it settles. Its own chunk, loaded by map/hectare-rise.ts.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { exporting } from '../core/anim-clock';
import { cellCorners, frontOrder, outerSides, waterCorners } from '../core/hectare-rise';
import { finestFeatures, polygonsOf } from '../core/tiles';
import { drawLayer, localFrame, type ToLocal } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

const VERT = /* glsl */ `
attribute vec4 aA;      // corners 0 and 1 (local metres)
attribute vec4 aB;      // corners 2 and 3
attribute vec4 aMeta;   // the start (seconds into the step), the height (m), the ground (m), hatched until (s)
attribute vec4 aColor;  // the colour, its epoch in w
attribute vec4 aTimes;  // 'water': the four corners' arrival times (core/hectare-rise.ts waterCorners)
attribute vec4 aEdge;   // 1 where a side (S, E, N, W) is on the outline of its wave's patch (outerSides)
uniform float uWater;
varying float vArrive;
varying vec4 vEdge;
uniform float uTime;
uniform float uRise;
uniform float uLift;
uniform float uDown;
uniform float uHold;
uniform float uSettle;
uniform float uHatch;
uniform float uFocusAfter;
uniform float uFocusK;
uniform float uDim;
varying vec3 vLocal;
varying vec3 vColor;
varying float vK;
varying vec2 vUV;
varying float vFocus;
varying float vNew;
void main() {
  float corner = position.x;
  vec2 p = corner < 0.5 ? aA.xy : corner < 1.5 ? aA.zw : corner < 2.5 ? aB.xy : aB.zw;
  float u = uRise > 0.0 ? clamp((uTime - aMeta.x) / uRise, 0.0, 1.0) : step(aMeta.x, uTime);
  float k = 1.0 - pow(1.0 - u, 3.0);
  float h = k;
  // Up over uRise, held uHold, down over uDown. uSettle > 0: the pulse comes down to a height by the
  // cell's epoch (the newest the tallest, uSettle of the full height at 2020), not to the floor; the
  // lift lowers them all at the scene's end.
  float rest = uSettle * clamp((aColor.w - 1975.0) / 45.0, 0.0, 1.0);
  if (uDown > 0.0) { float d = clamp((uTime - aMeta.x - uRise - uHold) / uDown, 0.0, 1.0); h = k * mix(1.0, rest, d * d * (3.0 - 2.0 * d)); }
  // Outside its pulse a cell is 2D, a coloured surface on the ground (no plate, no walls: they fold to nothing).
  vec3 pos = vec3(p, aMeta.z + 0.5 + position.y * aMeta.y * h * uLift);
  // On the zoom on Borhanci the cells after uFocusAfter at full light with a fine edge, the others dimmed to 40 %
  // (uFocusK the weight of it); uDim dims every cell (one hectare outlined over them).
  float isNew = uFocusAfter > 0.0 ? step(uFocusAfter + 0.5, aColor.w) : 0.0;
  float k2 = uFocusAfter > 0.0 ? uFocusK : 0.0;
  vec3 col = aColor.rgb * mix(1.0, mix(0.4, 1.0, isNew), k2) * uDim;
  vFocus = isNew * k2;
  vUV = corner < 0.5 ? vec2(0.0, 0.0) : corner < 1.5 ? vec2(1.0, 0.0) : corner < 2.5 ? vec2(1.0, 1.0) : vec2(0.0, 1.0);
  // The epoch now appearing hatched, from its cells' start to the next epoch's (uHatch).
  vNew = uHatch * step(aMeta.x, uTime) * step(uTime, aMeta.w);
  vK = k; vColor = col; vLocal = pos;
  // 'water': flat, drawn once the front reaches its first corner; the fragment fills it from there.
  vEdge = aEdge;
  vArrive = corner < 0.5 ? aTimes.x : corner < 1.5 ? aTimes.y : corner < 2.5 ? aTimes.z : aTimes.w;
  if (uWater > 0.5) { vK = step(min(min(aTimes.x, aTimes.y), min(aTimes.z, aTimes.w)), uTime); vLocal = vec3(p, aMeta.z + 0.5); pos = vLocal; }
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}`;
const FRAG = /* glsl */ `
uniform vec3 uSun;
uniform float uOpacity;
uniform float uGlow;
varying vec3 vLocal;
varying vec3 vColor;
varying float vK;
varying vec2 vUV;
varying float vFocus;
varying float vNew;
uniform float uFade;
uniform float uWater;
uniform float uTime;
uniform float uSoft;
uniform float uWave;
uniform float uHalo;
uniform float uRim;
varying float vArrive;
varying vec4 vEdge;
float hash2(vec2 q) { return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
// Smooth value noise over ~70 m, for a front a little uneven (a delay only: nothing fills before its time).
float wave(vec2 p) {
  vec2 q = p / 70.0, i = floor(q), f = fract(q), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), u.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), u.x), u.y);
}
void main() {
  if (vK <= 0.001) discard;
  if (uWater > 0.5) {
    // The liquid front: where the clock has passed this point's arrival (+ the small wave), filled, a soft edge.
    float a = uTime - vArrive - wave(vLocal.xy) * uWave;
    float fill = smoothstep(0.0, uSoft, a);
    if (fill <= 0.001) discard;
    // The halo: the fresh surface lit in its epoch's colour, brightest on the front, down to the legend's tone.
    float hk = uHalo > 0.0 ? exp(-max(a, 0.0) / (0.4 * uHalo)) : 0.0;
    vec3 lit = min(vColor * 1.9 + 0.08, vec3(1.0));
    vec3 c = mix(vColor, lit, hk * 0.85);
    // The rim: the patch's outline (the sides flagged outer), about 3 px wide on screen, lit as the front reaches it and
    // fading over uRim s to nothing (the legend's colour left, no outline).
    vec2 px = min(vUV, 1.0 - vUV) / max(fwidth(vUV), vec2(1e-4));
    float d = 1e4;
    if (vEdge.x > 0.5) d = min(d, px.y * step(vUV.y, 0.5) + 1e4 * step(0.5, vUV.y));
    if (vEdge.y > 0.5) d = min(d, px.x * step(0.5, vUV.x) + 1e4 * step(vUV.x, 0.5));
    if (vEdge.z > 0.5) d = min(d, px.y * step(0.5, vUV.y) + 1e4 * step(vUV.y, 0.5));
    if (vEdge.w > 0.5) d = min(d, px.x * step(vUV.x, 0.5) + 1e4 * step(0.5, vUV.x));
    // A cyan line about 5-6 px with a small glow round it, at
    // full strength for 0.45 uRim s, then out over the next 0.55 uRim s.
    float rk = uRim > 0.0 ? 1.0 - smoothstep(0.45 * uRim, uRim, max(a, 0.0)) : 0.0;
    float core = 1.0 - smoothstep(4.5, 6.0, d), glow = (1.0 - smoothstep(6.0, 14.0, d)) * 0.45;
    float rim = max(core, glow) * rk;
    c = mix(c, vec3(0.45, 0.97, 1.0), rim);
    gl_FragColor = vec4(c, min(1.0, uOpacity + 0.15 * hk + rim) * fill);
    return;
  }
  vec3 n = normalize(cross(dFdx(vLocal), dFdy(vLocal)));
  float top = step(0.9, abs(n.z));
  float lit = max(dot(n, uSun), dot(-n, uSun));
  float shade = mix(0.62 + 0.3 * max(0.0, lit), 1.0, top);
  vec3 c = vColor * shade;
  c = mix(c, vec3(1.0), top * uGlow * (1.0 - vK));
  // The fine edge of a focused cell's top (its corners' coordinates interpolated over the face).
  vec2 e = min(vUV, 1.0 - vUV) / max(fwidth(vUV), vec2(1e-4));
  float edge = 1.0 - smoothstep(0.6, 1.6, min(e.x, e.y));
  c = mix(c, vec3(1.0), top * vFocus * edge * 0.8);
  // Fine diagonal hatching in screen space on the newest epoch's cells ('s hatch, on the GPU).
  float stripe = step(mod(gl_FragCoord.x + gl_FragCoord.y, 7.0), 1.6);
  c = mix(c, vec3(0.96, 0.98, 1.0), vNew * stripe * 0.75);
  // Flat cells fade in on their colour (uFade 1), the 3D columns as before.
  gl_FragColor = vec4(c, uOpacity * mix(1.0, vK, uFade));
}`;

// The column as 10 triangles over 4 corners (position.x the corner, position.y 0 at the ground, 1 at the top): the top
// and the four walls; no floor.
function columnTemplate(): Float32Array {
  const v: number[] = [];
  const at = (c: number, top: number) => v.push(c, top, 0);
  for (const [a, b, c] of [[0, 1, 2], [0, 2, 3]]) { at(a, 1); at(b, 1); at(c, 1); }
  for (let e = 0; e < 4; e++) { const a = e, b = (e + 1) % 4; at(a, 0); at(b, 0); at(b, 1); at(a, 0); at(b, 1); at(a, 1); }
  return new Float32Array(v);
}

/** Where a cell of the run stands: its start time, height and colour (#rrggbb); null when its epoch is not shown. */
export type CellPlan = (id: string, epoch: number, front?: number) => { start: number; height: number; color: string; until?: number; floor?: number } | null;

export class HectareRiseLayer implements CustomLayerInterface {
  readonly id = 'three:hectare-rise';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private mesh?: THREE.Mesh;
  private origin = new THREE.Matrix4();
  private toLocal?: ToLocal;
  private source: string;
  private plan: CellPlan;
  private dirty = true;
  private known = '';
  private uniforms = { uTime: { value: 0 }, uRise: { value: 0.6 }, uLift: { value: 1 }, uDown: { value: 0 }, uHold: { value: 0 }, uSettle: { value: 0 }, uHatch: { value: 0 }, uFade: { value: 0 }, uFocusAfter: { value: 0 }, uFocusK: { value: 0 }, uDim: { value: 1 }, uWater: { value: 0 }, uRim: { value: 0 }, uSoft: { value: 0.6 }, uWave: { value: 0 }, uHalo: { value: 0 }, uSun: { value: new THREE.Vector3(0.3, 0.3, 0.9) }, uOpacity: { value: 0.95 }, uGlow: { value: 0.35 } };
  private material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, side: THREE.DoubleSide, transparent: true, depthWrite: true });
  /** False once the layer could not draw: map/hectare-rise.ts then runs the flat cells instead. */
  ok = true;
  /** Whether its columns are built (cells of loaded tiles); until then the flat cells stand in. */
  get built() { return !!this.mesh; }
  /** Called once when the layer finds it cannot draw. */
  onFail?: () => void;

  constructor(source: string, plan: CellPlan, look: { rise: number; opacity: number; glow: number; down?: number; hold?: number; focusAfter?: number; settle?: string; hatch?: boolean; height?: number; grow?: string; halo?: number; rim?: number; groups?: number[] }) {
    this.source = source; this.plan = plan;
    this.setLook(plan, look);
  }

  /** The step's seconds: one uniform, no rebuild. */
  /** The columns' height factor (1 standing, 0 flat plates), a uniform: nothing rebuilt. */
  /** The focus's weight (0..1) and every cell's dimming (1 none), uniforms: nothing rebuilt. */
  /** The cells' share of their opacity (0 hidden: the rings in their place), a uniform. */
  setShown(k: number) { const v = this.baseOpacity * k; if (this.uniforms.uOpacity.value === v) return; this.uniforms.uOpacity.value = v; this.map?.triggerRepaint(); }
  private baseOpacity = 0.95;
  setFocus(k: number, dim: number) { const u = this.uniforms; if (u.uFocusK.value === k && u.uDim.value === dim) return; u.uFocusK.value = k; u.uDim.value = dim; this.map?.triggerRepaint(); }
  setLift(k: number) { if (this.uniforms.uLift.value === k) return; this.uniforms.uLift.value = k; this.map?.triggerRepaint(); }
  /** Reduced motion: no halo (the epochs as they stand). */
  setCalm(still: boolean) { const v = still ? 0 : this.halo, r = still ? 0 : this.rim; if (this.uniforms.uHalo.value === v && this.uniforms.uRim.value === r) return; this.uniforms.uHalo.value = v; this.uniforms.uRim.value = r; this.map?.triggerRepaint(); }
  private halo = 0;
  private rim = 0;
  /** The group a cell's epoch runs with (core/hectare-rise.ts groupEpochs), for its place in the wave. */
  private group = (e: number) => e;
  setTime(s: number) { if (this.uniforms.uTime.value === s) return; this.uniforms.uTime.value = s; this.map?.triggerRepaint(); }

  /** A new run (another step): the cells' starts, heights and colours again. */
  setLook(plan: CellPlan, look: { rise: number; opacity: number; glow: number; down?: number; hold?: number; focusAfter?: number; settle?: string; hatch?: boolean; height?: number; grow?: string; halo?: number; rim?: number; groups?: number[] }) {
    this.plan = plan;
    this.uniforms.uRise.value = look.rise; this.uniforms.uDown.value = look.down ?? 0; this.uniforms.uHold.value = look.hold ?? 0; this.uniforms.uSettle.value = look.settle === 'year' ? 0.4 : 0; this.uniforms.uHatch.value = look.hatch ? 1 : 0; this.uniforms.uFade.value = (look.height ?? 1) > 0 ? 0 : 1;
    // Flat cells write no depth, so the lines draped on the terrain (the outlined hectare, the spot) are
    // not hidden under them.
    this.material.depthWrite = (look.height ?? 1) > 0;
    // A flat plate sits at its centre's height,
    // so on a slope part of it would hide under the ground; flat cells are drawn over the terrain instead.
    this.material.depthTest = (look.height ?? 1) > 0; this.uniforms.uFocusAfter.value = look.focusAfter ?? 0; this.uniforms.uOpacity.value = look.opacity; this.baseOpacity = look.opacity; this.uniforms.uGlow.value = look.glow;
    this.material.transparent = look.opacity < 1;
    // 'water' (flat cells only): the fill's soft edge over `rise` s, the wave a fifth of it, the halo's seconds.
    const water = look.grow === 'water' && !((look.height ?? 1) > 0);
    this.uniforms.uWater.value = water ? 1 : 0; this.uniforms.uSoft.value = Math.max(0.05, look.rise); this.uniforms.uWave.value = water ? 0.2 * look.rise : 0;
    const bounds = [...(look.groups ?? [])].sort((a, b) => a - b);
    this.group = (e: number) => bounds.find((b) => b >= e) ?? e;
    this.halo = water ? Math.max(0, look.halo ?? 0) : 0; this.uniforms.uHalo.value = this.halo;
    this.rim = water ? Math.max(0, look.rim ?? 0) : 0; this.uniforms.uRim.value = this.rim;
    if (water) this.material.transparent = true;
    this.known = ''; this.dirty = true;
    if (this.map) this.build();
  }

  /** The sun's direction in the local frame (x east, y north, z up), for the walls' shading. */
  setSun(sun: [number, number, number]) { this.uniforms.uSun.value.set(sun[0], sun[1], sun[2]).normalize(); this.map?.triggerRepaint(); }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    try { this.renderer = mapRenderer(map, gl); } catch { this.ok = false; this.onFail?.(); return; }
    map.on('sourcedata', this.onData);
    map.on('idle', this.onIdle);
    this.build();
  }

  onRemove() {
    this.map?.off('sourcedata', this.onData);
    this.map?.off('idle', this.onIdle);
    if (this.later) { window.clearTimeout(this.later); this.later = 0; }
    this.mesh?.geometry.dispose(); this.material.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  // The map is never 'idle' while the Play preview draws every frame, so a
  // build waiting for it never came (the export waits for idle, so it built there). New tiles now build within a
  // fifth of a second as well, coalesced; 'idle' still builds at once.
  private later = 0;
  private onData = (e: { sourceId?: string; tile?: unknown }) => {
    if (!e.tile || e.sourceId !== this.source) return;
    this.dirty = true;
    if (!this.later) this.later = window.setTimeout(() => { this.later = 0; if (this.dirty) this.build(); }, 200);
  };
  private onIdle = () => { if (this.dirty) this.build(); };

  /** The cells of the loaded tiles, each once (its pieces across tile edges put back together), as columns. */
  private build() {
    const m = this.map;
    if (!m || !m.getSource(this.source)) return;
    this.dirty = false;
    const pieces = new Map<string, { epoch: number; pts: [number, number][] }>();
    for (const f of finestFeatures(m, this.source, 'growth')) {
      const p = f.properties as Record<string, unknown>;
      const id = String(p.id ?? ''), epoch = Number(p.epoch);
      if (!id || !Number.isFinite(epoch)) continue;
      let c = pieces.get(id);
      if (!c) pieces.set(id, c = { epoch, pts: [] });
      for (const poly of polygonsOf(f.geometry)) for (const q of poly[0] ?? []) c.pts.push([q[0], q[1]]);
    }
    const key = `${pieces.size}|${[...pieces.values()].reduce((a, c) => a + c.pts.length, 0)}`;
    if (key === this.known && this.mesh) return;
    this.known = key;
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh = undefined; }
    if (!pieces.size) return;
    if (!this.toLocal) {
      let lng = 0, lat = 0, n = 0;
      for (const c of pieces.values()) { lng += c.pts[0][0]; lat += c.pts[0][1]; n++; }
      this.toLocal = localFrame([lng / n, lat / n], this.origin);
    }
    const a: number[] = [], b: number[] = [], meta: number[] = [], color: number[] = [], times: number[] = [];
    const placed: { id: string; corners: [number, number][]; start: number; floor: number; group: number }[] = [];
    const col = new THREE.Color();
    // Each cell's place in its epoch's front (outward from the older cells), for a look that grows that way.
    const front = frontOrder([...pieces].map(([id, c]) => { let x = 0, y = 0; for (const q of c.pts) { const l = this.toLocal!(q[0], q[1]); x += l[0]; y += l[1]; } return { id, epoch: this.group(c.epoch), x: x / c.pts.length, y: y / c.pts.length }; }));
    for (const [id, c] of pieces) {
      const plan = this.plan(id, c.epoch, front.get(id));
      if (!plan) continue;
      const corners = cellCorners(c.pts.map(([lng, lat]) => this.toLocal!(lng, lat)));
      if (!corners) continue;
      let lng = 0, lat = 0;
      for (const q of c.pts) { lng += q[0]; lat += q[1]; }
      const ground = m.queryTerrainElevation?.([lng / c.pts.length, lat / c.pts.length]) ?? 0;
      a.push(corners[0][0], corners[0][1], corners[1][0], corners[1][1]);
      b.push(corners[2][0], corners[2][1], corners[3][0], corners[3][1]);
      placed.push({ id, corners, start: plan.start, floor: plan.floor ?? -Infinity, group: this.group(c.epoch) });
      meta.push(Number.isFinite(plan.start) ? plan.start : -1e6, plan.height, ground ?? 0, plan.until ?? -1e6);
      // The theme's values as they are (the shader writes them straight to the map's canvas, as MapLibre does).
      col.setStyle(plan.color, THREE.LinearSRGBColorSpace);
      color.push(col.r, col.g, col.b, c.epoch);
    }
    const n = meta.length / 4;
    if (!n) return;
    // 'water': the corners' arrival times, shared with the neighbours (else each corner at the cell's own start).
    const corners = this.uniforms.uWater.value > 0.5 ? waterCorners(placed) : null;
    const fin = (t: number) => (Number.isFinite(t) ? t : -1e6);
    const edges = this.uniforms.uWater.value > 0.5 && this.rim > 0 ? outerSides(placed) : null;
    const edge: number[] = [];
    for (const c of placed) edge.push(...(edges?.get(c.id) ?? [0, 0, 0, 0]));
    for (const c of placed) { const t = corners?.get(c.id) ?? [c.start, c.start, c.start, c.start]; times.push(fin(t[0]), fin(t[1]), fin(t[2]), fin(t[3])); }
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(columnTemplate(), 3));
    geo.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(a), 4));
    geo.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(b), 4));
    geo.setAttribute('aMeta', new THREE.InstancedBufferAttribute(new Float32Array(meta), 4));
    geo.setAttribute('aEdge', new THREE.InstancedBufferAttribute(new Float32Array(edge), 4));
    geo.setAttribute('aTimes', new THREE.InstancedBufferAttribute(new Float32Array(times), 4));
    geo.setAttribute('aColor', new THREE.InstancedBufferAttribute(new Float32Array(color), 4));
    geo.instanceCount = n;
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    m.triggerRepaint();
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.ok) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    // New tiles in an export: gathered again on the frame that waits for them (no idle event between frames).
    if (this.dirty && exporting()) this.build();
    if (!this.mesh) return;
    try { drawLayer(this.renderer, this.scene, this.camera, args, this.origin); } catch { this.ok = false; this.onFail?.(); }
  }
}
