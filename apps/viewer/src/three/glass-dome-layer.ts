import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { drawLayer, localFrame, setLayerCamera } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { animSeconds, exporting } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { lightVector } from '../core/volumes';

export interface GlassDomeLook { enabled: boolean; centre: [number, number]; radius: number; variant: 'milk' | 'a' | 'b'; opacity: number;
  /** The snow inside: points, their pixel size, their fall (m/s). 0 points = no snow. */ snow?: { count: number; size: number; fall: number };
  /** The stand under the globe (probe 3): 'gradient' = a round base fading from snow white at the top to a winter slate
   *  (a support cylinder, our own code); 'wood' = a round base with a lip in a procedural wood (no photo texture);
   *  'none'. A snow ring at the disc's edge in both. */ support?: 'none' | 'gradient' | 'wood';
  /** A national flag on a building: `at` the building's point (OSM), `base` the roof's height (m), `pole` the pole
   *  above it (m), `scale` the cloth over life size (a real 1.5 x 1 m flag is under a pixel at z16), `toward` the
   *  azimuth the cloth flies to (deg from north: downwind), `wind` its speed (m/s). Its place on the roof is estimated,
   *  not mapped. */ flag?: { at: [number, number]; base: number; pole: number; scale: number; toward: number; wind: number };
  /** The theme's hemisphere (fx.light.hemiSky, hemiGround), so the stand is lit like the scene. */ hemi?: [string, string];
  /** Only the globe: the buildings and labels inside the disc alone (map/three-layers/glass-dome.ts), with fx.sheetWindow's white mask outside. */ onlyGlobe?: boolean }

const DOME_VERT = /* glsl */ `
uniform float uR;
varying vec3 vW; varying vec3 vN; varying vec2 vOff;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
  vec4 a = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  vec4 b = projectionMatrix * modelViewMatrix * vec4(position + normal * uR * 0.05, 1.0);
  vOff = b.xy / b.w - a.xy / a.w;   // the normal's direction on the screen (NDC), for the refraction's offset
  gl_Position = a;
}`;
// Round 3: the front face REFRACTS the map: the frame drawn so far is copied (as three/god-rays-layer.ts does) and
// read through the glass, pushed along the normal's screen direction, more at the rim (a thick lens), with a little
// chromatic spread (Refractor.js, MIT, as the reference; our own code), the thick glass's absorption by its path
// (Beer), a Schlick Fresnel (F0 0.04) to the sky's reflection and a softbox's highlight in the reflected direction.
// The back face stays milky. Nothing depends on time.
const DOME_FRAG = /* glsl */ `
uniform vec3 uEye; uniform float uOpacity; uniform float uBase; uniform vec3 uTint; uniform sampler2D uEnv;
uniform sampler2D uFrame; uniform vec2 uRes; uniform float uRefract;
varying vec3 vW; varying vec3 vN; varying vec2 vOff;
void main() {
  vec3 v = normalize(uEye - vW);
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  float ndv = clamp(abs(dot(n, v)), 0.0, 1.0);
  vec3 r = reflect(-v, n);
  vec2 uv = vec2(atan(r.y, r.x) / 6.2832 + 0.5, acos(clamp(r.z, -1.0, 1.0)) / 3.1416);
  vec3 env = texture2D(uEnv, uv).rgb;
  if (uRefract < 0.5) {
    float fr = pow(1.0 - ndv, 3.0);
    vec3 c = mix(uTint, vec3(1.0), 0.55 * fr) + env * 0.18 * (0.3 + fr);
    gl_FragColor = vec4(c, clamp((uBase + 0.55 * fr) * uOpacity, 0.0, 0.9));
    return;
  }
  float F = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);
  vec2 suv = gl_FragCoord.xy / uRes;
  vec2 off = vOff * 0.5 * 0.9 * pow(1.0 - ndv, 2.0);
  vec3 col = vec3(texture2D(uFrame, clamp(suv - off * 1.03, 0.0, 1.0)).r, texture2D(uFrame, clamp(suv - off, 0.0, 1.0)).g, texture2D(uFrame, clamp(suv - off * 0.97, 0.0, 1.0)).b);
  col *= exp(-vec3(0.05, 0.025, 0.02) / max(ndv, 0.08));
  col = mix(col, uTint, 0.06);
  float box = smoothstep(0.0, 0.03, 0.22 - abs(r.x - 0.45)) * smoothstep(0.0, 0.03, 0.14 - abs(r.z - 0.55));
  vec3 c = mix(col, env * 1.05 + box * 0.9, F) + box * 0.18;
  gl_FragColor = vec4(c, uOpacity);
}`;
const SNOW_VERT = /* glsl */ `
uniform float uTime; uniform float uR; uniform float uFall; uniform float uSize; uniform float uPx;
attribute vec3 aSeed; varying float vIn;
void main() {
  // a point's place in the dome's box from its seeds, falling at its own speed and swaying, wrapping floor -> top
  float speed = uFall * (0.6 + 0.8 * aSeed.z);
  float z = uR * fract(aSeed.z * 7.13 - uTime * speed / uR);
  float x = (aSeed.x * 2.0 - 1.0) * uR + sin(uTime * 0.9 + aSeed.y * 6.283) * 0.02 * uR;
  float y = (aSeed.y * 2.0 - 1.0) * uR + sin(uTime * 0.7 + aSeed.x * 6.283) * 0.02 * uR;
  vIn = 1.0 - smoothstep(0.9 * uR, 0.98 * uR, sqrt(x * x + y * y + z * z));
  vec4 mv = modelViewMatrix * vec4(x, y, z, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * uPx * (0.5 + aSeed.z);
}`;
const SNOW_FRAG = /* glsl */ `
uniform float uOpacity; varying float vIn;
void main() {
  if (vIn <= 0.0) discard;
  float d = distance(gl_PointCoord, vec2(0.5));
  float s = clamp(0.05 / max(d, 0.001) - 0.1, 0.0, 1.0);
  gl_FragColor = vec4(vec3(1.0), s * uOpacity * vIn);
}`;

// Probe 4: a turned base like a cast and lacquered snow globe base, rounded at the collar and at the foot (a lathe of
// a smooth profile, not a flat cylinder), a light ceramic going from snow white at the collar to the winter slate at
// the foot, lit by the map's own light (the same that lights the buildings) with the theme's sky and ground
// hemisphere, a clear lacquer reflecting the sky (Fresnel, Schlick, F0 0.04), a soft contact shadow on the ground
// around the foot, and a drift of snow with volume and grain banked against the glass.
const LIT_VERT = /* glsl */ `
uniform float uGrain; uniform float uR;
varying vec3 vW; varying vec3 vN; varying vec3 vP;
float hh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hh(i), hh(i + vec2(1, 0)), f.x), mix(hh(i + vec2(0, 1)), hh(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec3 p = position;
  // the snow drift's grain: its surface lifted by a value noise (two octaves), only on the drift (uGrain > 0)
  if (uGrain > 0.0) { vec2 q = p.xy / uR * 60.0; p.z += uGrain * uR * (vn(q) * 0.7 + vn(q * 3.1) * 0.3 - 0.4) * smoothstep(0.0, 0.004 * uR, p.z); }
  vP = p; vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const LIT_FRAG = /* glsl */ `
uniform int uKind; uniform float uOpacity; uniform float uR; uniform vec3 uEye; uniform sampler2D uEnv;
uniform vec3 uLight; uniform vec3 uLightColor; uniform float uLightI; uniform vec3 uSky; uniform vec3 uGround;
uniform vec3 uTop; uniform vec3 uFoot; uniform float uFootZ;
varying vec3 vW; varying vec3 vN; varying vec3 vP;
float hh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 envOf(vec3 r) { return texture2D(uEnv, vec2(atan(r.y, r.x) / 6.2832 + 0.5, acos(clamp(r.z, -1.0, 1.0)) / 3.1416)).rgb; }
void main() {
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; vec3 v = normalize(uEye - vW); vec3 l = normalize(uLight);
  float ndl = max(dot(n, l), 0.0);
  vec3 hemi = mix(uGround, uSky, n.z * 0.5 + 0.5);
  if (uKind == 2) {
    // the drift: snow, a touch blue in the shade, a fine grain and a few glints where the light meets the eye
    float g = hh(floor(vP.xy / uR * 900.0));
    vec3 base = mix(vec3(0.86, 0.91, 0.97), vec3(1.0), 0.85 + 0.15 * g);
    vec3 c = base * (hemi * 0.62 + uLightColor * uLightI * 1.1 * ndl + 0.12);
    float glint = step(0.985, g) * pow(max(dot(reflect(-l, n), v), 0.0), 12.0);
    gl_FragColor = vec4(min(c + glint * 0.8, vec3(1.0)), uOpacity); return;
  }
  // the base: white at the collar to slate at the foot (by height), a darker cove under the collar (occlusion)
  float t = clamp((vP.z - uFootZ) / (-uFootZ), 0.0, 1.0);
  vec3 albedo = mix(uFoot, uTop, smoothstep(0.15, 0.95, t));
  float cove = 1.0 - 0.22 * exp(-pow((vP.z + 0.045 * uR) / (0.02 * uR), 2.0));
  vec3 c = albedo * (hemi * 0.6 + uLightColor * uLightI * 0.9 * ndl) * cove;
  // the lacquer: the sky's reflection by Fresnel, and a tight highlight from the light
  float ndv = clamp(dot(n, v), 0.0, 1.0);
  float F = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);
  c = mix(c, envOf(reflect(-v, n)) * 1.1, F * 0.9);
  c += uLightColor * uLightI * 0.45 * pow(max(dot(n, normalize(l + v)), 0.0), 90.0);
  gl_FragColor = vec4(c, uOpacity);
}`;
// the contact shadow: a soft darkening on the ground around the foot, a little longer away from the light
const SHADOW_VERT = /* glsl */ `varying vec2 vXY; void main() { vXY = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SHADOW_FRAG = /* glsl */ `
uniform float uR; uniform float uOpacity; uniform vec2 uAway; uniform float uFootR; varying vec2 vXY;
void main() {
  float d0 = length(vXY) / uR;
  if (d0 < uFootR - 0.005) discard;             // never over the disc (the map under it has no depth)
  float d = length(vXY - uAway * uR * 0.06) / uR;
  float a = 0.34 * (1.0 - smoothstep(uFootR, uFootR + 0.22, d)) * smoothstep(uFootR - 0.005, uFootR + 0.01, d0);
  gl_FragColor = vec4(0.16, 0.2, 0.27, a * uOpacity);
}`;
/** The base's profile, in units of R: (radius, height) from the collar holding the glass down to the foot; smoothed. */
export function standProfile(): [number, number][] {
  return [[0.985, 0.022], [1.005, 0.03], [1.04, 0.018], [1.045, -0.005], [1.025, -0.035], [1.03, -0.06], [1.08, -0.16],
    [1.13, -0.235], [1.165, -0.262], [1.17, -0.285], [1.155, -0.3], [1.1, -0.302]];
}

const FLAG_VERT = /* glsl */ `
uniform float uTime; uniform float uAmp; uniform float uFreq; uniform float uW;
varying vec2 vUv; varying float vShade;
void main() {
  vUv = uv;
  float x = position.x / uW;                       // 0 at the pole, 1 at the free end
  float k = x * x * (3.0 - 2.0 * x);
  float ph = x * 3.2 * 3.1416 + uTime * uFreq;
  vec3 p = position; p.y += sin(ph) * uAmp * uW * k; p.z -= (1.0 - cos(ph)) * 0.04 * uW * k;
  float slope = cos(ph) * uAmp * 3.2 * 3.1416 * k;
  vShade = 0.78 + 0.22 * clamp(1.0 - slope * 0.8, 0.0, 1.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const FLAG_FRAG = /* glsl */ `
uniform float uOpacity; varying vec2 vUv; varying float vShade;
void main() {
  vec3 c = vUv.x < 0.3333 ? vec3(0.0, 0.169, 0.498) : (vUv.x < 0.6667 ? vec3(0.988, 0.82, 0.086) : vec3(0.808, 0.067, 0.149));
  gl_FragColor = vec4(c * vShade, uOpacity);
}`;

/** A deterministic seed in 0..1 for point i, channel k (no Math.random: the same snow in Play and in the export). */
export function seed(i: number, k: number): number {
  const x = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export class GlassDomeLayer implements CustomLayerInterface {
  readonly id = 'three:glass-dome';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private group = new THREE.Group();
  private env?: THREE.Texture;
  private domeMats: THREE.ShaderMaterial[] = [];
  private snowMat?: THREE.ShaderMaterial;
  private litMats: THREE.ShaderMaterial[] = [];
  private shadowMat?: THREE.ShaderMaterial;
  private flagMat?: THREE.ShaderMaterial;
  private frame?: THREE.FramebufferTexture;
  private lightKey = '';
  private eye = new THREE.Vector4();
  private inv = new THREE.Matrix4();
  private look: GlassDomeLook;
  private still = prefersReducedMotion();
  constructor(look: GlassDomeLook) {
    this.look = look;
    this.fade = { from: look.opacity, to: look.opacity, at: -1 };
    this.scene.add(this.group);
  }
  // The glass's opacity eases over 2 s on the clip's clock when a step changes it; a new layer starts at its value.
  private fade = { from: 1, to: 1, at: -1 };
  private opacityNow(): number {
    const f = this.fade; if (f.at < 0) return f.to;
    const k = Math.min(1, Math.max(0, (animSeconds() - f.at) / 2));
    return f.from + (f.to - f.from) * k * k * (3 - 2 * k);
  }
  setLook(look: GlassDomeLook) {
    if (look.opacity !== this.look.opacity) this.fade = { from: this.opacityNow(), to: look.opacity, at: animSeconds() };
    const rebuild = look.radius !== this.look.radius || look.variant !== this.look.variant || look.centre.join() !== this.look.centre.join() || (look.snow?.count ?? 0) !== (this.look.snow?.count ?? 0) || look.support !== this.look.support || JSON.stringify(look.flag) !== JSON.stringify(this.look.flag);
    this.look = look;
    if (rebuild) this.build(); else this.map?.triggerRepaint();
  }
  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}textures/lowpoly/envmap-ldr.jpg`).then((t) => {
      t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
      this.env = t;
      this.build();
    }, (e) => console.error('glass dome: envmap-ldr.jpg missing', e));
  }
  onRemove() { this.clear(); this.env?.dispose(); this.frame?.dispose(); this.frame = undefined; releaseMapRenderer(this.renderer); this.renderer = undefined; }
  private clear() {
    this.group.children.slice().forEach((c) => { this.group.remove(c); const m = c as THREE.Mesh; m.geometry.dispose(); (m.material as THREE.Material).dispose(); });
    this.domeMats = []; this.snowMat = undefined; this.litMats = []; this.shadowMat = undefined; this.flagMat = undefined; this.lightKey = '';
  }
  private build() {
    const m = this.map;
    if (!m || !this.env) return;
    this.clear();
    const [lng, lat] = this.look.centre;
    localFrame([lng, lat], this.origin);
    const g = m.queryTerrainElevation?.([lng, lat]) ?? 0;
    const R = this.look.radius;
    const geo = new THREE.SphereGeometry(R, 96, 48, 0, 2 * Math.PI, 0, Math.PI / 2).rotateX(Math.PI / 2);
    for (const side of [THREE.BackSide, THREE.FrontSide]) {
      const mat = new THREE.ShaderMaterial({
        vertexShader: DOME_VERT, fragmentShader: DOME_FRAG, transparent: true, depthWrite: false, side,
        uniforms: { uEye: { value: new THREE.Vector3() }, uOpacity: { value: this.look.opacity }, uBase: { value: side === THREE.BackSide ? 0.1 : 0.16 }, uTint: { value: new THREE.Color('#e6f3fb') }, uEnv: { value: this.env }, uR: { value: R }, uFrame: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uRefract: { value: side === THREE.FrontSide ? 1 : 0 } },
      });
      const mesh = new THREE.Mesh(side === THREE.BackSide ? geo : geo.clone(), mat);
      mesh.renderOrder = side === THREE.BackSide ? 50 : 52; mesh.position.z = g;
      this.group.add(mesh); this.domeMats.push(mat);
    }
    const kind = this.look.support ?? 'none';
    if (kind !== 'none') {
      const hemi = this.look.hemi ?? ['#e6f4fa', '#d9e4e8'];
      const lit = (k: number, grain: number) => new THREE.ShaderMaterial({ vertexShader: LIT_VERT, fragmentShader: LIT_FRAG, transparent: true,
        uniforms: { uKind: { value: k }, uGrain: { value: grain }, uR: { value: R }, uOpacity: { value: this.look.opacity }, uEye: { value: new THREE.Vector3() }, uEnv: { value: this.env },
          uLight: { value: new THREE.Vector3(0.3, -0.5, 0.8) }, uLightColor: { value: new THREE.Color('#ffffff') }, uLightI: { value: 0.5 },
          uSky: { value: new THREE.Color(hemi[0]) }, uGround: { value: new THREE.Color(hemi[1]) },
          uTop: { value: new THREE.Color(kind === 'wood' ? '#8a6446' : '#f7f9fb') }, uFoot: { value: new THREE.Color(kind === 'wood' ? '#5a3f2b' : '#8fa3b8') }, uFootZ: { value: -0.302 * R } } });
      // the base: a lathe of the smoothed profile (rounded collar and foot), open at the top so it never covers the disc
      const prof = new THREE.SplineCurve(standProfile().map(([r, z]) => new THREE.Vector2(r * R, z * R))).getPoints(72).reverse();   // foot -> collar: the lathe's faces then look outwards
      const sm = lit(0, 0);
      const stand = new THREE.Mesh(new THREE.LatheGeometry(prof, 160).rotateX(Math.PI / 2), sm);
      stand.position.z = g; stand.renderOrder = 48; this.group.add(stand); this.litMats.push(sm);
      // the drift banked against the glass inside it: a mound from 0.94 R to the collar, its grain in the vertex shader
      const drift: THREE.Vector2[] = [];
      for (let i = 0; i <= 24; i++) { const u = i / 24; drift.push(new THREE.Vector2((0.94 + 0.05 * u) * R, R * 0.026 * Math.pow(Math.sin(u * Math.PI * 0.62), 1.4) + 0.4)); }
      drift.reverse();   // outer -> inner: the lathe's faces then look up
      const dm = lit(2, 0.006); dm.side = THREE.DoubleSide;
      const dr = new THREE.Mesh(new THREE.LatheGeometry(drift, 256).rotateX(Math.PI / 2), dm);
      dr.position.z = g; dr.renderOrder = 53; this.group.add(dr); this.litMats.push(dm);
      // the contact shadow at the foot
      this.shadowMat = new THREE.ShaderMaterial({ vertexShader: SHADOW_VERT, fragmentShader: SHADOW_FRAG, transparent: true, depthWrite: false,
        uniforms: { uR: { value: R }, uOpacity: { value: this.look.opacity }, uAway: { value: new THREE.Vector2() }, uFootR: { value: 1.15 } } });
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(R * 3.2, R * 3.2), this.shadowMat);
      sh.position.z = g - 0.302 * R - 0.5; sh.renderOrder = 47; this.group.add(sh);
    }
    const flag = this.look.flag;
    if (flag) {
      // the pole on the roof and the cloth from its top, flying downwind; one draw each, on the shared renderer
      const [fx, fy] = localFrame([lng, lat])(flag.at[0], flag.at[1]);
      const fg = m.queryTerrainElevation?.(flag.at) ?? g;
      const w = 1.5 * flag.scale, h = 1.0 * flag.scale, top = flag.base + flag.pole * flag.scale / 2;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * flag.scale, 0.08 * flag.scale, top - flag.base, 8).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#8c939b' }));
      pole.position.set(fx, fy, fg + (flag.base + top) / 2); pole.renderOrder = 46; this.group.add(pole);
      this.flagMat = new THREE.ShaderMaterial({ vertexShader: FLAG_VERT, fragmentShader: FLAG_FRAG, side: THREE.DoubleSide, transparent: true,
        uniforms: { uTime: { value: 0 }, uAmp: { value: Math.min(0.12, 0.03 + flag.wind * 0.012) }, uFreq: { value: 1.6 + flag.wind * 0.25 }, uW: { value: w }, uOpacity: { value: 1 } } });
      // the cloth in its own xz plane (x along the fly, z up), turned to fly towards `toward`
      const cg = new THREE.PlaneGeometry(w, h, 32, 8).translate(w / 2, 0, 0).rotateX(Math.PI / 2);
      const cloth = new THREE.Mesh(cg, this.flagMat);
      // the wave moves the cloth's y (across it); after rotateX the plane is x / z, so y is its normal: as the shader wants
      cloth.rotation.z = Math.PI / 2 - (flag.toward * Math.PI) / 180;
      cloth.position.set(fx, fy, fg + top - h / 2); cloth.renderOrder = 46; this.group.add(cloth);
    }
    const snow = this.look.snow;
    if (snow && snow.count > 0) {
      const seeds = new Float32Array(snow.count * 3);
      for (let i = 0; i < snow.count; i++) { seeds[i * 3] = seed(i, 1); seeds[i * 3 + 1] = seed(i, 2); seeds[i * 3 + 2] = seed(i, 3); }
      const pg = new THREE.BufferGeometry();
      pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(snow.count * 3), 3));
      pg.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
      pg.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, R / 2), R * 1.2);
      this.snowMat = new THREE.ShaderMaterial({
        vertexShader: SNOW_VERT, fragmentShader: SNOW_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uR: { value: R }, uFall: { value: snow.fall }, uSize: { value: snow.size }, uPx: { value: Math.min(window.devicePixelRatio, 2) }, uOpacity: { value: this.look.opacity } },
      });
      const pts = new THREE.Points(pg, this.snowMat);
      pts.position.z = g; pts.renderOrder = 53; pts.frustumCulled = false;
      this.group.add(pts);
    }
    m.triggerRepaint();
  }
  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.group.children.length || (this.opacityNow() <= 0 && this.fade.to <= 0 && !this.flagMat && !this.snowMat)) return;
    const op = this.opacityNow(); if (op !== this.fade.to) this.map?.triggerRepaint();
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    // the real eye in the dome's local metres: the camera centre is the point the projection sends to w = 0
    setLayerCamera(this.camera, args, this.origin);
    this.inv.copy(this.camera.projectionMatrix).invert();
    this.eye.set(0, 0, 1, 0).applyMatrix4(this.inv);
    if (Math.abs(this.eye.w) > 1e-12) for (const mat of this.domeMats) { if (mat.uniforms.uEye) (mat.uniforms.uEye.value as THREE.Vector3).set(this.eye.x / this.eye.w, this.eye.y / this.eye.w, this.eye.z / this.eye.w); mat.uniforms.uOpacity.value = op; }
    if (Math.abs(this.eye.w) > 1e-12) for (const mat of this.litMats) (mat.uniforms.uEye.value as THREE.Vector3).set(this.eye.x / this.eye.w, this.eye.y / this.eye.w, this.eye.z / this.eye.w);
    this.applyLight();
    // prefers-reduced-motion (WCAG 2.3.3): the flakes and the flag hold still in the app; an export is unchanged
    const held = this.still && !exporting();
    if (this.flagMat) { this.flagMat.uniforms.uTime.value = held ? 0 : animSeconds(); if (!held) this.map?.triggerRepaint(); }
    if (this.snowMat) { this.snowMat.uniforms.uSize.value = this.look.snow?.size ?? 0; this.snowMat.uniforms.uFall.value = this.look.snow?.fall ?? 0; this.snowMat.uniforms.uTime.value = held ? 0 : animSeconds(); this.snowMat.uniforms.uOpacity.value = 1; if (!held) this.map?.triggerRepaint(); }
    if (op > 0) this.copyFrame();
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
  /** The frame drawn so far, for the front face's refraction (three/god-rays-layer.ts's copy). */
  private copyFrame() {
    const r = this.renderer; if (!r) return;
    const W = r.domElement.width, H = r.domElement.height;
    if (!this.frame || this.frame.image.width !== W || this.frame.image.height !== H) {
      this.frame?.dispose();
      this.frame = new THREE.FramebufferTexture(W, H);
      this.frame.minFilter = this.frame.magFilter = THREE.LinearFilter;
    }
    r.resetState();
    r.setRenderTarget(null);
    r.copyFramebufferToTexture(this.frame);
    for (const mat of this.domeMats) if (mat.uniforms.uFrame) { mat.uniforms.uFrame.value = this.frame; (mat.uniforms.uRes.value as THREE.Vector2).set(W, H); }
  }
  /** MapLibre's own light (the one on the buildings), into the local frame (y north: MapLibre's y points south). */
  private applyLight() {
    const m = this.map; if (!m) return;
    const light = m.getLight();
    const key = JSON.stringify(light) + this.opacityNow().toFixed(3);
    if (key === this.lightKey) return;
    this.lightKey = key;
    const [x, y, z] = lightVector((light.position ?? [1.15, 210, 30]) as [number, number, number]);
    const dir = new THREE.Vector3(x, -y, z).normalize();
    for (const mat of this.litMats) {
      (mat.uniforms.uLight.value as THREE.Vector3).copy(dir);
      mat.uniforms.uLightI.value = typeof light.intensity === 'number' ? light.intensity : 0.5;
      (mat.uniforms.uLightColor.value as THREE.Color).set(typeof light.color === 'string' ? light.color : '#ffffff');
      mat.uniforms.uOpacity.value = this.opacityNow();
    }
    if (this.shadowMat) { (this.shadowMat.uniforms.uAway.value as THREE.Vector2).set(-dir.x, -dir.y).normalize(); this.shadowMat.uniforms.uOpacity.value = this.opacityNow(); }
  }
}
