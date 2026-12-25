// One instanced quad per stretch of every path, with the second the trip passes each end: the fragment keeps the
// part just covered (after deck.gl's TripsLayer and three/trails-layer.ts). The same stroke is light at night (added
// to the dark map) and ink by day (laid over the light map), mixed by the Sun's altitude; the heads are points (a
// breathing glow at night, a dot by day) and by day each head casts a shadow away from the real Sun. Nothing moves
// on the wall clock: a frame is a function of the clock's second, so Play and the export agree; under reduced motion
// the clock stands on the hour (core/mobility.ts stillSeconds).
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { cumulative, headGlow, mobilityFrame, mobilitySeconds, pathLngLat, pointAt, progressAt, shownTrip, tripsOf, TRANSIT, type MobilityData, type MobilityLook, type Trip } from '../core/mobility';
import { prefersReducedMotion } from '../core/motion';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

const STROKE_VERT = /* glsl */ `
attribute vec2 aA;        // the stretch's start, local metres
attribute vec2 aB;        // its end
attribute vec2 aT;        // the seconds the trip passes each end
attribute float aKind;    // 0 on foot, 1 public transport
uniform vec2 uResolution;
uniform float uWidth;     // px
uniform float uLift;
varying float vTime;
varying float vSide;
varying float vKind;
void main() {
  float u = position.x, side = position.y;
  vec4 a = projectionMatrix * modelViewMatrix * vec4(aA, uLift, 1.0);
  vec4 b = projectionMatrix * modelViewMatrix * vec4(aB, uLift, 1.0);
  vec2 dir = (b.xy / b.w - a.xy / a.w) * uResolution;
  float len = length(dir);
  dir = len > 1e-4 ? dir / len : vec2(1.0, 0.0);
  vec4 p = mix(a, b, u);
  p.xy += vec2(-dir.y, dir.x) * side * (uWidth / uResolution) * p.w;
  vTime = mix(aT.x, aT.y, u); vSide = side; vKind = aKind;
  gl_Position = p;
}`;
const STROKE_FRAG = /* glsl */ `
uniform float uTime;
uniform float uTrail;
uniform float uFade;
uniform float uDay;       // 0 light on dark .. 1 ink on light
uniform float uIntensity;
uniform vec3 uNight[2];
uniform vec3 uInk[2];
varying float vTime;
varying float vSide;
varying float vKind;
void main() {
  float age = uTime - vTime;
  if (age < 0.0) age += 86400.0;          // a run past midnight, seen early the next day
  if (age > uTrail) discard;
  float tail = pow(1.0 - age / uTrail, uFade);
  float s = abs(vSide);
  // Night: a thin bright core in a soft halo. Day: a clean stroke with soft edges.
  float glow = (exp(-s * s * 26.0) + 0.38 * exp(-s * s * 3.2)) * tail;
  float ink = (1.0 - smoothstep(0.45, 1.0, s)) * pow(tail, 0.7);
  int k = vKind > 0.5 ? 1 : 0;
  vec3 light = (k == 1 ? uNight[1] : uNight[0]) * glow * (1.0 - uDay) * uIntensity;
  float a = clamp(ink * uDay * 0.85 * uIntensity, 0.0, 1.0);
  vec3 dark = (k == 1 ? uInk[1] : uInk[0]) * a;
  if (a < 0.004 && max(light.r, max(light.g, light.b)) < 0.004) discard;
  // Premultiplied over: alpha 0 adds light, alpha > 0 lays ink.
  gl_FragColor = vec4(light + dark, a);
}`;
const HEAD_VERT = /* glsl */ `
attribute float aKind;
attribute float aGlow;
uniform float uSize;
uniform float uPixel;
varying float vKind;
varying float vGlow;
void main() {
  vKind = aKind; vGlow = aGlow;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = uSize * uPixel * (aKind > 0.5 ? 1.25 : 1.0);
}`;
const HEAD_FRAG = /* glsl */ `
uniform float uDay;
uniform float uIntensity;
uniform vec3 uNight[2];
uniform vec3 uInk[2];
varying float vKind;
varying float vGlow;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  if (r > 1.0) discard;
  int k = vKind > 0.5 ? 1 : 0;
  // Night: a white-hot centre in the kind's light. Day: a solid dot of its ink.
  float halo = exp(-r * r * 5.0) * (1.0 - smoothstep(0.7, 1.0, r));
  float core = exp(-r * r * 60.0);
  vec3 light = ((k == 1 ? uNight[1] : uNight[0]) * halo + vec3(1.0) * core) * vGlow * (1.0 - uDay) * uIntensity;
  float a = (1.0 - smoothstep(0.55, 0.8, r)) * uDay * min(1.0, uIntensity);
  gl_FragColor = vec4(light + (k == 1 ? uInk[1] : uInk[0]) * a, a);
}`;
const SHADOW_FRAG = /* glsl */ `
uniform float uOpacity;
varying float vTime;      // 0 at the head .. 1 at the shadow's tip
varying float vSide;
void main() {
  float a = (1.0 - vTime) * (1.0 - smoothstep(0.3, 1.0, abs(vSide))) * uOpacity;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vec3(0.03, 0.04, 0.08) * a, a);
}`;

const quad = () => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
};
const BLEND = { transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor } as const;
const MAX_HEADS = 4096;

export class MobilityLayer implements CustomLayerInterface {
  readonly id = 'three:mobility';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private centre: [number, number];
  private look: MobilityLook;
  private data?: MobilityData;
  private trips: Trip[] = [];
  /** Each path in local metres (flat x y) with its cumulative lengths, made once. */
  private paths: { xy: Float32Array; cum: Float32Array }[] = [];
  private shown: number[] = [];
  private mapSec = 0;
  private sun = { azimuth: 180, altitude: -30 };
  private colors = { uNight: { value: [new THREE.Color(), new THREE.Color()] }, uInk: { value: [new THREE.Color(), new THREE.Color()] } };
  private shared = { uResolution: { value: new THREE.Vector2(1920, 1080) }, uLift: { value: 2 }, uDay: { value: 0 }, uIntensity: { value: 1 } };
  private strokeU = { ...this.shared, ...this.colors, uWidth: { value: 6 }, uTime: { value: 0 }, uTrail: { value: 600 }, uFade: { value: 1.4 } };
  private headU = { ...this.shared, ...this.colors, uSize: { value: 12 }, uPixel: { value: 1 } };
  private shadowU = { uResolution: this.shared.uResolution, uLift: this.shared.uLift, uWidth: { value: 3 }, uOpacity: { value: 0 } };
  private strokeMat = new THREE.ShaderMaterial({ vertexShader: STROKE_VERT, fragmentShader: STROKE_FRAG, uniforms: this.strokeU, side: THREE.DoubleSide, ...BLEND });
  private headMat = new THREE.ShaderMaterial({ vertexShader: HEAD_VERT, fragmentShader: HEAD_FRAG, uniforms: this.headU, ...BLEND });
  private shadowMat = new THREE.ShaderMaterial({ vertexShader: STROKE_VERT, fragmentShader: SHADOW_FRAG, uniforms: this.shadowU, side: THREE.DoubleSide, ...BLEND });
  private strokes?: THREE.Mesh;
  private heads: THREE.Points;
  private shadows: THREE.Mesh;
  private still = prefersReducedMotion();

  constructor(centre: [number, number], look: MobilityLook) {
    this.centre = centre; this.look = look;
    const hg = new THREE.BufferGeometry();
    hg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_HEADS * 3), 3));
    hg.setAttribute('aKind', new THREE.BufferAttribute(new Float32Array(MAX_HEADS), 1));
    hg.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(MAX_HEADS), 1));
    hg.setDrawRange(0, 0);
    this.heads = new THREE.Points(hg, this.headMat); this.heads.frustumCulled = false;
    const sg = quad();
    sg.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(MAX_HEADS * 2), 2));
    sg.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(MAX_HEADS * 2), 2));
    const st = new Float32Array(MAX_HEADS * 2); for (let i = 0; i < MAX_HEADS; i++) st[i * 2 + 1] = 1;
    sg.setAttribute('aT', new THREE.InstancedBufferAttribute(st, 2));
    sg.setAttribute('aKind', new THREE.InstancedBufferAttribute(new Float32Array(MAX_HEADS), 1));
    sg.instanceCount = 0;
    this.shadows = new THREE.Mesh(sg, this.shadowMat); this.shadows.frustumCulled = false;
    // Shadows on the ground first, then the strokes, the heads on top.
    this.shadows.renderOrder = 0; this.heads.renderOrder = 2;
    this.scene.add(this.shadows, this.heads);
    this.apply();
  }

  /** The model's file, read once: its paths to local metres. */
  setData(data: MobilityData) {
    this.data = data; this.trips = tripsOf(data);
    const toLocal = localFrame(this.centre, this.origin);
    this.paths = data.paths.map((ints) => {
      const ll = pathLngLat(data, ints), xy = new Float32Array(ll.length * 2);
      ll.forEach(([lng, lat], i) => { const [x, y] = toLocal(lng, lat); xy[i * 2] = x; xy[i * 2 + 1] = y; });
      return { xy, cum: cumulative(xy) };
    });
    this.build();
  }

  setLook(look: MobilityLook) {
    const rebuild = look.share !== this.look.share || look.walk !== this.look.walk || look.transit !== this.look.transit;
    this.look = look; this.apply();
    if (rebuild) this.build();
    this.map?.triggerRepaint();
  }

  /** The map's clock (seconds of the day, to the minute) and the Sun there (degrees). */
  setMoment(seconds: number, sun: { azimuth: number; altitude: number }) { this.mapSec = seconds; this.sun = sun; this.map?.triggerRepaint(); }

  private apply() {
    const l = this.look;
    this.colors.uNight.value[0].set(l.walkNight); this.colors.uNight.value[1].set(l.transitNight);
    this.colors.uInk.value[0].set(l.walkDay); this.colors.uInk.value[1].set(l.transitDay);
    this.shared.uLift.value = l.lift; this.shared.uIntensity.value = l.intensity; this.strokeU.uFade.value = l.fade;
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) { this.map = map; this.renderer = mapRenderer(map, gl); }
  onRemove() {
    this.strokes?.geometry.dispose(); this.heads.geometry.dispose(); this.shadows.geometry.dispose();
    this.strokeMat.dispose(); this.headMat.dispose(); this.shadowMat.dispose();
    releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  /** One instance per stretch of every shown trip, with the seconds at its two ends (even speed along the path). */
  private build() {
    if (!this.data) return;
    this.shown = [];
    let n = 0;
    this.trips.forEach((t, i) => { const p = this.paths[t.path]; if (p && p.cum.length > 1 && shownTrip(t, i, this.look)) { this.shown.push(i); n += p.cum.length - 1; } });
    const a = new Float32Array(n * 2), b = new Float32Array(n * 2), tt = new Float32Array(n * 2), kind = new Float32Array(n);
    let j = 0;
    for (const i of this.shown) {
      const t = this.trips[i], p = this.paths[t.path], total = p.cum[p.cum.length - 1] || 1, span = t.t1 - t.t0;
      for (let s = 0; s + 1 < p.cum.length; s++, j++) {
        a[j * 2] = p.xy[s * 2]; a[j * 2 + 1] = p.xy[s * 2 + 1]; b[j * 2] = p.xy[s * 2 + 2]; b[j * 2 + 1] = p.xy[s * 2 + 3];
        tt[j * 2] = t.t0 + (span * p.cum[s]) / total; tt[j * 2 + 1] = t.t0 + (span * p.cum[s + 1]) / total;
        kind[j] = t.kind;
      }
    }
    const g = quad();
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 2)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(b, 2));
    g.setAttribute('aT', new THREE.InstancedBufferAttribute(tt, 2)); g.setAttribute('aKind', new THREE.InstancedBufferAttribute(kind, 1));
    g.instanceCount = n;
    if (this.strokes) { this.strokes.geometry.dispose(); this.strokes.geometry = g; }
    else { this.strokes = new THREE.Mesh(g, this.strokeMat); this.strokes.frustumCulled = false; this.strokes.renderOrder = 1; this.scene.add(this.strokes); }
    this.map?.triggerRepaint();
  }

  /** The heads on the way at the frame's second, and by day their shadows. */
  private place(f: ReturnType<typeof mobilityFrame>) {
    const hg = this.heads.geometry, pos = hg.getAttribute('position') as THREE.BufferAttribute, kind = hg.getAttribute('aKind') as THREE.BufferAttribute, glow = hg.getAttribute('aGlow') as THREE.BufferAttribute;
    const sg = this.shadows.geometry as THREE.InstancedBufferGeometry, sa = sg.getAttribute('aA') as THREE.BufferAttribute, sb = sg.getAttribute('aB') as THREE.BufferAttribute;
    let n = 0;
    for (const i of this.shown) {
      if (n >= MAX_HEADS) break;
      const t = this.trips[i], k = progressAt(t, f.sec);
      if (k === null) continue;
      const p = this.paths[t.path], [x, y] = pointAt(p.xy, p.cum, k);
      pos.setXYZ(n, x, y, this.look.lift); kind.setX(n, t.kind);
      glow.setX(n, headGlow(i, f.sec, t.kind === TRANSIT ? this.look.twinkle * 0.4 : this.look.twinkle, f.still));
      sa.setXY(n, x, y); sb.setXY(n, x + f.shadow[0], y + f.shadow[1]);
      n++;
    }
    pos.needsUpdate = kind.needsUpdate = glow.needsUpdate = sa.needsUpdate = sb.needsUpdate = true;
    hg.setDrawRange(0, n);
    sg.instanceCount = f.day > 0.01 && (f.shadow[0] !== 0 || f.shadow[1] !== 0) ? n : 0;
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.strokes || !this.map) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    const f = mobilityFrame(mobilitySeconds(this.mapSec), this.sun, this.look, this.still);
    const el = this.renderer.domElement;
    this.shared.uResolution.value.set(el.width, el.height);
    this.shared.uDay.value = f.day;
    this.strokeU.uTime.value = f.sec; this.strokeU.uTrail.value = f.trail; this.strokeU.uWidth.value = f.width * (el.width / Math.max(1, el.clientWidth || el.width));
    this.headU.uSize.value = f.head; this.headU.uPixel.value = el.width / Math.max(1, el.clientWidth || el.width);
    this.shadowU.uWidth.value = this.look.headDay * 0.5 * this.headU.uPixel.value; this.shadowU.uOpacity.value = this.look.shadowOpacity * f.day;
    this.place(f);
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
