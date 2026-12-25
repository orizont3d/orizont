// #71 / #153: the lamps' bokeh (fx/bokeh.ts). One instanced quad per lamp in reach, one draw call: the vertex shader
// projects the lamp with the map's matrix, sizes the quad by its circle of confusion against the focus (the view
// centre's depth) and the fragment draws a soft hexagon with a rim, added over everything (a lens effect, no depth).
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { localFrame, setLayerCamera } from '../three/layer-camera';
import { mapRenderer, releaseMapRenderer } from '../three/renderers';
import { lampColour, type LampLight } from '../core/street-lamps';
import type { BokehLook } from './bokeh';

export interface BokehLamp { lng: number; lat: number; light: LampLight; h: number }

const VERT = /* glsl */ `attribute vec3 aColor; uniform float uFocusW; uniform float uAperture; uniform float uMax; uniform float uMinPx; uniform vec2 uView;
varying vec2 vC; varying vec3 vCol; varying float vOn;
void main() {
  vec4 c = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float d = min(uMax, uAperture * abs(1.0 - uFocusW / max(c.w, 1e-6))) * uView.y;
  vOn = (c.w > 0.0 && d >= uMinPx) ? 1.0 : 0.0;
  vC = position.xy; vCol = aColor;
  // The quad's corners in pixels around the projected centre (half the diameter), back to clip space.
  vec2 px = position.xy * 0.5 * d;
  gl_Position = vec4(c.xy + px / (0.5 * uView) * c.w, 0.0, c.w);
}`;
const FRAG = /* glsl */ `uniform float uGain; uniform float uNight; uniform float uBlades; varying vec2 vC; varying vec3 vCol; varying float vOn;
void main() {
  if (vOn < 0.5) discard;
  float h = uBlades > 0.5 ? max(abs(vC.x) * 0.8660254 + abs(vC.y) * 0.5, abs(vC.y)) : length(vC);
  if (h > 1.0) discard;
  float body = 1.0 - smoothstep(0.86, 1.0, h);
  float rim = smoothstep(0.7, 0.93, h) * (1.0 - smoothstep(0.93, 1.0, h));
  float a = (0.55 * body + 0.6 * rim) * uGain * uNight;
  gl_FragColor = vec4(vCol * a, 0.0);
}`;

export class BokehLayer implements CustomLayerInterface {
  readonly id = 'look:bokeh';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private uniforms = { uFocusW: { value: 1 }, uAperture: { value: 0.06 }, uMax: { value: 0.09 }, uMinPx: { value: 6 }, uView: { value: new THREE.Vector2(1, 1) }, uGain: { value: 0.35 }, uNight: { value: 1 }, uBlades: { value: 6 } };
  private material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  private mesh?: THREE.InstancedMesh;
  private lamps: BokehLamp[];
  private fallback: string;
  private lastKey = '';
  private v = new THREE.Vector4();
  private toLocal?: (lng: number, lat: number) => [number, number];
  drawCalls = 0;

  constructor(lamps: BokehLamp[], fallback: string) { this.lamps = lamps; this.fallback = fallback; }

  setLook(look: BokehLook, night: number) {
    const u = this.uniforms;
    u.uAperture.value = look.aperture; u.uMax.value = look.max; u.uMinPx.value = look.minPx; u.uGain.value = look.gain; u.uBlades.value = look.blades; u.uNight.value = night;
    this.map?.triggerRepaint();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) { this.map = map; this.renderer = mapRenderer(map, gl); map.on('idle', this.build); this.build(); }
  onRemove() { this.map?.off('idle', this.build); this.mesh?.geometry.dispose(); this.material.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  private build = () => {
    const m = this.map;
    if (!m) return;
    const c = m.getCenter();
    const key = `${c.lng.toFixed(3)},${c.lat.toFixed(3)},${m.getTerrain() ? 't' : 'f'}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    const toLocal = localFrame(c, this.origin);
    this.toLocal = toLocal;
    const near = this.lamps.filter((l) => Math.abs(l.lng - c.lng) < 0.03 && Math.abs(l.lat - c.lat) < 0.02).slice(0, 4000);
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh = undefined; }
    this.drawCalls = 0;
    if (!near.length) return;
    const geo = new THREE.PlaneGeometry(2, 2);
    const colours = new Float32Array(near.length * 3);
    const mesh = new THREE.InstancedMesh(geo, this.material, near.length);
    near.forEach((l, i) => {
      const [x, y] = toLocal(l.lng, l.lat);
      const g = (m.queryTerrainElevation?.([l.lng, l.lat]) ?? 0) + l.h;
      mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, y, g));
      const col = new THREE.Color(lampColour(l.light, this.fallback));
      colours.set([col.r, col.g, col.b], i * 3);
    });
    geo.setAttribute('aColor', new THREE.InstancedBufferAttribute(colours, 3));
    mesh.frustumCulled = false;
    this.mesh = mesh; this.scene.add(mesh); this.drawCalls = 1;
    m.triggerRepaint();
  };

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const m = this.map, r = this.renderer;
    if (!m || !r || !this.mesh || !this.toLocal || this.uniforms.uNight.value < 0.02) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    const vp = setLayerCamera(this.camera, args, this.origin);
    // The focus: the depth of the view's centre on the ground (local origin = the centre the lamps were placed around).
    const c = m.getCenter();
    const [x, y] = this.toLocal(c.lng, c.lat);
    this.v.set(x, y, m.queryTerrainElevation?.(c) ?? 0, 1).applyMatrix4(vp);
    this.uniforms.uFocusW.value = Math.max(1e-6, this.v.w);
    const cv = m.getCanvas();
    this.uniforms.uView.value.set(cv.width, cv.height);
    r.resetState();
    r.render(this.scene, this.camera);
  }
}
