// The city that pulses with its sound (core/sound-city.ts) in the map's WebGL context: one instanced box per 25 m
// cell with a building, standing on its roof (on the terrain where the map has one), as tall as the cell's estimated
// level at the clock's hour and in the sea of sound's colours. The levels are recomputed on the CPU only when the hour
// changes; the optional beat runs in the vertex shader on the export clock (animSeconds), so a frame is a function of
// its time. Reduced motion: no beat (the hour still sets the caps, as it sets every layer).
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds, exporting } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import type { NoiseGrid } from '../core/noise-volume';
import { beatDepth, capsAt, cellPhase, gridLocal, soundCityCells, type SoundCityLook } from '../core/sound-city';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

const VERT = /* glsl */ `
attribute vec2 aXY;
attribute float aBase;
attribute float aRise;
attribute float aPhase;
attribute float aDepth;
attribute vec3 aColor;
uniform float uSize;
uniform float uTime;
uniform float uBeat;
uniform float uHz;
varying vec3 vColor;
varying float vShade;
void main() {
  float k = 1.0 + uBeat * aDepth * sin(6.28318530718 * (uHz * uTime + aPhase));
  float h = max(0.0, aRise * k);
  vec3 p = vec3(aXY + position.xy * uSize, aBase + position.z * h);
  vColor = aColor;
  vShade = normal.z > 0.5 ? 1.0 : (abs(normal.x) > 0.5 ? 0.78 : 0.66);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const FRAG = /* glsl */ `
uniform float uOpacity;
varying vec3 vColor;
varying float vShade;
void main() { gl_FragColor = vec4(vColor * vShade, uOpacity); }`;

export class SoundCityLayer implements CustomLayerInterface {
  readonly id: string;
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private mesh?: THREE.Mesh;
  private geom?: THREE.InstancedBufferGeometry;
  private cells: number[] = [];
  private builtAt: [number, number] | null = null;
  private hour = Number.NaN;
  private uniforms = { uSize: { value: 19.5 }, uTime: { value: 0 }, uBeat: { value: 0 }, uHz: { value: 0.5 }, uOpacity: { value: 0.88 } };
  private material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthWrite: true });
  private still = prefersReducedMotion();
  private onMove = () => this.maybeRebuild();

  private grid: NoiseGrid;
  private look: SoundCityLook;
  private hourOf: () => number;

  constructor(grid: NoiseGrid, look: SoundCityLook, hourOf: () => number, id = 'three:sound-city') { this.grid = grid; this.look = look; this.hourOf = hourOf; this.id = id; }

  setLook(look: SoundCityLook) {
    const again = look.radius !== this.look.radius || look.ground !== this.look.ground || look.footprint !== this.look.footprint;
    this.look = look; this.hour = Number.NaN;
    if (again) this.build(); else this.map?.triggerRepaint();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    map.on('moveend', this.onMove);
    this.build();
  }

  onRemove() {
    this.map?.off('moveend', this.onMove);
    this.geom?.dispose(); this.material.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; this.map = undefined;
  }

  /** A new set of cells when the view moved by more than a third of the radius, or on terrain (the feet follow it). */
  private maybeRebuild() {
    const m = this.map;
    if (!m || !this.builtAt) { this.build(); return; }
    const c = m.getCenter(), [x, y] = gridLocal(this.grid, c.lng, c.lat);
    if (Math.hypot(x - this.builtAt[0], y - this.builtAt[1]) > this.look.radius / 3 || m.getTerrain()) this.build();
  }

  private build() {
    const m = this.map, g = this.grid;
    if (!m) return;
    if (this.mesh) { this.scene.remove(this.mesh); this.geom?.dispose(); this.mesh = undefined; }
    const c = m.getCenter();
    const [cx, cy] = gridLocal(g, c.lng, c.lat);
    this.builtAt = [cx, cy];
    this.cells = soundCityCells(g, this.look, cx, cy);
    this.hour = Number.NaN;
    if (!this.cells.length) { m.triggerRepaint(); return; }
    const toLocal = localFrame(c, this.origin);
    const n = this.cells.length;
    const xy = new Float32Array(n * 2), base = new Float32Array(n), phase = new Float32Array(n);
    this.cells.forEach((k, idx) => {
      const lng = g.origin[0] + ((g.i[k] + 0.5) * g.cell) / g.kx, lat = g.origin[1] + ((g.j[k] + 0.5) * g.cell) / g.ky;
      const [x, y] = toLocal(lng, lat);
      xy[idx * 2] = x; xy[idx * 2 + 1] = y;
      base[idx] = (m.queryTerrainElevation?.([lng, lat]) ?? 0) + Math.max(0, g.roof[k]);
      phase[idx] = cellPhase(g.i[k], g.j[k]);
    });
    const box = new THREE.BoxGeometry(1, 1, 1);
    box.translate(0, 0, 0.5);
    const geom = new THREE.InstancedBufferGeometry();
    geom.index = box.index;
    geom.setAttribute('position', box.getAttribute('position'));
    geom.setAttribute('normal', box.getAttribute('normal'));
    geom.setAttribute('aXY', new THREE.InstancedBufferAttribute(xy, 2));
    geom.setAttribute('aBase', new THREE.InstancedBufferAttribute(base, 1));
    geom.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
    geom.setAttribute('aRise', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
    geom.setAttribute('aDepth', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
    geom.setAttribute('aColor', new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3));
    geom.instanceCount = n;
    this.geom = geom;
    this.mesh = new THREE.Mesh(geom, this.material);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    m.triggerRepaint();
  }

  /** The caps at the clock's hour (CPU, only when the hour changed). */
  private levels(hour: number) {
    if (!this.geom || hour === this.hour) return;
    this.hour = hour;
    const { db, rise, rgb } = capsAt(this.grid, this.cells, hour, this.look);
    const depth = this.geom.getAttribute('aDepth') as THREE.InstancedBufferAttribute;
    (depth.array as Float32Array).set(db.map((d) => beatDepth(d, this.look.floorDb)));
    const r = this.geom.getAttribute('aRise') as THREE.InstancedBufferAttribute, col = this.geom.getAttribute('aColor') as THREE.InstancedBufferAttribute;
    (r.array as Float32Array).set(rise); (col.array as Float32Array).set(rgb);
    depth.needsUpdate = true; r.needsUpdate = true; col.needsUpdate = true;
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const m = this.map;
    if (!this.renderer || !this.mesh || !m || m.getZoom() < this.look.minZoom) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    this.levels(this.hourOf());
    const beating = this.look.beat > 0 && (!this.still || exporting());
    this.uniforms.uSize.value = this.grid.cell * this.look.footprint;
    this.uniforms.uBeat.value = beating ? this.look.beat : 0;
    this.uniforms.uHz.value = this.look.beatHz;
    this.uniforms.uTime.value = beating ? animSeconds() : 0;
    this.uniforms.uOpacity.value = this.look.opacity;
    this.material.transparent = this.look.opacity < 1;
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
    if (beating) m.triggerRepaint();
  }
}
