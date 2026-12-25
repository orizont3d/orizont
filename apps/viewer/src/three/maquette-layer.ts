// The landmarks' maquettes in the map's WebGL context: the place's maquettes.json loaded with the layer (its own
// chunk), built once in metres around the first one, coloured as the buildings are (the height ramp or one colour, the
// roofs a shade darker), lit by the clock's sun. The map's own extrusion of each building it replaces is filtered out.
import * as THREE from 'three';
import { animSeconds } from '../core/anim-clock';
import { latest } from '../map/three-layers/road-effects';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { rampAt } from '../core/building-look';
import { fitRing, maquetteInDisc, outlineOf, volumeMesh, volumeRing, type Maquette } from './maquettes';
import { rectFrame, type RoofBuffers } from './roofs';
import { drawLayer, localFrame } from './layer-camera';
import { RL_GLSL, RL_UNIFORMS_GLSL, adoptRl, rlUniforms } from './realism-light-glsl';
import { registerRlCaster, setRlCsm } from './realism-light-layer';
import { mapRenderer, releaseMapRenderer } from './renderers';

/** The map's hour (decimal, local) from its last set time, for the clock faces; null without one. */
function latestTime(m: MLMap): number | null {
  const t = latest(m).time;
  const h = t ? /T(\d{2}):(\d{2})/.exec(t) : null;
  return h ? Number(h[1]) + Number(h[2]) / 60 : null;
}

const files = import.meta.glob<{ maquettes: Maquette[] }>('../../../../places/*/maquettes.json', { import: 'default' });
const fieldFiles = import.meta.glob<{ maquettes: Maquette[] }>('../../../../places/*/field-maquettes.json', { import: 'default' });
// The OSM objects round a square (pipeline/sources/square_objects_osm.py), opt-in too.
const osmFiles = import.meta.glob<{ maquettes: Maquette[] }>('../../../../places/*/osm-maquettes.json', { import: 'default' });

/** The maquettes of a place, or none. */
export async function maquettesOf(place: string): Promise<Maquette[]> {
  const load = files[`../../../../places/${place}/maquettes.json`], field = fieldFiles[`../../../../places/${place}/field-maquettes.json`], osm = osmFiles[`../../../../places/${place}/osm-maquettes.json`];
  return [...(load ? (await load()).maquettes : []), ...(field ? (await field()).maquettes : []), ...(osm ? (await osm()).maquettes : [])];
}

const VERT = /* glsl */ `
attribute vec3 aColor;
attribute vec2 aUv;
attribute float aKind;
attribute vec4 aCrown;
attribute float aTop;
attribute float aId;
attribute float aOwn;
attribute vec4 aWin;
varying vec4 vWin;
attribute float aBars;
varying float vBars;
attribute vec3 aClock;
varying vec3 vClock;
attribute vec3 aJet;
uniform float uTime;
varying float vId;
varying float vOwn;
varying vec4 vCrown;
varying float vTop;
varying vec3 vLocal;
varying vec3 vColor;
varying vec2 vUv;
varying float vKind;
void main() {
  vec3 p = position;
  // A fountain jet rises and falls on the clip's clock (aJet: on, phase, base)
  if (aJet.x > 0.5) p.z = aJet.z + (p.z - aJet.z) * (0.3 + 0.7 * (0.5 + 0.5 * sin(uTime * 2.6 + aJet.y)));
  vLocal = p; vColor = aColor; vUv = aUv; vKind = aKind; vCrown = aCrown; vTop = aTop; vId = aId; vOwn = aOwn; vWin = aWin; vBars = aBars; vClock = aClock; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const FRAG = /* glsl */ `
uniform vec3 uSun;
uniform float uOpacity;
uniform float uFacade;
${RL_UNIFORMS_GLSL}
${RL_GLSL}
varying vec3 vLocal;
varying vec3 vColor;
varying vec2 vUv;
varying float vKind;
varying vec4 vCrown;
varying float vTop;
varying float vId;
varying float vOwn;
varying float vBars;
varying vec3 vClock;
uniform float uHour;
varying vec4 vWin;
// The stop's building not yet named, hatched: pale paper with
// diagonal ink lines about a metre apart (in metres, so they keep their size), until the quiz is answered (uHatch to 0)
uniform float uHatchId;
uniform float uHatch;
vec3 hatched(vec3 p) {
  float s = (p.x + p.y) * 0.7071 + p.z * 0.5;
  float d = abs(fract(s / 1.1) - 0.5), w = fwidth(s / 1.1);
  float line = 1.0 - smoothstep(0.16 - w, 0.16 + w, d);
  return mix(vec3(0.925, 0.918, 0.894), vec3(0.42, 0.45, 0.50), line);
}
// Its facadeTexture (surrey sv-0, buildings3d.js) drawn
// in metres: one bay 4 m wide x 3.3 m tall, the glass a sky gradient #d3e6f3 to #a9c6dc, a light reflection over the
// left 45 %, the slab edge #e8edf2 the bottom 12 / 106, the mullion #cfd8e0 the right 5 / 128; its roof #d9dee4.
vec3 facade(vec2 uv) {
  vec2 b = fract(vec2(uv.x / 4.0, uv.y / 3.3));
  vec3 c = mix(vec3(0.663, 0.776, 0.863), vec3(0.827, 0.902, 0.953), b.y);
  if (b.x < 0.45) c = mix(c, vec3(1.0), 0.18);
  if (b.y < 12.0 / 106.0) c = vec3(0.910, 0.929, 0.949);
  if (b.x > 1.0 - 5.0 / 128.0) c = vec3(0.812, 0.847, 0.878);
  return c;
}
// White plaster over stone, the
// courses a faint line every 0.6 m, a plinth a shade darker under 0.8 m, the wall a touch darker at its foot; no window
// drawn (their places are not in the data); the roof the theme's darker white.
uniform vec3 uWall;
uniform vec3 uRoof;
vec3 plaster(vec2 uv) {
  float course = 1.0 - 0.035 * (1.0 - smoothstep(0.0, 0.05, abs(fract(uv.y / 0.6) - 0.5) * 0.6 - 0.27));
  vec3 c = uWall * course;
  if (uv.y < 0.8) c *= 0.9;
  return c * (0.88 + 0.12 * smoothstep(0.0, 2.5, uv.y));
}
void main() {
  vec3 n = normalize(cross(dFdx(vLocal), dFdy(vLocal)));
  // On a wall n.z is about 0 and its sign flipped from pixel to pixel
  // (a stipple over the whole maquette): only a roof-like face is turned up; a wall keeps the derivatives' side, the
  // same for every pixel of it.
  if (n.z < -0.3) n = -n;
  vec3 s = normalize(vec3(uSun.xy, max(uSun.z, 0.35)));
  // Lit and see-through as the volumes read
  vec3 base0 = vOwn > 0.5 ? vColor : uFacade > 1.5 ? (vKind > 0.5 ? plaster(vUv) : uRoof) : uFacade > 0.5 ? (vKind > 0.5 ? facade(vUv) : vec3(0.851, 0.871, 0.894)) : vColor;
  // A volume's pointed windows (Volume.windows): a stone surround and dark glass, every vWin.x m along the wall,
  // vWin.y m wide, between vWin.z and vWin.w m up; the pointed head two arcs of the window's width.
  vec3 base = base0;
  // A wrought-iron fence's bars (Volume.bars, after slop-newyork's filteredBar, MIT): the bars and two
  // rails kept, open between them; solid once the bars are under a pixel apart (no shimmer at a distance).
  // A clock face on each side of the shaft (Volume.clock): a cream dial, a dark rim and the hands at uHour
  if (vClock.z > 0.0 && vKind > 0.5) {
    vec2 q = vec2(mod(vUv.x, vClock.z) - 0.5 * vClock.z, vUv.y - vClock.x);
    float d = length(q), r = vClock.y;
    if (d < r) {
      base = d > r * 0.88 ? vec3(0.17, 0.17, 0.16) : vec3(0.91, 0.89, 0.81);
      float ah = 6.2831853 * mod(uHour, 12.0) / 12.0, am = 6.2831853 * fract(uHour);
      vec2 hh = vec2(sin(ah), cos(ah)), mm = vec2(sin(am), cos(am));
      float th = abs(q.x * hh.y - q.y * hh.x), tm = abs(q.x * mm.y - q.y * mm.x);
      if ((th < r * 0.05 && dot(q, hh) > 0.0 && d < r * 0.55) || (tm < r * 0.035 && dot(q, mm) > 0.0 && d < r * 0.8)) base = vec3(0.1, 0.1, 0.1);
    }
  }
  if (vBars > 0.0 && vKind > 0.5) {
    float bx = vUv.x / vBars, fwb = fwidth(bx), e = min(fract(bx), 1.0 - fract(bx));
    float barK = 1.0 - smoothstep(0.08, 0.08 + fwb, e);
    float rail = max(step(vUv.y, 0.1), step(vTop - 0.12, vLocal.z));
    if (fwb < 0.6 && max(barK, rail) < 0.5) discard;
  }
  if (vWin.x > 0.0 && vKind > 0.5) {
    float cx = mod(vUv.x, vWin.x) - 0.5 * vWin.x, hw = 0.5 * vWin.y, y = vUv.y, top = vWin.w, spring = top - hw * 1.2;
    float inArch = y > spring ? step(length(vec2(abs(cx) + hw * 0.6, y - spring)), hw * 1.6) : 1.0;
    float win = step(abs(cx), hw) * step(vWin.z, y) * step(y, top) * inArch;
    float sur = step(abs(cx), hw + 0.22) * step(vWin.z - 0.22, y) * step(y, top + 0.25) * (1.0 - win);
    base = mix(base, base * 1.12, sur);
    base = mix(base, vec3(0.16, 0.18, 0.22) + 0.04 * step(0.5, fract(y * 1.4)), win);
  }
  // The development map's crown, a 1.4 m band in the state's colour at the top of
  // each wall, slightly emissive (its emissiveIntensity 0.35), on the landmarks the story names
  if (uHatch > 0.001 && abs(vId - uHatchId) < 0.5) base = mix(base, hatched(vLocal), uHatch);
  bool crown = vCrown.a > 0.5 && vKind > 0.5 && vLocal.z > vTop - 1.4;
  if (crown) { gl_FragColor = vec4(vCrown.rgb * 1.0 + vCrown.rgb * 0.35, 1.0); return; }
  vec3 lit = vec3(0.8 + 0.3 * max(0.0, dot(n, s)));
  // The map's one light and the Sun's shadow cascades on the
  // maquettes too (the real Sun, not the one kept above the horizon for the shading)
  if (uRl > 0.5) lit = rlLight(n, max(0.0, dot(n, uRlSun)), rlShadow(vLocal, n, 1.0), 1.0);
  gl_FragColor = vec4(base * lit, uFacade > 0.5 ? max(uOpacity, 0.95) : uOpacity * 0.75);
}`;

/** `opacity` the buildings' own, so the maquette is as see-through as the blocks. */
export interface MaquetteLook { ramp: string[] | null; mono: string; opacity?: number; /** The development map's curtain-wall facade on the walls */ facade?: boolean; /** White plaster over stone, no window drawn, the roof `roof` */ plaster?: boolean; roof?: string; /** The crown's colour by maquette id (none: no crown) */ crowns?: Record<string, string>; /** The edges' colour by maquette id */ edges?: Record<string, string>;
  /** The opt-in maquettes drawn (ids, or a prefix with *), and the walls' / roofs' colours by maquette id. */
  show?: string[]; walls?: Record<string, string>; roofs?: Record<string, string>;
  /** Fit every volume to the real outline times this margin (1.06); 0 or undefined = the volumes as the file has them. */
  fit?: number;
  /** Only the maquettes wholly inside this disc (core/disc-clip.ts). */
  disc?: { centre: [number, number]; radius: number } }

export class MaquetteLayer implements CustomLayerInterface {
  readonly id = 'three:maquettes';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private mesh?: THREE.Mesh;
  private origin = new THREE.Matrix4();
  private uniforms = { uSun: { value: new THREE.Vector3(0.3, 0.3, 0.9).normalize() }, uOpacity: { value: 1 }, uFacade: { value: 0 }, uWall: { value: new THREE.Color('#ffffff') }, uRoof: { value: new THREE.Color('#e6e3dd') }, uHatchId: { value: -1 }, uHatch: { value: 0 }, uTime: { value: 0 }, uHour: { value: 12.5 }, ...rlUniforms() };
  private material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, side: THREE.DoubleSide });
  // See-through without sorting faults: a depth-only pass first, then the colour of the nearest surface only
  // (no inner face, no face missing whatever the order), blended over the haze and the sea.
  private depthMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  private depthMesh?: THREE.Mesh;
  private edgeLines: THREE.LineSegments[] = [];
  private maquettes: Maquette[];
  private jets = false;
  private look: MaquetteLook;

  constructor(maquettes: Maquette[], look: MaquetteLook) { this.maquettes = maquettes; this.look = look; }

  setLook(look: MaquetteLook) { if (JSON.stringify(look) !== JSON.stringify(this.look)) { this.look = look; this.build(); } }
  private applyOpacity() {
    const o = this.look.opacity ?? 1, see = o < 0.999;
    this.uniforms.uOpacity.value = o; this.uniforms.uFacade.value = this.look.plaster ? 2 : this.look.facade ? 1 : 0; this.uniforms.uWall.value.set(this.look.mono); this.uniforms.uRoof.value.set(this.look.roof || this.look.mono);
    this.material.transparent = see; this.material.depthWrite = !see; this.material.depthFunc = see ? THREE.LessEqualDepth : THREE.LessEqualDepth; this.material.needsUpdate = true;
    if (this.depthMesh) this.depthMesh.visible = see;
  }
  /** The maquette `id` hatched by `k` (0..1; null: none), the mystery building before its quiz. */
  setHatch(id: string | null, k: number) {
    const i = id ? this.maquettes.findIndex((m) => m.id === id) : -1;
    if (this.uniforms.uHatchId.value === i && Math.abs(this.uniforms.uHatch.value - k) < 1e-3) return;
    this.uniforms.uHatchId.value = i; this.uniforms.uHatch.value = i >= 0 ? k : 0; this.map?.triggerRepaint();
  }
  setSun(sun: [number, number, number]) { this.uniforms.uSun.value.set(sun[0], sun[1], sun[2]).normalize(); this.map?.triggerRepaint(); }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    // The map's one light, and the maquettes as casters of the Sun's shadow cascades
    adoptRl(this.uniforms as unknown as Record<string, { value: unknown }>, map);
    registerRlCaster(map, this.id, () => (this.mesh && this.mesh.geometry.getAttribute('position')?.count ? { geometry: this.mesh.geometry, origin: this.origin, version: this.casterVersion } : null));
    this.build();
  }
  private casterVersion = 0;

  onRemove() { if (this.map) registerRlCaster(this.map, this.id, null); this.mesh?.geometry.dispose(); this.material.dispose(); this.depthMat.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  private build() {
    const first = this.maquettes[0]?.volumes[0];
    const at = first?.ring?.[0] ?? first?.centre;
    if (!at) return;
    const toLocal = localFrame({ lng: at[0], lat: at[1] }, this.origin);
    const out: RoofBuffers = { positions: [], kinds: [], uvs: [] };
    const colours: number[] = [], crowns: number[] = [], tops: number[] = [], owns: number[] = [], wins: number[] = [], bars: number[] = [], clocks: number[] = [], jets: number[] = [];
    const shows = (id: string) => (this.look.show ?? []).some((s) => (s.endsWith('*') ? id.startsWith(s.slice(0, -1)) : id === s));
    const spans: { id: string; from: number; to: number }[] = [];
    const ids: number[] = [];
    const col = new THREE.Color(), cc = new THREE.Color();
    for (const m of this.maquettes) {
      if (m.optIn && !shows(m.id)) continue;
      if (this.look.disc && !maquetteInDisc(m, this.look.disc)) continue;
      const crown = this.look.crowns?.[m.id];
      const mFrom = out.kinds.length;
      if (crown) cc.set(crown);
      // With the fit on, no volume reaches past the real outline's box by more than the margin.
      const outline = this.look.fit ? outlineOf(m) : null;
      const frame = outline ? rectFrame(outline.map(([x, y]) => toLocal(x, y))) : null;
      for (const v of m.volumes) {
        const from = out.kinds.length;
        const own = frame ? volumeRing(v, toLocal) : null;
        volumeMesh(v, toLocal, out, own && frame ? fitRing(own, frame, this.look.fit) : undefined);
        const tone = this.look.ramp ? rampAt(this.look.ramp, v.top) : this.look.mono;
        // the top of this volume's walls (the crown sits under it, not on a spire's tip)
        let wallTop = -Infinity;
        for (let i = from; i < out.kinds.length; i++) if (out.kinds[i] === 1) wallTop = Math.max(wallTop, out.positions[i * 3 + 2]);
        for (let i = from; i < out.kinds.length; i++) {
          // A volume's own colours, else the theme's by maquette (St Michael's stone and tile), else the tone
          const own = out.kinds[i] === 0 ? v.roofColor ?? v.color ?? this.look.roofs?.[m.id] : v.color ?? this.look.walls?.[m.id];
          if (own) col.setHex(parseInt(own.slice(1), 16), THREE.LinearSRGBColorSpace); else { col.set(tone); if (out.kinds[i] === 0) col.multiplyScalar(0.82); }
          colours.push(col.r, col.g, col.b); owns.push(own ? 1 : 0); bars.push(v.bars ?? 0); clocks.push(v.clock?.height ?? 0, v.clock?.radius ?? 0, v.clock?.side ?? 0); jets.push(v.jet ? 1 : 0, v.jet?.phase ?? 0, v.base); const w = v.windows; wins.push(w ? w.every : 0, w ? w.width : 0, w ? w.from : 0, w ? w.to : 0);
          crowns.push(cc.r, cc.g, cc.b, crown ? 1 : 0); tops.push(Number.isFinite(wallTop) ? wallTop : 0); ids.push(this.maquettes.indexOf(m));
        }
      }
      spans.push({ id: m.id, from: mFrom, to: out.kinds.length });
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(out.positions), 3));
    geom.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(colours), 3));
    geom.setAttribute('aUv', new THREE.BufferAttribute(new Float32Array(out.uvs), 2));
    geom.setAttribute('aKind', new THREE.BufferAttribute(new Float32Array(out.kinds), 1));
    geom.setAttribute('aCrown', new THREE.BufferAttribute(new Float32Array(crowns), 4));
    geom.setAttribute('aTop', new THREE.BufferAttribute(new Float32Array(tops), 1));
    geom.setAttribute('aId', new THREE.BufferAttribute(new Float32Array(ids), 1));
    geom.setAttribute('aOwn', new THREE.BufferAttribute(new Float32Array(owns), 1));
    geom.setAttribute('aWin', new THREE.BufferAttribute(new Float32Array(wins), 4));
    geom.setAttribute('aBars', new THREE.BufferAttribute(new Float32Array(bars), 1));
    geom.setAttribute('aClock', new THREE.BufferAttribute(new Float32Array(clocks), 3));
    geom.setAttribute('aJet', new THREE.BufferAttribute(new Float32Array(jets), 3));
    this.jets = jets.some((x, i) => i % 3 === 0 && x > 0);

    this.casterVersion++;
    if (this.mesh) { this.mesh.geometry.dispose(); this.mesh.geometry = geom; this.depthMesh!.geometry = geom; }
    else {
      this.depthMesh = new THREE.Mesh(geom, this.depthMat); this.depthMesh.frustumCulled = false; this.depthMesh.renderOrder = 0; this.scene.add(this.depthMesh);
      this.mesh = new THREE.Mesh(geom, this.material); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.scene.add(this.mesh);
    }
    // the outline of the building reached: its creases (faces meeting at over 20 degrees), in the asked colour
    for (const l of this.edgeLines) { this.scene.remove(l); l.geometry.dispose(); (l.material as THREE.Material).dispose(); }
    this.edgeLines = [];
    for (const sp of spans) {
      const colour = this.look.edges?.[sp.id];
      if (!colour) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(out.positions.slice(sp.from * 3, sp.to * 3)), 3));
      const lines = new THREE.LineSegments(new THREE.EdgesGeometry(g, 20), new THREE.LineBasicMaterial({ color: colour, transparent: true, opacity: 0.95, depthTest: true }));
      g.dispose();
      lines.frustumCulled = false; lines.renderOrder = 2; this.scene.add(lines); this.edgeLines.push(lines);
    }
    this.applyOpacity();
    this.map?.triggerRepaint();
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.mesh || !this.map || this.map.getZoom() < 13) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    setRlCsm(this.map, this.origin, this.uniforms);
    // The jets on the clip's clock, the clock's hands at the map's hour
    this.uniforms.uTime.value = animSeconds();
    const hh = latestTime(this.map); if (hh !== null) this.uniforms.uHour.value = hh;
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
    if (this.jets) this.map.triggerRepaint();
  }
}
