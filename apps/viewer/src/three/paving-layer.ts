// The paved areas OpenStreetMap tags with their surface
// (pipeline/sources/paving_osm.py: setts on Unirii Square, slabs on its edges), drawn at street zoom with a procedural
// texture (our own, no picture): small square granite setts in staggered rows or large slabs, the joints darker, each
// stone its own tone (grey granite, 086m / 083m), the pattern box-filtered to its mean as the stones get
// under two pixels; faded in from fx.paving.fromZoom. The surface is mapped; the texture is illustrative.
import { clipRingToDisc, type Disc } from '../core/disc-clip';
import * as THREE from 'three';
import { MercatorCoordinate, type CustomLayerInterface, type CustomRenderMethodInput, type Map as MLMap } from 'maplibre-gl';
import { drapeHeights, subdivide, terrainKey } from '../core/drape';
import { groundAt, TerrainRevision } from './terrain-ground';
import { DRAPE_FLAG } from '../core/drape-flag';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { drawLayer, localFrame } from './layer-camera';
import { setPavingOrigin } from '../core/closeup';

import { RL_GLSL, RL_UNIFORMS_GLSL, adoptRl, rlUniforms } from './realism-light-glsl';
import { setRlCsm } from './realism-light-layer';

export interface PavingLook { fromZoom: number; color: string; joint: string }
export interface PavedArea { kind: 'sett' | 'slabs'; rings: [number, number][][] }

const VERT = /* glsl */ `
attribute float aKind;
varying vec2 vP;
varying vec3 vPos;
varying float vKind;
void main() { vP = position.xy; vPos = position; vKind = aKind; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const FRAG = /* glsl */ `
precision highp float;
varying vec2 vP;
varying float vKind;
uniform vec3 uBase;
uniform vec3 uJoint;
uniform float uFade;
varying vec3 vPos;
${RL_UNIFORMS_GLSL}
${RL_GLSL}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  bool sett = vKind < 0.5;
  vec2 size = sett ? vec2(0.11, 0.11) : vec2(0.6, 0.4);
  vec2 p = vP / size;
  float row = floor(p.y);
  p.x += mod(row, 2.0) * 0.5;
  vec2 id = floor(p), f = fract(p), w = fwidth(p);
  float jw = sett ? 0.1 : 0.03;
  vec2 e = smoothstep(vec2(0.0), w * 1.2 + jw, min(f, 1.0 - f));
  float joint = 1.0 - e.x * e.y;
  float tone = 0.84 + 0.24 * hash(id) + (sett ? 0.0 : 0.06);
  vec3 stone = uBase * tone;
  vec3 c = mix(stone, uJoint, joint);
  // The pattern goes to its mean before a stone is under ~10 px
  // (moire), gone by ~5 px; it was from 4 px to 1.3 px
  float detail = 1.0 - smoothstep(0.1, 0.2, max(w.x, w.y));
  vec3 mean = mix(uBase, uJoint, sett ? 0.2 : 0.06);
  vec3 col = mix(mean, c, detail);
  // The stones lit by the map's one light (the Sun on a level
  // ground, the hemisphere, the baked sky), under the Sun's shadow cascades; without it the colours as they were
  if (uRl > 0.5) { vec3 up = vec3(0.0, 0.0, 1.0); col *= rlLight(up, max(uRlSun.z, 0.0), rlShadow(vPos, up, 1.0), 1.0); }
  gl_FragColor = vec4(col, uFade);
}`;

export class PavingLayer implements CustomLayerInterface {
  readonly id = 'three:paving';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private mesh?: THREE.Mesh;
  private origin = new THREE.Matrix4();
  private uniforms = { uBase: { value: new THREE.Color('#8a8680') }, uJoint: { value: new THREE.Color('#4a4743') }, uFade: { value: 0 }, ...rlUniforms() };
  private material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, side: THREE.DoubleSide });
  private areas: PavedArea[];
  private look: PavingLook;
  // On the 3D terrain the paving lies on it (it was at 0.03 m, under the relief); built again when the terrain's
  // exaggeration or tiles change, and waits (nothing drawn) while a vertex has no ground yet. Behind
  // core/drape-flag.ts: off, built once at 0.03 m as before, no listener.
  private revision = new TerrainRevision();
  private builtKey = '';
  constructor(areas: PavedArea[], look: PavingLook) { this.areas = areas; this.look = look; this.applyLook(); }
  setLook(look: PavingLook) { this.look = look; this.applyLook(); }
  // the colours as written: this shader writes them as they are, without Color.set's conversion
  private applyLook() { this.uniforms.uBase.value.setHex(parseInt(this.look.color.slice(1), 16), THREE.LinearSRGBColorSpace); this.uniforms.uJoint.value.setHex(parseInt(this.look.joint.slice(1), 16), THREE.LinearSRGBColorSpace); }
  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) { this.map = map; this.renderer = mapRenderer(map, gl); adoptRl(this.uniforms as unknown as Record<string, { value: unknown }>, map); if (DRAPE_FLAG.enabled) { this.revision.watch(map); map.on('idle', this.onIdle); } this.build(); }
  private onIdle = () => { if (this.map && this.keyNow() !== this.builtKey) { this.build(); this.map.triggerRepaint(); } };
  private keyNow() { const t = this.map?.getTerrain(); return t ? `${terrainKey(t)}:${this.revision.value}` : 'flat'; }
  onRemove() { this.map?.off('idle', this.onIdle); this.revision.unwatch(); this.mesh?.geometry.dispose(); this.material.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; }
  private build() {
    const at = this.areas[0]?.rings[0]?.[0];
    if (!at) return;
    const toLocal = localFrame({ lng: at[0], lat: at[1] }, this.origin);
    // The grid's origin, for the close-up's stones to lie on these (core/closeup.ts settPhase)
    setPavingOrigin([at[0], at[1]]);
    const pos: number[] = [], kind: number[] = [];
    const m = this.map, onTerrain = DRAPE_FLAG.enabled && !!m?.getTerrain();
    const key = this.keyNow();
    // local metres back to lng / lat, for the ground under each vertex
    const o = MercatorCoordinate.fromLngLat({ lng: at[0], lat: at[1] }, 0), s = o.meterInMercatorCoordinateUnits();
    const ground = (x: number, y: number) => { const ll = new MercatorCoordinate(o.x + x * s, o.y - y * s, 0).toLngLat(); return groundAt(m!, ll.lng, ll.lat); };
    for (const a of this.areas) {
      const [outer, ...holes] = a.rings.map((r) => r.map(([x, y]) => new THREE.Vector2(...toLocal(x, y))));
      if (!outer || outer.length < 4) continue;
      const contour = outer.slice(0, -1), hs = holes.map((h) => h.slice(0, -1));
      const all = [...contour, ...hs.flat()];
      const xy: number[] = [];
      for (const tri of THREE.ShapeUtils.triangulateShape(contour, hs)) for (const k of tri) xy.push(all[k].x, all[k].y);
      // On the terrain: cut to <= 8 m triangles so the paving bends with the relief, each vertex on its ground
      const flat = onTerrain ? subdivide(xy, 8) : xy;
      const z = onTerrain ? drapeHeights(flat, ground, 0.08) : null;
      if (onTerrain && !z) { this.builtKey = ''; if (this.mesh) this.mesh.visible = false; return; }
      for (let i = 0; i < flat.length / 2; i++) { pos.push(flat[i * 2], flat[i * 2 + 1], z ? z[i] : 0.03); kind.push(a.kind === 'sett' ? 0 : 1); }
    }
    this.builtKey = key;
    if (this.mesh) this.mesh.visible = true;
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    geom.setAttribute('aKind', new THREE.BufferAttribute(new Float32Array(kind), 1));
    if (this.mesh) { this.mesh.geometry.dispose(); this.mesh.geometry = geom; }
    else { this.mesh = new THREE.Mesh(geom, this.material); this.mesh.frustumCulled = false; this.scene.add(this.mesh); }
  }
  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.mesh || !this.map) return;
    const z = this.map.getZoom(), fade = Math.min(1, Math.max(0, (z - (this.look.fromZoom - 0.5)) / 0.5));
    if (fade <= 0 || args.defaultProjectionData.projectionTransition > 0.01) return;
    this.uniforms.uFade.value = fade;
    setRlCsm(this.map, this.origin, this.uniforms);
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}

/** The areas of a GeoJSON of paved polygons (pipeline/sources/paving_osm.py). Pure. */
/** Every ring cut at the disc's circle (core/disc-clip.ts); an area with no outer ring left goes. */
export function pavedInDisc(areas: PavedArea[], disc: Disc | null): PavedArea[] {
  if (!disc) return areas;
  const out: PavedArea[] = [];
  for (const a of areas) {
    const outer = a.rings[0] ? clipRingToDisc(disc, a.rings[0]) : null;
    if (!outer) continue;
    const holes = a.rings.slice(1).map((r) => clipRingToDisc(disc, r)).filter((r): r is [number, number][] => !!r);
    out.push({ kind: a.kind, rings: [outer, ...holes] });
  }
  return out;
}

export function pavedAreas(fc: { features: { properties: { kind?: string }; geometry: { type: string; coordinates: unknown } }[] }): PavedArea[] {
  const out: PavedArea[] = [];
  for (const f of fc.features) {
    const kind = f.properties.kind === 'slabs' ? 'slabs' : f.properties.kind === 'sett' ? 'sett' : null;
    if (!kind) continue;
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates as [number, number][][]] : f.geometry.type === 'MultiPolygon' ? (f.geometry.coordinates as [number, number][][][]) : [];
    for (const rings of polys) out.push({ kind, rings });
  }
  return out;
}
