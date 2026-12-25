// Smoke in the real wind in the map's WebGL context: a few puffs over every chimney of the place's chimneys.geojson,
// all on the GPU (after the steam of slop-newyork, MIT): each puff's age is fract(phase + time / life), its place,
// size and opacity follow puffAt (the same numbers here in GLSL), drawn as soft round points sized in metres. No
// texture; one draw.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds, exporting } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { downwind } from '../core/flags';
import type { ChimneysLook } from '../core/chimneys';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

const VERT = /* glsl */ `
attribute float aPhase;
uniform float uTime;
uniform float uLife;
uniform float uMs;        // wind, m/s
uniform vec2 uDown;       // the way the wind blows to, local frame
uniform vec2 uViewport;
varying float vAlpha;
void main() {
  float a = fract(aPhase + uTime / uLife);
  float rise = 14.0 * (1.0 - exp(-3.0 * a)) / (1.0 + uMs * 0.15);
  float drift = uMs * uLife * a * 0.8;
  float size = 2.0 + 10.0 * a;
  // A little spread across the wind, by puff, so the plume is not a single line.
  float side = (fract(aPhase * 7.31) - 0.5) * size * 0.6;
  vec3 p = position + vec3(uDown * drift + vec2(-uDown.y, uDown.x) * side, rise);
  vAlpha = min(1.0, a * 8.0) * (1.0 - a) * (1.0 - a);
  vec4 c = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  vec4 t = projectionMatrix * modelViewMatrix * vec4(p + vec3(0.0, 0.0, size), 1.0);
  float px = c.w > 0.0 && t.w > 0.0 ? length((t.xy / t.w - c.xy / c.w) * 0.5 * uViewport) : 0.0;
  gl_PointSize = clamp(px, 1.0, 256.0);
  gl_Position = c;
}`;
const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
varying float vAlpha;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = uOpacity * vAlpha * (1.0 - smoothstep(0.3, 1.0, r));
  if (a < 0.004) discard;
  gl_FragColor = vec4(uColor, a);
  #include <colorspace_fragment>
}`;

export interface Chimney { lng: number; lat: number; h: number | null }

export class SmokeLayer implements CustomLayerInterface {
  readonly id = 'three:smoke';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private points?: THREE.Points;
  private uniforms = { uTime: { value: 0 }, uLife: { value: 9 }, uMs: { value: 0 }, uDown: { value: new THREE.Vector2(1, 0) }, uViewport: { value: new THREE.Vector2(1, 1) }, uColor: { value: new THREE.Color('#d9d4cc') }, uOpacity: { value: 0.55 } };
  private material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false });
  private list: Chimney[];
  private look: ChimneysLook;

  constructor(list: Chimney[], look: ChimneysLook) { this.list = list; this.look = look; this.apply(); }

  /** The wind at the clock's hour (km/h, from degrees; null = still air: the smoke rises straight). */
  setWind(wind: { kmh: number; from: number } | null) {
    this.uniforms.uMs.value = Math.max(0, wind?.kmh ?? 0) / 3.6;
    const a = wind ? downwind(wind.from) : 0;
    this.uniforms.uDown.value.set(Math.cos(a), Math.sin(a));
    this.map?.triggerRepaint();
  }

  setLook(look: ChimneysLook) {
    const again = look.puffs !== this.look.puffs || look.height !== this.look.height;
    this.look = look; this.apply();
    if (again) this.build();
    this.map?.triggerRepaint();
  }

  private apply() { this.uniforms.uLife.value = Math.max(1, this.look.life); this.uniforms.uColor.value.set(this.look.color || '#d9d4cc'); }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    this.build();
  }

  onRemove() { this.points?.geometry.dispose(); this.material.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  private build() {
    const m = this.map;
    if (!m || !this.list.length) return;
    if (this.points) { this.scene.remove(this.points); this.points.geometry.dispose(); }
    const first = this.list[0];
    const toLocal = localFrame({ lng: first.lng, lat: first.lat }, this.origin);
    const per = Math.max(1, Math.round(this.look.puffs)), n = this.list.length * per;
    const pos = new Float32Array(n * 3), phase = new Float32Array(n);
    this.list.forEach((c, i) => {
      const [x, y] = toLocal(c.lng, c.lat);
      const top = (m.queryTerrainElevation?.([c.lng, c.lat]) ?? 0) + (c.h ?? this.look.height);
      const seed = (i * 0.618034) % 1;
      for (let k = 0; k < per; k++) { const j = i * per + k; pos.set([x, y, top], j * 3); phase[j] = (seed + k / per) % 1; }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    this.points = new THREE.Points(g, this.material);
    this.points.frustumCulled = false;
    this.scene.add(this.points);
    m.triggerRepaint();
  }

  // With reduced motion the layer stands still (and lets the map go idle); an export still animates.
  private still = prefersReducedMotion();
  private frozen() { return this.still && !exporting(); }
  render(gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.points || !this.map || this.map.getZoom() < 14) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    this.uniforms.uTime.value = this.frozen() ? 0 : animSeconds();
    this.uniforms.uViewport.value.set(gl.drawingBufferWidth, gl.drawingBufferHeight);
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
    if (!this.frozen()) this.map.triggerRepaint();
  }
}
