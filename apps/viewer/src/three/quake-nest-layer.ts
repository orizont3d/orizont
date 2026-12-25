// The Vrancea nest as an X-ray of the globe (after the original globe's see-through planets): a dark veil over the
// near hemisphere, then the earthquakes as soft points at their real depth under the surface, sized by magnitude,
// warm when shallow and cool when deep, the strongest three on a stalk up to the surface. Drawn only while the map is
// a globe (MapLibre's globe matrix projects points inside the sphere as it does the surface); the points keep no depth,
// so they show through the map, and the far hemisphere's are hidden by the camera's side.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { nestGeometry, type QuakeRow } from '../core/vrancea';
import { cameraFromMatrix, toUnitSphere } from './globe-math';
import { mapRenderer, releaseMapRenderer, withSettings } from './renderers';

export interface XrayLook { enabled: boolean; veil: number; depthScale: number; size: number; shallow: string; deep: string }

const VEIL_FRAG = /* glsl */ `
uniform float uVeil; uniform vec3 uCamera; varying vec3 vNormal;
void main() {
  float facing = smoothstep(-0.05, 0.25, dot(normalize(vNormal), normalize(uCamera)));
  gl_FragColor = vec4(0.01, 0.02, 0.05, uVeil * facing);
}`;
const POINT_VERT = /* glsl */ `
attribute float aMag; attribute float aDepth;
uniform float uPixelRatio; uniform float uSize; uniform vec3 uCamera; uniform vec3 uShallow; uniform vec3 uDeep;
varying vec3 vColor; varying float vAlpha;
void main() {
  gl_Position = projectionMatrix * vec4(position, 1.0);
  // Hidden on the far side (the camera is outside the sphere; the surface point above the quake faces it or not).
  float facing = dot(normalize(position), normalize(uCamera));
  vAlpha = smoothstep(-0.02, 0.2, facing);
  vColor = mix(uShallow, uDeep, clamp((aDepth - 60.0) / 140.0, 0.0, 1.0));
  // The size follows the magnitude (energy-like, M4 small, M7.5 wide) and the globe's size on screen.
  float px = uSize * pow(1.9, aMag - 4.0) * uPixelRatio;
  gl_PointSize = clamp(px * gl_Position.w / gl_Position.w, 1.5 * uPixelRatio, 64.0 * uPixelRatio);
}`;
const POINT_FRAG = /* glsl */ `
varying vec3 vColor; varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = (1.0 - smoothstep(0.35, 1.0, d)) * 0.85 + (1.0 - smoothstep(0.0, 0.3, d)) * 0.5;
  gl_FragColor = vec4(vColor * a, a * vAlpha);
}`;

export class QuakeNestLayer implements CustomLayerInterface {
  readonly id = 'three:quake-nest';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private inverse = new THREE.Matrix4();
  private uCamera = { value: new THREE.Vector3(0, 0, 3) };
  private veil: THREE.Mesh;
  private points?: THREE.Points;
  private stalks?: THREE.LineSegments;
  private look: XrayLook;
  private events: QuakeRow[];
  private pixelRatio = { value: 1 };

  constructor(look: XrayLook, events: QuakeRow[]) {
    this.look = look; this.events = events;
    this.veil = new THREE.Mesh(new THREE.SphereGeometry(1.0008, 96, 64), new THREE.ShaderMaterial({
      vertexShader: 'varying vec3 vNormal; void main() { vNormal = position; gl_Position = projectionMatrix * vec4(position, 1.0); }',
      fragmentShader: VEIL_FRAG, uniforms: { uVeil: { value: look.veil }, uCamera: this.uCamera }, transparent: true, depthTest: false, depthWrite: false, side: THREE.FrontSide,
    }));
    this.veil.renderOrder = 0;
    this.scene.add(this.veil);
    this.build();
  }

  setLook(look: XrayLook) { this.look = look; (this.veil.material as THREE.ShaderMaterial).uniforms.uVeil.value = look.veil; this.build(); this.map?.triggerRepaint(); }

  private build() {
    for (const x of [this.points, this.stalks]) if (x) { this.scene.remove(x); x.geometry.dispose(); (x.material as THREE.Material).dispose(); }
    const { positions, mags, depths } = nestGeometry(this.events, this.look.depthScale);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('aMag', new THREE.BufferAttribute(mags, 1));
    g.setAttribute('aDepth', new THREE.BufferAttribute(depths, 1));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      vertexShader: POINT_VERT, fragmentShader: POINT_FRAG, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uPixelRatio: this.pixelRatio, uSize: { value: this.look.size }, uCamera: this.uCamera, uShallow: { value: new THREE.Color(this.look.shallow) }, uDeep: { value: new THREE.Color(this.look.deep) } },
    }));
    this.points.frustumCulled = false; this.points.renderOrder = 2;
    // The strongest three on a stalk to the surface, so the depth reads as depth.
    const top = [...this.events].sort((a, b) => b[3] - a[3]).slice(0, 3);
    const seg = new Float32Array(top.length * 6);
    top.forEach(([lng, lat, depth], i) => {
      const [x, y, z] = toUnitSphere(lng, lat); const r = 1 - (depth * this.look.depthScale) / 6371;
      seg.set([x * r, y * r, z * r, x * 1.001, y * 1.001, z * 1.001], i * 6);
    });
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(seg, 3));
    this.stalks = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ color: this.look.shallow, transparent: true, opacity: 0.55, depthTest: false, depthWrite: false }));
    this.stalks.frustumCulled = false; this.stalks.renderOrder = 1;
    this.scene.add(this.stalks, this.points);
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) { this.map = map; this.renderer = mapRenderer(map, gl); }
  onRemove() { for (const x of [this.points, this.stalks, this.veil]) if (x) { x.geometry.dispose(); (x.material as THREE.Material).dispose(); } releaseMapRenderer(this.renderer); this.renderer = undefined; }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const data = args.defaultProjectionData;
    if (!this.renderer || data.projectionTransition <= 0.01) return;
    this.camera.projectionMatrix.fromArray(Array.from(data.mainMatrix as unknown as ArrayLike<number>));
    this.inverse.copy(this.camera.projectionMatrix).invert();
    this.camera.projectionMatrixInverse.copy(this.inverse);
    this.uCamera.value.fromArray(cameraFromMatrix(this.inverse.elements));
    this.pixelRatio.value = this.map?.getPixelRatio() ?? 1;
    this.renderer.resetState();
    const r = this.renderer;
    withSettings(r, { sortObjects: true }, () => r.render(this.scene, this.camera));
  }
}
