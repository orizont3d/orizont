// The pools of the mapped lamps (fx/light-map.ts) as one instanced quad per lamp on the ground, one draw
// call, blended with MAX over what the map drew (depth-tested, so a building hides the pool behind it). Still: no time.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { drawLayer, localFrame } from '../three/layer-camera';
import { mapRenderer, releaseMapRenderer } from '../three/renderers';
import { lampColour, type LampLight } from '../core/street-lamps';
import type { LightMapLook } from './light-map';

export interface MapLamp { lng: number; lat: number; light: LampLight }

const VERT = /* glsl */ `attribute vec3 aColor; varying vec2 vC; varying vec3 vCol;
void main() { vC = position.xy; vCol = aColor; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`;
const FRAG = /* glsl */ `uniform float uGain; uniform float uNight; varying vec2 vC; varying vec3 vCol;
void main() { float r2 = dot(vC, vC); if (r2 > 1.0) discard; float k = uGain * uNight * exp(-4.0 * r2); if (k < 0.004) discard; gl_FragColor = vec4(vCol * k, 1.0); }`;

export class LightMapLayer implements CustomLayerInterface {
  readonly id = 'look:light-map';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private uniforms = { uGain: { value: 0.55 }, uNight: { value: 1 } };
  private material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false, depthTest: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  private mesh?: THREE.InstancedMesh;
  private lamps: MapLamp[];
  private look: LightMapLook;
  private fallback: string;
  private lastKey = '';
  /** Draw calls this layer adds per frame (1 while it has lamps in reach). */
  drawCalls = 0;

  constructor(lamps: MapLamp[], look: LightMapLook, fallback: string) { this.lamps = lamps; this.look = look; this.fallback = fallback; }

  setLook(look: LightMapLook, fallback: string, night: number) {
    const rebuild = look.radius !== this.look.radius || fallback !== this.fallback;
    this.look = look; this.fallback = fallback;
    this.uniforms.uGain.value = look.gain; this.uniforms.uNight.value = night;
    if (rebuild) { this.lastKey = ''; this.build(); }
    this.map?.triggerRepaint();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) { this.map = map; this.renderer = mapRenderer(map, gl); map.on('idle', this.build); this.build(); }
  onRemove() { this.map?.off('idle', this.build); this.mesh?.geometry.dispose(); this.material.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  private build = () => {
    const m = this.map;
    if (!m) return;
    const c = m.getCenter();
    // Rebuilt when the view moved a few hundred metres or the terrain came in (the ground's height under each pool).
    const key = `${c.lng.toFixed(3)},${c.lat.toFixed(3)},${m.getTerrain() ? 't' : 'f'}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    const toLocal = localFrame(c, this.origin);
    const near = this.lamps.filter((l) => Math.abs(l.lng - c.lng) < 0.06 && Math.abs(l.lat - c.lat) < 0.04).slice(0, 20000);
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh = undefined; }
    this.drawCalls = 0;
    if (!near.length) return;
    const geo = new THREE.PlaneGeometry(2, 2);
    const colours = new Float32Array(near.length * 3);
    const mesh = new THREE.InstancedMesh(geo, this.material, near.length);
    const r = this.look.radius;
    near.forEach((l, i) => {
      const [x, y] = toLocal(l.lng, l.lat);
      const g = (m.queryTerrainElevation?.([l.lng, l.lat]) ?? 0) + 0.3;
      mesh.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, y, g), new THREE.Quaternion(), new THREE.Vector3(r, r, 1)));
      const col = new THREE.Color(lampColour(l.light, this.fallback));
      colours.set([col.r, col.g, col.b], i * 3);
    });
    geo.setAttribute('aColor', new THREE.InstancedBufferAttribute(colours, 3));
    mesh.frustumCulled = false;
    this.mesh = mesh;
    this.scene.add(mesh);
    this.drawCalls = 1;
    m.triggerRepaint();
  };

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.mesh || this.uniforms.uNight.value < 0.02) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
