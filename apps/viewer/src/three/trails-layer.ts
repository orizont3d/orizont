// Light trails on the shared clock (M4, after deck.gl's TripsLayer): every recorded track is a ribbon with a time per
// vertex; the fragment keeps only the part behind the clock's head, fading along the tail, the head bright. Width in
// screen pixels (the ribbon is widened in clip space), altitude as height, colour by altitude from the theme's ramp.
// One uniform per frame (the clock): no geometry changes; in a clip the clock is the frame's, so the trails are exact.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import type { FlightTrack, TrailsLook } from '../core/flights';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

const VERT = /* glsl */ `
attribute vec3 aOther;     // the segment's other end
attribute float aSide;     // -1 / +1 across the ribbon
attribute float aTime;     // seconds of the day
attribute float aAlt;      // 0..1 on the altitude ramp
uniform vec2 uResolution;
uniform float uWidth;      // px
uniform float uTime;
uniform float uHeadSeconds;
uniform float uHeadGlow;
varying float vTime;
varying float vAlt;
varying float vSide;
void main() {
  vec4 p0 = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  vec4 p1 = projectionMatrix * modelViewMatrix * vec4(aOther, 1.0);
  vec2 s0 = p0.xy / p0.w, s1 = p1.xy / p1.w;
  vec2 dir = (s1 - s0) * uResolution;
  float len = length(dir);
  dir = len > 1e-4 ? dir / len : vec2(1.0, 0.0);
  vec2 n = vec2(-dir.y, dir.x);
  // The head is wider: a comet's head. Age at this vertex decides.
  float age = uTime - aTime;
  float head = uHeadGlow * (1.0 - smoothstep(0.0, uHeadSeconds, age)) * step(0.0, age);
  float w = uWidth * (1.0 + 1.2 * head);
  p0.xy += n * aSide * (w / uResolution) * p0.w;
  vTime = aTime; vAlt = aAlt; vSide = aSide;
  gl_Position = p0;
}`;
const FRAG = /* glsl */ `
uniform float uTime;
uniform float uTrail;
uniform float uFade;
uniform float uHeadSeconds;
uniform float uHeadGlow;
uniform float uOpacity;
uniform vec3 uColors[4];
varying float vTime;
varying float vAlt;
varying float vSide;
vec3 ramp(float t) {
  float x = clamp(t, 0.0, 1.0) * 3.0;
  int i = int(floor(min(x, 2.999)));
  float f = x - float(i);
  vec3 a = i == 0 ? uColors[0] : i == 1 ? uColors[1] : uColors[2];
  vec3 b = i == 0 ? uColors[1] : i == 1 ? uColors[2] : uColors[3];
  return mix(a, b, f);
}
void main() {
  float age = uTime - vTime;
  if (age < 0.0 || age > uTrail) discard;
  float tail = pow(1.0 - age / uTrail, uFade);
  float edge = 1.0 - smoothstep(0.55, 1.0, abs(vSide));   // soft sides
  float head = uHeadGlow * (1.0 - smoothstep(0.0, uHeadSeconds, age));
  float a = clamp(tail * edge + head * 0.6, 0.0, 1.0) * uOpacity;
  if (a < 0.01) discard;
  vec3 c = mix(ramp(vAlt), vec3(1.0), head * 0.6);
  gl_FragColor = vec4(c * a, a);
}`;

export class TrailsLayer implements CustomLayerInterface {
  readonly id = 'three:trails';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private mesh?: THREE.Mesh;
  private origin = new THREE.Matrix4();
  private centre: [number, number];
  private ground: number;
  private look: TrailsLook;
  private ramp: string[];
  private tracks: FlightTrack[] = [];
  private uniforms = {
    uResolution: { value: new THREE.Vector2(1920, 1080) }, uWidth: { value: 3 }, uTime: { value: 0 }, uTrail: { value: 900 }, uFade: { value: 1.6 },
    uHeadSeconds: { value: 40 }, uHeadGlow: { value: 1 }, uOpacity: { value: 0.85 }, uColors: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color()] },
  };
  private material = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false, depthTest: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide,
  });

  /** `centre` is the local frame's origin (the place's centre); `ground` the airport's elevation, m, so the ground sits at 0. */
  constructor(centre: [number, number], ground: number, look: TrailsLook, ramp: string[]) {
    this.centre = centre; this.ground = ground; this.look = look; this.ramp = ramp;
    this.apply();
  }

  /** The clock: seconds of the local day (the frame's in a clip). */
  setClock(secondsOfDay: number) { this.uniforms.uTime.value = secondsOfDay; this.map?.triggerRepaint(); }

  setLook(look: TrailsLook, ramp: string[]) {
    const rebuild = look.exaggeration !== this.look.exaggeration || look.altMin !== this.look.altMin || look.altMax !== this.look.altMax || look.generalAviation !== this.look.generalAviation;
    this.look = look; this.ramp = ramp;
    this.apply();
    if (rebuild) this.build();
    this.map?.triggerRepaint();
  }

  /** The day's tracks: the geometry is rebuilt once. */
  setTracks(tracks: FlightTrack[]) { this.tracks = tracks; this.build(); }

  private apply() {
    const u = this.uniforms, l = this.look;
    u.uWidth.value = l.width; u.uTrail.value = l.trail; u.uFade.value = l.fade; u.uHeadSeconds.value = l.headSeconds; u.uHeadGlow.value = l.headGlow; u.uOpacity.value = l.opacity;
    for (let i = 0; i < 4; i++) u.uColors.value[i].set(this.ramp[Math.min(i, this.ramp.length - 1)] ?? '#ffffff');
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    this.build();
  }

  onRemove() {
    this.mesh?.geometry.dispose();
    this.material.dispose();
    releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  /** Ribbons: two vertices per point side, per segment (no sharing: the other end differs), in local metres. */
  private build() {
    const toLocal = localFrame(this.centre, this.origin);
    const pos: number[] = [], other: number[] = [], side: number[] = [], time: number[] = [], alt: number[] = [];
    const span = Math.max(1, this.look.altMax - this.look.altMin);
    for (const t of this.tracks) {
      if (!this.look.generalAviation && t.kind !== 'airline') continue;
      let last: number | null = null;
      const pts = t.pts.map((p) => {
        const [x, y] = toLocal(p[0], p[1]);
        const a = p[2] === null ? (last ?? this.ground) : p[2];
        last = a;
        return { x, y, z: Math.max(0, a - this.ground) * this.look.exaggeration, t: p[4], k: Math.min(1, Math.max(0, (a - this.ground - this.look.altMin) / span)) };
      });
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        if (b.t - a.t > 900 || b.t <= a.t) continue; // a gap: no ribbon across it
        // Two triangles: a-, a+, b+ and a-, b+, b-.
        const quad: [typeof a, typeof b, number][] = [[a, b, -1], [a, b, 1], [b, a, 1], [a, b, -1], [b, a, 1], [b, a, -1]];
        // At b the segment's direction (towards aOther = a) is reversed, so is its normal: the side flips to stay on
        // the same edge of the ribbon.
        for (const [p, q, s] of quad) { pos.push(p.x, p.y, p.z); other.push(q.x, q.y, q.z); side.push(p === a ? s : -s); time.push(p.t); alt.push(p.k); }
      }
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    geom.setAttribute('aOther', new THREE.BufferAttribute(new Float32Array(other), 3));
    geom.setAttribute('aSide', new THREE.BufferAttribute(new Float32Array(side), 1));
    geom.setAttribute('aTime', new THREE.BufferAttribute(new Float32Array(time), 1));
    geom.setAttribute('aAlt', new THREE.BufferAttribute(new Float32Array(alt), 1));
    if (this.mesh) { this.mesh.geometry.dispose(); this.mesh.geometry = geom; }
    else { this.mesh = new THREE.Mesh(geom, this.material); this.mesh.frustumCulled = false; this.scene.add(this.mesh); }
    this.map?.triggerRepaint();
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.mesh || !this.tracks.length) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    this.uniforms.uResolution.value.set(this.renderer.domElement.width, this.renderer.domElement.height);
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
