// Flags in the real wind in the map's WebGL context: a pole and a cloth on every flagpole of the place's
// flagpoles.geojson, one instanced mesh each; the cloth's ripple is in the vertex shader on the animation clock (live
// and in a clip, the same), turned downwind, standing out with the wind's speed, hanging without it.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds, exporting } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { downwind, flutter, type FlagsLook } from '../core/flags';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

// The cloth: x from the pole (0) to the free end (1), z up; it ripples more towards the free end, and droops when the
// wind is low (the free end falls, the cloth shortens along the pole).
const VERT = /* glsl */ `
attribute float aPhase;
uniform float uTime;
uniform float uStand;
uniform float uRipple;
uniform float uSpeed;
varying float vShade;
void main() {
  vec3 p = position;
  float u = p.x;
  float wave = sin(u * 9.0 - uTime * uSpeed * 6.2832 + aPhase) * uRipple * u;
  float hang = 1.0 - uStand;
  vec3 q = vec3(u * (1.0 - 0.75 * hang), wave * 0.35, p.z - hang * u * 0.9);
  vShade = 0.75 + 0.25 * cos(u * 9.0 - uTime * uSpeed * 6.2832 + aPhase);
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(q, 1.0);
}`;
const FRAG = /* glsl */ `
uniform vec3 uColor;
varying float vShade;
void main() { gl_FragColor = vec4(uColor * vShade, 1.0); }`;

export interface FlagPole { lng: number; lat: number; h: number | null }

export class FlagsLayer implements CustomLayerInterface {
  readonly id = 'three:flags';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private poles?: THREE.InstancedMesh;
  private cloths?: THREE.InstancedMesh;
  private uniforms = { uTime: { value: 0 }, uStand: { value: 0 }, uRipple: { value: 0 }, uSpeed: { value: 0 }, uColor: { value: new THREE.Color('#d6453d') } };
  private clothMat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, side: THREE.DoubleSide });
  private poleMat = new THREE.MeshBasicMaterial({ color: '#8a8f98' });
  private list: FlagPole[];
  private look: FlagsLook;
  private color: string;
  private angle = 0;

  constructor(list: FlagPole[], look: FlagsLook, color: string) { this.list = list; this.look = look; this.color = color; }

  /** The wind at the clock's hour (km/h, from degrees; null = no data: the cloths hang). */
  setWind(wind: { kmh: number; from: number } | null) {
    const f = flutter(wind?.kmh ?? null);
    this.uniforms.uStand.value = f.stand; this.uniforms.uRipple.value = f.ripple; this.uniforms.uSpeed.value = f.speed;
    const a = wind ? downwind(wind.from) : 0;
    if (a !== this.angle) { this.angle = a; this.build(); }
    this.map?.triggerRepaint();
  }

  setLook(look: FlagsLook, color: string) {
    const again = look.size !== this.look.size || look.pole !== this.look.pole;
    this.look = look; this.color = color;
    this.uniforms.uColor.value.set(color);
    if (again) this.build();
    this.map?.triggerRepaint();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    this.uniforms.uColor.value.set(this.color);
    this.build();
  }

  onRemove() {
    for (const m of [this.poles, this.cloths]) m?.geometry.dispose();
    this.clothMat.dispose(); this.poleMat.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  private build() {
    const m = this.map;
    if (!m || !this.list.length) return;
    for (const x of [this.poles, this.cloths]) if (x) { this.scene.remove(x); x.geometry.dispose(); }
    const first = this.list[0];
    const toLocal = localFrame({ lng: first.lng, lat: first.lat }, this.origin);
    const s = this.look.size, n = this.list.length;
    const clothW = 1.5 * s, clothH = 1.0 * s;
    const poleGeom = new THREE.CylinderGeometry(0.06 * s, 0.08 * s, 1, 6).rotateX(Math.PI / 2).translate(0, 0, 0.5);
    const clothGeom = new THREE.PlaneGeometry(1, 1, 16, 4).rotateX(Math.PI / 2).translate(0.5, 0, -0.5);
    const phase = new Float32Array(n);
    this.poles = new THREE.InstancedMesh(poleGeom, this.poleMat, n);
    this.cloths = new THREE.InstancedMesh(clothGeom, this.clothMat, n);
    const mtx = new THREE.Matrix4();
    this.list.forEach((p, i) => {
      const [x, y] = toLocal(p.lng, p.lat);
      const ground = m.queryTerrainElevation?.([p.lng, p.lat]) ?? 0;
      const h = p.h ?? this.look.pole;
      this.poles!.setMatrixAt(i, mtx.makeTranslation(x, y, ground).multiply(new THREE.Matrix4().makeScale(1, 1, h)));
      this.cloths!.setMatrixAt(i, mtx.makeTranslation(x, y, ground + h).multiply(new THREE.Matrix4().makeRotationZ(this.angle)).multiply(new THREE.Matrix4().makeScale(clothW, clothW, clothH)));
      phase[i] = (i * 2.399) % 6.283;
    });
    clothGeom.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
    for (const x of [this.poles, this.cloths]) { x.frustumCulled = false; x.instanceMatrix.needsUpdate = true; this.scene.add(x); }
    m.triggerRepaint();
  }

  // With reduced motion the layer stands still (and lets the map go idle); an export still animates.
  private still = prefersReducedMotion();
  private frozen() { return this.still && !exporting(); }
  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.cloths || !this.map || this.map.getZoom() < 14) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    this.uniforms.uTime.value = this.frozen() ? 0 : animSeconds();
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
    if (this.uniforms.uSpeed.value > 0 && !this.frozen()) this.map.triggerRepaint();
  }
}
