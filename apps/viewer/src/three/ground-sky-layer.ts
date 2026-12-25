// The real sky above the map, seen from the ground: a Three.js layer on MapLibre's own context, in Mercator, for when
// the camera tilts past the horizon. The stars of the app's catalogue as many as the spot's night light lets through,
// the Moon and the planets, and the constellation figures on a button, all in their real directions from the spot at
// the moment. They sit on a far dome pushed to the back of the depth range, so the hills and buildings in front hide
// them, as they would.
import * as THREE from 'three';
import { gpuTime } from './gpu-timer';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { moonEquatorial } from './globe-math';
import { equatorial, LOOK, PLANETS } from './planets';
import { altitudeOf, horizon, limitingMagnitude, lst, visibleMagnitude } from './sky-dome';
import { loadCatalogue, type Catalogue } from './star-catalog';
import { drawLayer, localFrame } from './layer-camera';
import { disposeScene, mapRenderer, releaseMapRenderer } from './renderers';
import { skyLabelsFor, type SkyFigure, type SkyLabel, type SkyLabelsLook } from '../core/sky-labels';
import { starPhase } from '../core/night-stars';
import { animSeconds } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { nextFrame } from '../map/frame-cap';
import { disposeLabelMesh, skyLabelMesh } from './sky-label-mesh';

const BASE = import.meta.env.BASE_URL;
const R = 50000; // metres: far enough to look like the sky, pushed to the far plane in the shader anyway

const POINT_VERT = /* glsl */ `
attribute float aAlpha;
attribute float aSize;
attribute vec3 aColor;
attribute float aPhase;
attribute float aLow;
attribute float aSpike;
uniform float uPixelRatio;
uniform float uBoost;
uniform float uStyle;
uniform float uTime;
uniform float uTwinkle;
varying float vAlpha;
varying vec3 vColor;
varying float vSpike;
varying float vLow;
varying float vSize;
varying float vScint;
void main() {
  vec4 clip = projectionMatrix * vec4(position, 1.0);
  clip.z = clip.w * 0.999995;
  gl_Position = clip;
  // Bigger and brighter by boost, a soft halo needs room (x2.2); the twinkle
  // on brightness alone, +- uTwinkle, stronger near the horizon (aLow), its phase the star's own; no move
  // Each star its own period too (0.6 .. 2.4 rad/s from its phase), not one beat
  float tw = 1.0 + uTwinkle * (0.5 + 0.5 * aLow) * sin(uTime * (0.6 + 1.8 * fract(aPhase * 3.7)) + aPhase);
  // UStyle 2: a star is a sharp point (the PSF needs ~3 px of room), sized and
  // lit by its magnitude (aSize, aAlpha), scintillating fast and slightly (more near the horizon), no big soft balls
  float scint = 1.0 + uTwinkle * (0.4 + 0.6 * aLow) * sin(uTime * (7.0 + 9.0 * fract(aPhase * 5.3)) + aPhase * 3.0);
  gl_PointSize = uStyle > 1.5 ? (aSpike > 0.5 ? clamp(aSize * 3.0, 16.0, 40.0) : 12.0) * uPixelRatio : aSize * uPixelRatio * (uStyle > 0.5 ? uBoost * 2.6 : 1.0);
  vAlpha = uStyle > 1.5 ? min(1.0, aAlpha * 2.5) * min(1.5, uBoost) * scint : aAlpha * (uStyle > 0.5 ? min(2.2, uBoost) * tw : 1.0);
  vLow = aLow;
  vSize = gl_PointSize / uPixelRatio;
  vScint = scint;
  vColor = aColor;
  vSpike = aSpike;
}`;
const POINT_FRAG = /* glsl */ `
uniform float uFade;
uniform float uStyle;
varying float vAlpha;
varying vec3 vColor;
varying float vSpike;
varying float vLow;
varying float vSize;
varying float vScint;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float r = length(q);
  float a;
  if (uStyle > 1.5) {
    // A real star on a screen: a tiny, near-white core (1-2 px) and a narrow
    // faint halo, in pixels: exp(-r^2 / 0.6) + 0.15 exp(-r / 2.5); fine 1 px cross spikes on the brightest, their
    // length by magnitude (the point's size); the twinkle on brightness with a trace of colour
    vec2 qp = q * vSize;
    float rp = length(qp);
    float core = exp(-rp * rp / 0.6) + 0.15 * exp(-rp / 2.5);
    float arm = vSpike * (exp(-abs(qp.x) * 2.0) * exp(-abs(qp.y) / (vSize * 0.18)) + exp(-abs(qp.y) * 2.0) * exp(-abs(qp.x) / (vSize * 0.18))) * 0.45;
    a = (core + arm) * vAlpha * uFade * (1.0 - 0.15 * vLow);
    vec3 c = mix(vec3(1.0), vColor, 0.35) * vec3(1.0 + 0.08 * (vScint - 1.0) * 4.0, 1.0, 1.0 - 0.08 * (vScint - 1.0) * 4.0);
    c = mix(c, c * vec3(1.0, 0.85, 0.65), 0.6 * vLow);
    gl_FragColor = vec4(c * a, a);
    return;
  }
  if (uStyle > 0.5) {
    // A bright core and a soft halo, pow(1 - d, k); fine cross spikes on the brightest
    float core = pow(max(0.0, 1.0 - r * 2.0), 10.0);
    // The halo grows with the star's brightness (vAlpha: the bright ones
    // a visible halo, the faint ones almost points)
    float halo = pow(max(0.0, 1.0 - r * 2.0), 1.6) * (0.35 + 0.7 * clamp(vAlpha, 0.0, 1.0));
    float spikes = vSpike * (exp(-abs(q.x) * 90.0) + exp(-abs(q.y) * 90.0)) * smoothstep(0.5, 0.0, r) * 0.35;
    a = (core + halo + spikes) * vAlpha * uFade;
  } else {
    float core = smoothstep(0.5, 0.05, r);
    a = core * vAlpha * uFade;
  }
  gl_FragColor = vec4(vColor * a, a);
}`;
const LINE_VERT = /* glsl */ `
void main() {
  vec4 clip = projectionMatrix * vec4(position, 1.0);
  clip.z = clip.w * 0.999995;
  gl_Position = clip;
}`;
const LINE_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uFade;
void main() { gl_FragColor = vec4(uColor * 0.45 * uFade, 0.45 * uFade); }`;

type Figures = { lines: [number, number][][] }[]; // constellations.json: also id, name and label point (core/sky-labels.ts SkyFigure)

export class GroundSkyLayer implements CustomLayerInterface {
  /** The Moon drawn as a disc among the stars (off: its light only, map/atmosphere.ts). */
  private moonDisc = true;
  setMoonDisc(on: boolean) { if (on !== this.moonDisc) { this.moonDisc = on; this.build(); } }
  /** The night stars from a theme (map/night-stars.ts) use the same layer under their own id. */
  readonly id: string;
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private points?: THREE.Points;
  private figures?: THREE.LineSegments;
  private catalogue: Catalogue | null = null;
  private figureData: Figures | null = null;
  private uniforms = { uPixelRatio: { value: 1 }, uFade: { value: 1 }, uBoost: { value: 1 }, uStyle: { value: 0 }, uTime: { value: 0 }, uTwinkle: { value: 0 } };
  /** The stars' glint (soft halo, spikes, twinkle on brightness) and their boost; off = the old points. */
  private glint = { on: false, boost: 1, twinkle: 0.15 };
  setGlint(on: boolean, boost: number, twinkle: number, realistic = false) { this.glint = { on, boost, twinkle }; this.uniforms.uStyle.value = realistic ? 2 : on ? 1 : 0; this.uniforms.uBoost.value = boost; this.uniforms.uTwinkle.value = on ? twinkle : 0; this.map?.triggerRepaint(); }
  private lineUniforms = { uColor: { value: new THREE.Color('#39a9ff') }, uFade: this.uniforms.uFade };
  private state = { when: new Date(), lng: 0, lat: 0, glow: null as number | null, figures: false };
  limit = 5.5;
  visible = 0;
  /** The names on this sky (core/sky-labels.ts), only in the ground-sky mode and only when the look asks. */
  private labelLook: SkyLabelsLook | null = null;
  private labelMesh?: THREE.Mesh;
  private labelUniforms = { uViewport: { value: new THREE.Vector2(1, 1) }, uLabelRatio: { value: 1 }, uFade: this.uniforms.uFade };
  labels: SkyLabel[] = [];

  constructor(accent: string, id = 'three:ground-sky') {
    this.id = id;
    this.lineUniforms.uColor.value.set(accent);
    void loadCatalogue(BASE).then((c) => { this.catalogue = c; this.build(); });
    void fetch(`${BASE}space/constellations.json`).then((r) => (r.ok ? r.json() : null)).then((d) => { this.figureData = d; this.build(); }).catch(() => { /* no figures */ });
  }

  /** The spot, the moment and its night light; rebuilds the sky. */
  setMoment(when: Date, lng: number, lat: number, glow: number | null) {
    this.state = { ...this.state, when, lng, lat, glow };
    this.build();
  }

  setFigures(on: boolean) {
    this.state.figures = on;
    if (this.figures) this.figures.visible = on;
    this.map?.triggerRepaint();
  }

  /** The names' look, or null for none; rebuilds the sky (the magnitude filter is the stars' too). */
  setLabels(look: SkyLabelsLook | null) {
    const next = look?.enabled ? look : null;
    if (JSON.stringify(next) === JSON.stringify(this.labelLook)) return;
    this.labelLook = next;
    this.build();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    this.build();
  }

  onRemove() {
    disposeScene(this.scene);
    releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  private build() {
    const { when, lng, lat, glow, figures } = this.state;
    if (!this.map) return;
        // Local metres around the spot: x east, y north, z up (Mercator y grows southward, hence the flip).
    localFrame([lng, lat], this.origin);
    const L = lst(when, lng);
    // Dome vectors are x east, y up, z south; local is x east, y north, z up.
    const local = (v: [number, number, number]) => [v[0] * R, -v[2] * R, v[1] * R];
    this.limit = limitingMagnitude(glow);
    // The magnitude filter only takes stars away from what the place's light lets through.
    const cap = this.labelLook && this.labelLook.starCap > 0 ? Math.min(this.limit, this.labelLook.starCap) : this.limit;
    const pos: number[] = [], alpha: number[] = [], size: number[] = [], color: number[] = [], phase: number[] = [], low: number[] = [], spike: number[] = [];
    const extra = (v: [number, number, number], m: number) => { phase.push(starPhase(v)); low.push(1 - Math.min(1, Math.max(0, altitudeOf(v) / 45))); spike.push(m < 2.5 ? 1 : 0); };
    const c = new THREE.Color();
    let n = 0;
    if (this.catalogue) {
      const cat = this.catalogue;
      for (let i = 0; i < cat.count; i++) {
        const v = horizon(cat.ra[i], cat.dec[i], L, lat);
        const vm = visibleMagnitude(cat.mag[i], altitudeOf(v));
        if (vm > cap + 0.4) continue;
        pos.push(...local(v));
        alpha.push(Math.max(0, Math.min(1, (cap + 0.4 - vm) / 1.6)));
        size.push(1.4 + Math.max(0, 3.8 - vm) * 1.25);
        extra(v, vm);
        const t = Math.max(0, Math.min(1, (cat.ci[i] + 0.3) / 1.8));
        c.setRGB(0.75 + 0.25 * t, 0.85, 1 - 0.4 * t);
        color.push(c.r, c.g, c.b);
        if (vm <= cap) n++;
      }
    }
    // The Moon and the planets above the horizon, as bright points (their labels are in the dome view).
    const m = moonEquatorial(when);
    const mv = horizon(m.ra, m.dec, L, lat);
    if (mv[1] > 0 && this.moonDisc) { pos.push(...local(mv)); alpha.push(1); size.push(26); color.push(1, 0.97, 0.9); phase.push(0); low.push(0); spike.push(0); }
    for (const id of PLANETS) {
      const q = equatorial(id, when);
      const v = horizon(q.ra, q.dec, L, lat);
      if (v[1] <= 0) continue;
      c.set(LOOK[id].color);
      pos.push(...local(v)); alpha.push(1); size.push(LOOK[id].size * 1.6); color.push(c.r, c.g, c.b); phase.push(starPhase(v)); low.push(0); spike.push(0);
    }
    this.visible = n;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aAlpha', new THREE.Float32BufferAttribute(alpha, 1));
    g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
    g.setAttribute('aColor', new THREE.Float32BufferAttribute(color, 3));
    g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
    g.setAttribute('aLow', new THREE.Float32BufferAttribute(low, 1));
    g.setAttribute('aSpike', new THREE.Float32BufferAttribute(spike, 1));
    if (this.points) { this.points.geometry.dispose(); this.points.geometry = g; }
    else {
      this.points = new THREE.Points(g, new THREE.ShaderMaterial({
        vertexShader: POINT_VERT, fragmentShader: POINT_FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false, depthTest: true,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      }));
      this.points.frustumCulled = false;
      this.scene.add(this.points);
    }
    // The constellation figures, between the same real stars.
    if (this.figureData) {
      const seg: number[] = [];
      for (const k of this.figureData) {
        for (const line of k.lines) {
          for (let i = 0; i < line.length - 1; i++) {
            const a = horizon(line[i][0], line[i][1], L, lat), b = horizon(line[i + 1][0], line[i + 1][1], L, lat);
            if (a[1] < -0.02 && b[1] < -0.02) continue;
            seg.push(...local(a), ...local(b));
          }
        }
      }
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
      if (this.figures) { this.figures.geometry.dispose(); this.figures.geometry = lg; }
      else {
        this.figures = new THREE.LineSegments(lg, new THREE.ShaderMaterial({ vertexShader: LINE_VERT, fragmentShader: LINE_FRAG, uniforms: this.lineUniforms, transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending }));
        this.figures.frustumCulled = false;
        this.scene.add(this.figures);
      }
      this.figures.visible = figures;
    }
    // The names, a function of the moment and the look alone.
    if (this.labelMesh) { this.scene.remove(this.labelMesh); disposeLabelMesh(this.labelMesh); this.labelMesh = undefined; }
    this.labels = this.labelLook ? skyLabelsFor(this.catalogue, this.figureData as SkyFigure[] | null, { when, lng, lat, glow }, this.labelLook) : [];
    const mesh = skyLabelMesh(this.labels, local, this.labelUniforms);
    if (mesh) { this.labelMesh = mesh; this.scene.add(mesh); }
    this.map.triggerRepaint();
  }

  /** The dusk's share of the stars, 0..1, or null for the
   *  ground-sky mode (the camera's tilt alone decides). In dusk mode the stars show from a tilt of 45 degrees up. */
  private dusk: number | null = null;
  setDusk(share: number | null) { if (share === this.dusk) return; this.dusk = share; this.map?.triggerRepaint(); }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.points) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return; // Mercator only
    // The stars come out as the camera looks up: none at a map's usual tilt, all from just below the horizon.
    const pitch = this.map?.getPitch() ?? 0;
    this.uniforms.uFade.value = this.dusk === null ? Math.max(0, Math.min(1, (pitch - 70) / 15)) : this.dusk * Math.max(0, Math.min(1, (pitch - 45) / 20));
    if (this.uniforms.uFade.value <= 0) return;
    this.uniforms.uPixelRatio.value = window.devicePixelRatio || 1;
    // The glint's twinkle on the clip's clock; still under reduced motion
    if ((this.glint.on || this.uniforms.uStyle.value > 1.5) && this.glint.twinkle > 0 && !prefersReducedMotion()) { this.uniforms.uTime.value = animSeconds(); nextFrame(this.map); } else this.uniforms.uTime.value = 0;
    if (this.labelMesh) {
      // The names keep their CSS size: the drawing buffer's pixels per CSS pixel (the export's canvas has its own).
      const canvas = this.map?.getCanvas();
      // The night stars show their names too when the step asks (fx.skyLabels, map/night-stars.ts)
      this.labelMesh.visible = this.dusk === null || this.labelLook !== null;
      this.labelUniforms.uViewport.value.set(_gl.drawingBufferWidth, _gl.drawingBufferHeight);
      this.labelUniforms.uLabelRatio.value = canvas && canvas.clientWidth > 0 ? canvas.width / canvas.clientWidth : window.devicePixelRatio || 1;
    }
    gpuTime(this.renderer.getContext(), this.id, () => drawLayer(this.renderer!, this.scene, this.camera, args, this.origin)); // &perf=1 (three/gpu-timer.ts)
  }
}
