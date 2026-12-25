// The renatured Somes banks and the rain gardens (core/renewal.ts), two meshes around the
// camera on the 3D terrain's ground (queryTerrainElevation), lit by the real Sun of the clock (setSun, as W6's
// street surface). Built again at rest and when the camera has moved a third of the range, in the frame: an export
// is the same every time. Static (no wind): nothing moves, so reduced motion has nothing to stop.
// Banks: the basemap's OSM water polygons (class river), each ring segment kept only inside its own tile (the tiles'
// buffers would draw it twice). Gardens: the streets as W6 reads them (ROAD_METRES, densify), main classes only.
// Shading: Lambert + sky ambient (as W6's shade, simplified); value noise of our own; the reeds and plants an
// antialiased alpha cut of blades (after the grass cards of three/grass-layer.ts).
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { drawLayer, localFrame, setLayerCamera } from './layer-camera';
import { setEye, type AerialUniforms } from './aerial';
import { finestFeatures, linesOf, polygonsOf, type TileTagged } from '../core/tiles';
import { seedOf } from './walls';
import { ROAD_METRES } from './roads';
import { densify, SURFACE_LIFT } from '../core/street-surface';

/** A hex as the shader writes it (sRGB), without THREE.Color's linear conversion (W6c, as street-surface-layer's raw). */
function raw(c: THREE.Color, hex: string): THREE.Color { return c.setStyle(hex, THREE.LinearSRGBColorSpace); }
import { buildBanks, buildGardens, RAIN_GARDENS, RIVER_BANKS, type BankRing, type GardenLine, type RainGardensLook, type RenewalBuffers, type RiverBanksLook } from '../core/renewal';

const VERT = /* glsl */ `
attribute vec4 aMat;
varying vec4 vMat;
varying vec3 vPos;
varying vec3 vN;
void main() {
  vMat = aMat; vPos = position; vN = normal;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAG = /* glsl */ `
uniform vec3 uEye;
uniform vec3 uSun;
uniform vec3 uSunCol;
uniform vec3 uSky;
uniform float uNight;
uniform float uRange;
uniform float uFade;
uniform float uTall;
uniform vec3 uGrass;
uniform vec3 uStone;
uniform vec3 uBlade;
uniform vec3 uBed;
uniform vec3 uGravel;
varying vec4 vMat;
varying vec3 vPos;
varying vec3 vN;
float h21(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
float octave(vec2 p, float f, float px) { return (vnoise(p * f) - 0.5) * (1.0 - smoothstep(0.15, 0.4, px * f)); }
vec3 shade(vec3 c, vec3 n, float ao) {
  vec3 L = normalize(uSun);
  float day = 1.0 - uNight;
  float ndl = max(dot(n, L), 0.0) * step(0.0, uSun.z);
  vec3 amb = mix(vec3(0.16, 0.17, 0.2), mix(vec3(0.78), uSky, 0.25), day) * ao;
  return c * (amb + uSunCol * ndl * 0.7);
}
void main() {
  float kind = vMat.x, u = vMat.y, w = vMat.z, seed = vMat.w;
  vec2 p = vec2(u, w) + seed * 517.0;
  float px = max(fwidth(u), fwidth(w));
  vec3 n = normalize(vN);
  vec3 c; float a = 1.0, ao = 1.0;
  if (kind < 0.5) {
    // Grass: tufts, a few dry patches of November.
    float g = octave(p, 14.0, px) * 0.8 + octave(p, 3.0, px) * 0.6 + octave(p, 0.5, px) * 0.5;
    c = uGrass * (1.0 + 0.35 * g);
    c = mix(c, vec3(0.55, 0.5, 0.33), 0.35 * smoothstep(0.6, 0.8, vnoise(p * 0.3 + 7.0)));
  } else if (kind < 1.5) {
    // Stone: blocks of 1.2 x 0.3 m with antialiased joints.
    vec2 q = vec2(u / 1.2 + floor(w / 0.3) * 0.5, w / 0.3);
    vec2 f = abs(fract(q) - 0.5);
    float j = 1.0 - smoothstep(0.47, 0.5, max(f.x * (1.2 / 0.3) / (1.2 / 0.3), f.y));
    float tone = (h21(floor(q) + seed) - 0.5) * 0.12;
    c = uStone * (1.0 + tone + 0.2 * octave(p, 20.0, px)) * mix(0.7, 1.0, j * (1.0 - smoothstep(0.02, 0.1, px)) + smoothstep(0.02, 0.1, px));
  } else if (kind < 2.5) {
    // Blades: thin, of uneven height, cut with an antialiased edge; darker at the foot.
    float cols = u * 22.0;
    float id = floor(cols);
    float top = mix(0.45, 1.0, h21(vec2(id, seed))) * uTall;
    float lean = (h21(vec2(id, 3.0)) - 0.5) * 0.6 * (w / max(uTall, 0.01));
    float x = abs(fract(cols + lean) - 0.5);
    float wid = 0.38 * (1.0 - w / max(top, 0.01));
    float pxx = fwidth(cols);
    a = clamp((wid - x) / max(pxx, 1e-3) + 0.5, 0.0, 1.0) * step(w, top);
    // Far away the blades blend into a band (their mean coverage).
    a = mix(a, 0.45 * step(w, uTall * 0.7), smoothstep(0.3, 0.8, pxx));
    if (a < 0.02) discard;
    c = uBlade * mix(0.55, 1.1, w / max(uTall, 0.01)) * (0.9 + 0.2 * h21(vec2(id, 9.0)));
    n = normalize(vec3(n.xy * 0.4, 1.0));
  } else {
    // The garden's bed: gravel with clumps of plants.
    float clump = smoothstep(0.45, 0.6, vnoise(p * 1.6));
    vec3 grav = uGravel * (1.0 + 0.3 * octave(p, 30.0, px));
    vec3 pl = uBed * (1.0 + 0.4 * octave(p, 9.0, px));
    c = mix(grav, pl, clump);
    ao = 1.0 - 0.25 * clump * octave(p, 9.0, px);
  }
  vec3 col = shade(c, n, ao);
  float d = length(vPos.xy - uEye.xy);
  float f = uFade * (1.0 - smoothstep(uRange * 0.7, uRange, d)) * a;
  gl_FragColor = vec4(col * f, f);
}`;

const ATTR: [keyof RenewalBuffers, string, number][] = [['positions', 'position', 3], ['normals', 'normal', 3], ['mat', 'aMat', 4]];

export class RenewalLayer implements CustomLayerInterface {
  readonly id = 'three:renewal';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private banksLook: RiverBanksLook = { ...RIVER_BANKS };
  private gardensLook: RainGardensLook = { ...RAIN_GARDENS };
  private common = {
    uEye: { value: new THREE.Vector3(0, 0, 1e4) }, uSun: { value: new THREE.Vector3(0.3, -0.5, 0.8).normalize() }, uSunCol: { value: new THREE.Color(1, 0.96, 0.9) },
    uSky: { value: raw(new THREE.Color(), '#c9d6e3') }, uNight: { value: 0 },
  };
  private blend = { transparent: true, depthWrite: false, depthTest: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide } as const;
  private bankUniforms = { ...this.common, uRange: { value: 380 }, uFade: { value: 1 }, uTall: { value: 1.3 }, uGrass: { value: new THREE.Color() }, uStone: { value: new THREE.Color() }, uBlade: { value: new THREE.Color() }, uBed: { value: new THREE.Color() }, uGravel: { value: new THREE.Color() } };
  private gardenUniforms = { ...this.common, uRange: { value: 320 }, uFade: { value: 0 }, uTall: { value: 0.55 }, uGrass: { value: new THREE.Color() }, uStone: { value: new THREE.Color() }, uBlade: { value: new THREE.Color() }, uBed: { value: new THREE.Color() }, uGravel: { value: new THREE.Color() } };
  private bankMaterial = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.bankUniforms, ...this.blend });
  private gardenMaterial = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.gardenUniforms, ...this.blend });
  private banks?: THREE.Mesh;
  private gardens?: THREE.Mesh;
  private built: { lng: number; lat: number; key: string } | null = null;
  private source: string;

  constructor(source: string, banks: RiverBanksLook, gardens: RainGardensLook) { this.source = source; this.setLook(banks, gardens); }

  setLook(banks: RiverBanksLook, gardens: RainGardensLook) {
    const shape = (b: RiverBanksLook, g: RainGardensLook) => JSON.stringify([b.enabled, b.range, b.classes, b.steps, b.tread, b.rise, b.slope, b.reeds, b.reedShare, g.enabled, g.range, g.classes, g.width, g.height, g.plants, g.period, g.length, g.share]);
    const rebuild = shape(banks, gardens) !== shape(this.banksLook, this.gardensLook);
    this.banksLook = banks; this.gardensLook = gardens;
    const B = this.bankUniforms, G = this.gardenUniforms;
    B.uRange.value = banks.range; B.uTall.value = Math.max(0.01, banks.reeds);
    // W6c (a black, noisy patch by the kerb on the ride): the hex kept as sRGB, as the shader writes it out
    // (THREE.Color.set stores it linear: the bed #7c7a5a came out near black; W6b's fix of the street, same cause).
    raw(B.uGrass.value, banks.grass); raw(B.uStone.value, banks.stone); raw(B.uBlade.value, banks.reed);
    G.uRange.value = gardens.range; G.uTall.value = Math.max(0.01, gardens.plants);
    raw(G.uStone.value, gardens.gravel); raw(G.uBlade.value, gardens.plant); raw(G.uBed.value, gardens.bed); raw(G.uGravel.value, gardens.gravel); raw(G.uGrass.value, gardens.plant);
    if (rebuild) this.built = null;
    this.map?.triggerRepaint();
  }

  /** The Sun (unit, local east / north / up), the night's weight and the sky's horizon colour (as W6's setSun). */
  setSun(sun: [number, number, number], night: number, sky?: string) {
    this.common.uSun.value.set(sun[0], sun[1], sun[2]).normalize();
    const alt = Math.asin(Math.max(-1, Math.min(1, sun[2]))) * 180 / Math.PI;
    const up = Math.max(0, Math.min(1, (alt + 1) / 6)), warm = Math.max(0, Math.min(1, (alt - 2) / 30));
    raw(this.common.uSunCol.value, '#ff9d55').lerp(raw(new THREE.Color(), '#fff2dc'), warm).multiplyScalar(1.5 * up);
    this.common.uNight.value = Math.max(0, Math.min(1, night));
    if (sky) raw(this.common.uSky.value, sky);
    this.map?.triggerRepaint();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    map.on('idle', this.onIdle);
  }

  onRemove() {
    this.map?.off('idle', this.onIdle);
    for (const mesh of [this.banks, this.gardens]) mesh?.geometry.dispose();
    this.bankMaterial.dispose(); this.gardenMaterial.dispose();
    releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  private minZoom() { return Math.min(this.banksLook.enabled ? 15 : 99, this.gardensLook.enabled ? this.gardensLook.fromZoom - 0.5 : 99); }
  private onIdle = () => { if (this.map && this.map.getZoom() >= this.minZoom()) { this.built = null; this.build(); this.map.triggerRepaint(); } };

  private needsBuild(m: MLMap): boolean {
    if (!this.built) return true;
    const c = m.getCenter();
    const dy = (c.lat - this.built.lat) * 111320, dx = (c.lng - this.built.lng) * 111320 * Math.cos((c.lat * Math.PI) / 180);
    return Math.hypot(dx, dy) > Math.min(this.banksLook.range, this.gardensLook.range) / 3;
  }

  private build() {
    const m = this.map;
    if (!m || !m.getSource(this.source)) return;
    const c = m.getCenter();
    const key = `${c.lng.toFixed(5)},${c.lat.toFixed(5)}`;
    if (this.built?.key === key) return;
    const terrain = !!m.getTerrain();
    const toLocal = localFrame(c, this.origin);
    const ground = (ll: [number, number][]) => (terrain ? ll.map((q) => m.queryTerrainElevation(q) ?? 0) : undefined);
    const empty: RenewalBuffers = { positions: new Float32Array(0), normals: new Float32Array(0), mat: new Float32Array(0), count: 0 };
    let banks = empty, gardens = empty;
    if (this.banksLook.enabled) {
      const R = this.banksLook.range, rings: BankRing[] = [];
      const tileOf = (lng: number, lat: number, z: number): [number, number] => {
        const n = 2 ** z, la = (lat * Math.PI) / 180;
        return [Math.floor(((lng + 180) / 360) * n), Math.floor(((1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2) * n)];
      };
      for (const f of finestFeatures(m, this.source, 'water')) {
        if (!this.banksLook.classes.includes(String(f.properties?.class ?? ''))) continue;
        const t = f as unknown as TileTagged;
        for (const poly of polygonsOf(f.geometry)) {
          poly.forEach((ring, ri) => {
            const open = (ring as [number, number][]).slice(0, ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? -1 : undefined);
            const ll = densify([...open, open[0]], 6 / 111320).slice(0, -1);
            if (ll.length < 3) return;
            const xy = ll.map(([lng, lat]) => toLocal(lng, lat));
            // A segment is kept within the range and inside its own tile (the buffer and the clipped seams are not).
            const keep = ll.map((p, i) => {
              const q = ll[(i + 1) % ll.length], a = xy[i], b = xy[(i + 1) % xy.length];
              const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
              if (mx * mx + my * my > R * R) return false;
              if (t._z === undefined) return true;
              const [tx, ty] = tileOf((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, t._z);
              return tx === t._x && ty === t._y;
            });
            if (!keep.some(Boolean)) return;
            rings.push({ coords: xy, z: ground(ll), hole: ri > 0, keep, seed: seedOf(`${t._z}/${t._x}/${t._y}/${ri}/${ll.length}`) });
          });
        }
      }
      banks = buildBanks(rings, this.banksLook);
    }
    if (this.gardensLook.enabled) {
      const R = this.gardensLook.range, R2 = R * R, lines: GardenLine[] = [];
      const seen = new Set<string>();
      for (const f of finestFeatures(m, this.source, 'transportation')) {
        const cls = String(f.properties?.class ?? '');
        const width = ROAD_METRES[cls];
        if (!width || !this.gardensLook.classes.includes(cls) || f.properties?.brunnel === 'tunnel' || f.properties?.brunnel === 'bridge') continue;
        for (const part of linesOf(f.geometry)) {
          const p0 = part[0];
          if (!p0) continue;
          const key2 = `${(p0[0] as number).toFixed(6)},${(p0[1] as number).toFixed(6)},${part.length}`;
          if (seen.has(key2)) continue;
          seen.add(key2);
          const local = (part as [number, number][]).map(([lng, lat]) => ({ ll: [lng, lat] as [number, number], xy: toLocal(lng, lat) }));
          const inside = local.map(({ xy }) => xy[0] * xy[0] + xy[1] * xy[1] < R2);
          const first = inside.indexOf(true), last = inside.lastIndexOf(true);
          if (first < 0) continue;
          const run = local.slice(Math.max(0, first - 1), Math.min(local.length, last + 2));
          const ll = densify(run.map((p) => p.ll), 6 / 111320);
          lines.push({ coords: ll.map(([lng, lat]) => toLocal(lng, lat)), z: ground(ll), width, seed: seedOf(key2) });
        }
        if (lines.length > 600) break;
      }
      gardens = buildGardens(lines, this.gardensLook, SURFACE_LIFT);
    }
    this.banks = this.mesh(this.banks, banks, this.bankMaterial, 0);
    this.gardens = this.mesh(this.gardens, gardens, this.gardenMaterial, 1);
    this.built = { lng: c.lng, lat: c.lat, key };
  }

  private mesh(old: THREE.Mesh | undefined, buf: RenewalBuffers, material: THREE.ShaderMaterial, order: number): THREE.Mesh {
    const geom = new THREE.BufferGeometry();
    for (const [k, name, size] of ATTR) geom.setAttribute(name, new THREE.BufferAttribute(buf[k] as Float32Array, size));
    if (old) { old.geometry.dispose(); old.geometry = geom; return old; }
    const mesh = new THREE.Mesh(geom, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    this.scene.add(mesh);
    return mesh;
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const m = this.map;
    if (!this.renderer || !m) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return; // not on the globe
    const z = m.getZoom();
    if (z < this.minZoom()) return;
    if (this.needsBuild(m)) this.build();
    if (!this.banks && !this.gardens) return;
    const from = this.gardensLook.fromZoom;
    const t = Math.max(0, Math.min(1, (z - (from - 0.5)) / 0.5));
    this.gardenUniforms.uFade.value = t * t * (3 - 2 * t);
    this.bankUniforms.uFade.value = Math.max(0, Math.min(1, z - 15));
    setLayerCamera(this.camera, args, this.origin);
    setEye(this.bankUniforms as unknown as AerialUniforms, this.camera);
    setEye(this.gardenUniforms as unknown as AerialUniforms, this.camera);
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
