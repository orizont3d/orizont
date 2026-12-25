// Facade textures: the walls of the buildings in view whose OSM building:material we know, drawn just in front of the
// map's extrusion in the walls' colour with the material's pattern at real sizes (brick courses, concrete panels, a
// curtain wall's storeys and mullions, stone blocks, metal ribs, wood planks, plaster cornices); the roofs keep their
// plain colour. A pattern finer than a pixel fades to its mean, so far walls do not shimmer. `generic` gives the
// walls with no material a plain storey line (a look, not a claim about the material). Rebuilt when the map settles.
import * as THREE from 'three';
import { exporting } from '../core/anim-clock';
import { REBUILD_MS } from './rebuild';
import { perfBuild, perfRenderer } from '../core/perf';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap, MapGeoJSONFeature } from 'maplibre-gl';
import { finestFeatures, polygonsOf } from '../core/tiles';
import { buildingInDisc, discKey, discOf } from '../core/disc-clip';
import { drawnRoof, materialIndex, rampAt } from '../core/building-look';
import { facadeType } from '../core/facade-type';
import { buildWalls, type Ring } from './walls';
import { drawLayer, localFrame, setLayerCamera } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { PATTERN_GLSL } from './pattern-glsl';
import { AERIAL_GLSL, AERIAL_UNIFORMS_GLSL, aerialUniforms, applyAerial, applyAerialSun, setEye } from './aerial';
import type { SunwardUniformValues } from '../core/aerial-sun';
import type { AerialLook } from '../core/volumes';

const VERT = /* glsl */ `
attribute vec2 aNormal;
attribute vec3 aColor;
attribute float aKind;
attribute float aStorey;
varying float vStorey;
varying vec2 vUv;
varying vec2 vNormal;
varying vec3 vColor;
varying float vKind;
varying vec3 vWorld;
void main() {
  vUv = uv; vNormal = aNormal; vColor = aColor; vKind = aKind; vStorey = aStorey; vWorld = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const FRAG = /* glsl */ `
uniform vec3 uSun;
uniform float uScale;
uniform float uGlint;
uniform vec3 uSkyHorizon;
uniform vec3 uSkyZenith;
uniform float uContact;
uniform float uStrength;
varying vec2 vUv;
varying vec2 vNormal;
varying vec3 vColor;
varying float vKind;
varying float vStorey;
varying vec3 vWorld;
${AERIAL_UNIFORMS_GLSL}

${PATTERN_GLSL}
${AERIAL_GLSL}

void main() {
  vec2 uv = vUv;
  // The storey from the building's real levels (building:levels), else the usual 3.2 m.
  float st = vStorey > 2.2 ? vStorey : 3.2;
  vec3 c = vColor;
  int k = int(vKind + 0.5);
  float s = uScale;
  if (k == 1) {            // brick: courses of 7.5 cm, stretchers of 22.5 cm, every other course offset by half
    float course = 0.075 * s, len = 0.225 * s;
    float row = floor(uv.y / course);
    float u = uv.x + mod(row, 2.0) * len * 0.5;
    float mortar = max(joints(uv.y, course, 0.012 * s), joints(u, len, 0.012 * s));
    float tone = (hash(vec2(floor(u / len), row)) - 0.5) * 0.18 * cells(course, uv);
    c = mix(c * (1.0 + tone), c * 1.35 + 0.08, mortar);
  } else if (k == 2) {     // concrete: panels 3 m by a storey, dark joints, a slight tone per panel
    float joint = max(joints(uv.x, 3.0, 0.05), joints(uv.y, st, 0.05));
    float tone = (hash(floor(uv / vec2(3.0, st))) - 0.5) * 0.08 * cells(3.0, uv);
    c = mix(c * (1.0 + tone), c * 0.6, joint);
  } else if (k == 3) {     // glass: a curtain wall, storeys of 3.2 m with a spandrel, mullions every 1.5 m, the sky in it
    float f = fract(uv.y / st);
    float frame = max(joints(uv.x, 1.5, 0.08), joints(uv.y, st, 0.08));
    // The glass shows the sky of the moment (the computed sky, horizon below and zenith above). Each pane bows a
    // little (after the pillowed panes of slop-newyork, MIT): its own tilt and a curve across it shift the sky it
    // shows, so a curtain wall is not one flat mirror; gone once the panes are under a few pixels.
    vec2 pane = vec2(floor(uv.x / 1.5), floor(uv.y / st));
    vec2 q = vec2(fract(uv.x / 1.5), f) - 0.5;
    float bow = ((hash(pane) - 0.5) * 0.3 + dot(q, q) * 0.4) * cells(1.5, uv);
    vec3 sky = mix(uSkyHorizon, uSkyZenith, clamp(f + bow, 0.0, 1.0));
    vec3 glass = mix(c * 0.55, sky, 0.55) * (0.8 + 0.35 * f);
    float spandrel = step(f, 0.22) * cells(st, uv);
    c = mix(mix(glass, c * 0.9, spandrel), c * 0.45, frame);
  } else if (k == 4) {     // stone: blocks of 60 by 30 cm, offset, thin joints, a tone per block
    float course = 0.3 * s, len = 0.6 * s;
    float row = floor(uv.y / course);
    float u = uv.x + mod(row, 2.0) * len * 0.5;
    float joint = max(joints(uv.y, course, 0.01 * s), joints(u, len, 0.01 * s));
    float tone = (hash(vec2(floor(u / len), row)) - 0.5) * 0.12 * cells(course, uv);
    c = mix(c * (1.0 + tone), c * 0.75, joint);
    // A rusticated base on stone buildings, the ground storey (first 4.2 m) in big blocks, 1.2 m by 0.6 m, with
    // deep, wide joints in shadow.
    if (uv.y < 4.2) {
      float bc = 0.6 * s, bl = 1.2 * s, brow = floor(uv.y / bc);
      float bu = uv.x + mod(brow, 2.0) * bl * 0.5;
      float deep = max(joints(uv.y, bc, 0.05 * s), joints(bu, bl, 0.04 * s));
      float btone = (hash(vec2(floor(bu / bl), brow + 17.0)) - 0.5) * 0.1 * cells(bc, uv);
      c = mix(vColor * (0.92 + btone), vColor * 0.42, deep);
    }
  } else if (k == 5) {     // metal: vertical ribs every 30 cm
    float p = 0.3 * s;
    float rib = 0.5 + 0.5 * cos(6.2832 * uv.x / p);
    c *= mix(0.92, 0.82 + 0.2 * rib, cells(p, uv));
  } else if (k == 6) {     // wood: vertical planks of 15 cm, a tone per plank
    float p = 0.15 * s;
    float joint = joints(uv.x, p, 0.01 * s);
    float tone = (hash(vec2(floor(uv.x / p), 7.0)) - 0.5) * 0.2 * cells(p, uv);
    c = mix(c * (1.0 + tone), c * 0.6, joint);
  } else if (k == 8) {     // F20 tower: a curtain wall in horizontal bands, a glass band and a spandrel per storey
    float f = fract(uv.y / st);
    vec3 sky = mix(uSkyHorizon, uSkyZenith, f);
    vec3 glass = mix(c * 0.5, sky, 0.6) * (0.85 + 0.25 * f);
    float band = smoothstep(0.26, 0.3, f) * cells(st, uv);
    c = mix(c * 0.92, glass, band);
    c = mix(c, c * 0.55, joints(uv.y, st, 0.06));
  } else if (k == 9 || k == 10) { // F20 house (rows of tall windows, cornices) or block (a plain grid of square ones)
    bool house = k == 9;
    float bay = house ? 3.4 : 3.0, w = house ? 1.1 : 1.4, hgt = house ? 1.7 : 1.35, sill = house ? 0.8 : 0.9;
    vec2 g = vec2(uv.x / bay, uv.y / st);
    vec2 f = fract(g);
    float x0 = 0.5 - 0.5 * w / bay, x1 = 0.5 + 0.5 * w / bay, y0 = sill / st, y1 = (sill + hgt) / st;
    float win = step(x0, f.x) * step(f.x, x1) * step(y0, f.y) * step(f.y, y1) * cells(bay, uv);
    vec3 pane = mix(c * 0.3, mix(uSkyHorizon, uSkyZenith, f.y), 0.25);
    c = mix(c, pane, win);
    if (house) c = mix(c, c * 0.78, joints(uv.y, st, 0.14));
    else c = mix(c, c * 0.82, max(joints(uv.x, bay * 2.0, 0.03), joints(uv.y, st, 0.03)) * cells(bay, uv));
  } else if (k == 11) {    // F20 pavilion: the ground storey glazed, mullions every 2 m, a fascia above it
    if (uv.y < 3.8) {
      vec3 shop = mix(c * 0.35, mix(uSkyHorizon, uSkyZenith, uv.y / 3.8), 0.45);
      c = mix(shop, c * 0.5, max(joints(uv.x, 2.0, 0.06), step(3.55, uv.y)) * cells(2.0, uv));
    } else c = mix(c, c * 0.85, step(uv.y, 4.6));
  } else if (k == 7 || k == 0) { // plaster (and the generic look): a cornice line at each storey
    c = mix(c, c * 0.8, joints(uv.y, st, 0.12));
  }
  c = mix(vColor, c, uStrength);
  vec3 sun = normalize(vec3(uSun.xy, max(uSun.z, 0.35)));
  float shade = 0.6 + 0.4 * max(0.0, dot(normalize(vNormal), sun.xy) + 0.25 * sun.z);
  vec3 lit = c * shade;
  // A contact shadow at the foot of every wall, the first ~2.5 m darker, so the building meets the pavement without a
  // hard seam (cheap: one smoothstep on the height above the wall's base).
  lit *= mix(1.0 - uContact, 1.0, smoothstep(0.0, 2.5, vUv.y));
  // Only the walls OSM says are glass catch the sun as a glint, strongest when the sun is low and the facade
  // faces it; every other material stays matte.
  if (k == 3 && uSun.z > 0.0) {
    // The pane's own tilt turns its normal a few degrees, so the glint catches some panes and not their neighbours.
    vec2 nn = normalize(vNormal);
    float tilt = (hash(vec2(floor(uv.x / 1.5), floor(uv.y / st)) + 7.3) - 0.5) * 0.12 * cells(1.5, uv);
    nn = normalize(nn + vec2(-nn.y, nn.x) * tilt);
    float face = max(0.0, dot(nn, normalize(uSun.xy + vec2(1e-5))));
    lit += vec3(1.0, 0.94, 0.82) * pow(face, 18.0) * (1.0 - smoothstep(0.15, 0.7, uSun.z)) * 0.55 * uGlint;
  }
  gl_FragColor = vec4(aerial(lit, vWorld), 1.0);
}`;

/** How the facades look: the walls' colours, the patterns' size and strength, what the roofs layer cut. */
export interface FacadeLook { ramp: string[] | null; mono: string; tagColours: boolean; generic: boolean; /** F20: a look by the building's type where no material is known. */ types?: boolean; scale: number; strength: number; minZoom: number; roofs: 'off' | 'roofs' | 'parts'; aerial?: AerialLook }

export class FacadeLayer implements CustomLayerInterface {
  readonly id = 'three:facades';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private mesh?: THREE.Mesh;
  private origin = new THREE.Matrix4();
  private uniforms = { uSun: { value: new THREE.Vector3(0.3, 0.3, 0.9).normalize() }, uScale: { value: 2 }, uStrength: { value: 0.8 }, uGlint: { value: 1 }, uSkyHorizon: { value: new THREE.Color(0.62, 0.74, 0.84) }, uSkyZenith: { value: new THREE.Color(0.55, 0.68, 0.82) }, uContact: { value: 0.35 }, ...aerialUniforms() };
  private material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, side: THREE.DoubleSide });
  private lastKey = '';
  /** The buildings a maquette stands in for, no facade. */
  private hidden = new Set<string>();
  setHidden(ids: string[]) {
    const next = new Set(ids);
    if (next.size === this.hidden.size && ids.every((id) => this.hidden.has(id))) return;
    this.hidden = next; this.lastKey = ''; this.build();
  }
  private tiles = 0;
  // The map goes idle after every new tile; the whole layer is built again on the main
  // thread each time. In the browser at most once every REBUILD_MS (the last one kept for later); the export, frame by
  // frame, as before.
  private lastBuild = 0;
  private pending: ReturnType<typeof setTimeout> | 0 = 0;
  private rebuild = () => {
    const wait = REBUILD_MS - (performance.now() - this.lastBuild);
    if (exporting() || wait <= 0) { this.lastBuild = performance.now(); this.build(); return; }
    if (!this.pending) this.pending = setTimeout(() => { this.pending = 0; this.lastBuild = performance.now(); this.build(); }, wait);
  };
  private onTile = (e: { sourceId?: string; tile?: unknown }) => { if (e.tile && (e.sourceId === this.buildings || e.sourceId === this.parts)) this.tiles++; };
  private buildings: string;
  private parts: string;
  private look: FacadeLook;

  constructor(buildings: string, parts: string, look: FacadeLook) { this.buildings = buildings; this.parts = parts; this.look = look; this.apply(); }

  setLook(look: FacadeLook) {
    const same = JSON.stringify(look) === JSON.stringify(this.look);
    this.look = look; this.apply();
    if (!same) { this.lastKey = ''; this.build(); }
    this.map?.triggerRepaint();
  }

  /** The sky of the moment the glass reflects: the computed horizon and zenith colours. */
  /** The haze toward the sun (core/aerial-sun.ts); null = off. */
  setAerialSun(v: SunwardUniformValues | null) { applyAerialSun(this.uniforms, v); this.map?.triggerRepaint(); }
  setSky(horizon: string, zenith: string, fog?: string) { this.uniforms.uSkyHorizon.value.set(horizon); this.uniforms.uSkyZenith.value.set(zenith); if (fog) this.uniforms.uFogColor.value.set(fog); this.map?.triggerRepaint(); }

  setSun(sun: [number, number, number]) { this.uniforms.uSun.value.set(sun[0], sun[1], sun[2]).normalize(); this.map?.triggerRepaint(); }

  private apply() { this.uniforms.uScale.value = this.look.scale; this.uniforms.uStrength.value = this.look.strength; if (this.look.aerial) applyAerial(this.uniforms, this.look.aerial); }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    map.on('idle', this.rebuild);
    map.on('sourcedata', this.onTile);
    this.build();
  }

  onRemove() {
    if (this.pending) { clearTimeout(this.pending); this.pending = 0; }
    this.map?.off('idle', this.rebuild);
    this.map?.off('sourcedata', this.onTile);
    this.mesh?.geometry.dispose();
    this.material.dispose();
    if (this.renderer) perfRenderer(this.renderer as never, false);
    releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  private build() { perfBuild('facades', () => this.buildNow()); }
  private buildNow() {
    const m = this.map;
    if (!m || !m.getSource(this.buildings) || m.getZoom() < this.look.minZoom) { if (this.mesh) this.mesh.visible = false; return; }
    const c = m.getCenter();
    const key = `${c.lng.toFixed(3)},${c.lat.toFixed(3)},${Math.floor(m.getZoom())},${this.tiles},${discKey(discOf(m))}`;
    if (key === this.lastKey && this.mesh) { this.mesh.visible = true; return; }
    this.lastKey = key;
    const toLocal = localFrame(c, this.origin);
    const b = m.getBounds();
    const padX = (b.getEast() - b.getWest()) * 0.15, padY = (b.getNorth() - b.getSouth()) * 0.15;
    const inView = (lng: number, lat: number) => lng > b.getWest() - padX && lng < b.getEast() + padX && lat > b.getSouth() - padY && lat < b.getNorth() + padY;
    const parts = this.look.roofs === 'parts';
    const feats: MapGeoJSONFeature[] = [
      ...finestFeatures(m, this.buildings, 'buildings').filter((f) => !(parts && f.properties?.parts === 1)),
      ...(parts && m.getSource(this.parts) ? finestFeatures(m, this.parts, 'parts') : []),
    ];
    const disc = discOf(m);
    if (disc) for (let i = feats.length - 1; i >= 0; i--) if (!buildingInDisc(disc, polygonsOf(feats[i].geometry) as [number, number][][][])) feats.splice(i, 1);
    const seen = new Set<string>();
    const found: { ring: Ring; height: number; base: number; kind: number; colour: string; d: number; storey: number }[] = [];
    for (const f of feats) {
      const p = f.properties ?? {};
      if (this.hidden.has(String(p.id))) continue;
      const material = materialIndex(p.material);
      const h = typeof p.h === 'number' ? p.h : null;
      // Only known heights: a wall of a guessed height would carry a texture it does not have.
      if (!h) continue;
      const kind = material || (this.look.types ? facadeType(p, h) : 0);
      if (!kind && !this.look.generic) continue;
      const polys = polygonsOf(f.geometry);
      const first = (polys[0]?.[0]?.[0] ?? null) as [number, number] | null;
      if (!first || !inView(first[0], first[1])) continue;
      const piece = `${p.id}@${first[0].toFixed(6)},${first[1].toFixed(6)}`;
      if (seen.has(piece)) continue;
      seen.add(piece);
      const roofH = this.look.roofs !== 'off' && drawnRoof(p.roof) && typeof p.roof_h === 'number' ? p.roof_h : 0;
      const base = typeof p.base === 'number' ? p.base : 0;
      const top = Math.max(base, h - roofH);
      if (top - base < 0.5) continue;
      const colour = this.look.tagColours && typeof p.colour === 'string' ? p.colour : this.look.ramp ? rampAt(this.look.ramp, h) : this.look.mono;
      for (const poly of polys) {
        const ring = (poly[0] as [number, number][]).map(([x, y]) => toLocal(x, y));
        found.push({ ring, height: top, base, kind, colour, d: Math.hypot(ring[0][0], ring[0][1]), storey: typeof p.levels === 'number' && p.levels > 0 ? (top - base) / p.levels : 0 });
      }
    }
    const buildings = found.sort((p, q) => p.d - q.d).slice(0, 6000);
    // Just in front of the map's extrusion (the lit windows sit further out, at 0.25 m).
    const w = buildWalls(buildings.map((x) => ({ ring: x.ring, height: x.height, base: x.base, lit: 0, seed: 0 })), 0.12);
    // Per vertex: buildWalls keeps the order and skips rings under 4 points and edges under 0.5 m; walked the same way.
    const kinds: number[] = [], colours: number[] = [], storeys: number[] = [];
    const col = new THREE.Color();
    for (const x of buildings) {
      const r = x.ring;
      if (r.length < 4) continue;
      col.set(x.colour);
      for (let i = 0; i < r.length - 1; i++) {
        if (Math.hypot(r[i + 1][0] - r[i][0], r[i + 1][1] - r[i][1]) < 0.5) continue;
        for (let k = 0; k < 6; k++) { kinds.push(x.kind); colours.push(col.r, col.g, col.b); storeys.push(x.storey); }
      }
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(w.positions, 3));
    geom.setAttribute('uv', new THREE.BufferAttribute(w.uvs, 2));
    geom.setAttribute('aNormal', new THREE.BufferAttribute(w.normals, 2));
    geom.setAttribute('aKind', new THREE.BufferAttribute(new Float32Array(kinds), 1));
    geom.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(colours), 3));
    geom.setAttribute('aStorey', new THREE.BufferAttribute(new Float32Array(storeys), 1));
    if (this.mesh) { this.mesh.geometry.dispose(); this.mesh.geometry = geom; this.mesh.visible = true; }
    else { this.mesh = new THREE.Mesh(geom, this.material); this.mesh.frustumCulled = false; this.scene.add(this.mesh); }
    m.triggerRepaint();
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.mesh?.visible || !this.mesh.geometry.getAttribute('position')?.count) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    setLayerCamera(this.camera, args, this.origin);
    setEye(this.uniforms, this.camera);
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
