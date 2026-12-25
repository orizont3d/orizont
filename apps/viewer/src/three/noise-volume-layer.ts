// The sea of sound as columns: one translucent column per 25 m cell of the noise grid, standing on the ground (not on
// the roofs) and rising with its dB (core/noise-volume.ts), cut in horizontal slices so it reads as voxels, coloured
// as the street noise layer (green 45 -> magenta 80 dB), denser where louder; the cells outside the slider's range are
// not drawn. The hour of the map's clock moves the roads' share in the shader (no rebuild). A white ruler in the
// scene, in steps of 10 dB, states the exaggeration (its scale is in the panel's legend).
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { cellCentre, cellDb, columnHeight, keyShift, VOLUME_STOPS, type NoiseGrid, type NoiseVolumeLook } from '../core/noise-volume';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { onVolumeRange, volumeRange } from '../map/noise-volume-data';

const VERT = /* glsl */ `
attribute vec2 iXY; attribute float iRoof; attribute float iRoad; attribute float iOther;
uniform float uBase; uniform float uPerDb; uniform float uShift; uniform float uCell; uniform float uMin; uniform float uMax;
varying float vDb; varying float vZ; varying float vKeep;
void main() {
  float db = 10.0 * log(pow(10.0, (iRoad + uShift) / 10.0) + pow(10.0, iOther / 10.0)) / log(10.0);
  float h = max(0.0, db - uBase) * uPerDb;
  vKeep = (db >= uMin && db <= uMax && h > 0.0) ? 1.0 : 0.0;
  vec3 p = vec3(iXY + position.xy * uCell * 0.94, iRoof + position.z * h);
  vDb = db; vZ = position.z * h;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const FRAG = /* glsl */ `
uniform float uOpacity; uniform float uBase; uniform float uSlice;
uniform float uStopDb[6]; uniform vec3 uStopRgb[6];
varying float vDb; varying float vZ; varying float vKeep;
void main() {
  if (vKeep < 0.5) discard;
  vec3 c = uStopRgb[0];
  for (int i = 1; i < 6; i++) c = mix(c, uStopRgb[i], clamp((vDb - uStopDb[i - 1]) / (uStopDb[i] - uStopDb[i - 1]), 0.0, 1.0));
  // Horizontal slices every uSlice metres: a thin gap between voxels.
  float s = fract(vZ / uSlice);
  float gap = smoothstep(0.0, 0.08, s) * (1.0 - smoothstep(0.92, 1.0, s));
  float dense = clamp((vDb - uBase) / 24.0, 0.12, 1.0);
  gl_FragColor = vec4(c, uOpacity * dense * (0.35 + 0.65 * gap));
}`;

export class NoiseVolumeLayer implements CustomLayerInterface {
  readonly id = 'three:noise-volume';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private mesh?: THREE.Mesh;
  private ruler?: THREE.LineSegments;
  private off?: () => void;
  private uniforms = {
    uBase: { value: 48 }, uPerDb: { value: 3 }, uShift: { value: 0 }, uCell: { value: 25 }, uMin: { value: 50 }, uMax: { value: 95 }, uOpacity: { value: 0.32 }, uSlice: { value: 8 },
    uStopDb: { value: VOLUME_STOPS.map(([d]) => d) }, uStopRgb: { value: VOLUME_STOPS.map(([, c]) => new THREE.Color(c)) },
  };
  private mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false });
  private rulerMat = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.4, depthWrite: false });
  private grid: NoiseGrid;
  private centre: [number, number];
  private hourOf: () => number | null;
  private look: NoiseVolumeLook;

  constructor(grid: NoiseGrid, centre: [number, number], look: NoiseVolumeLook, dark: boolean, hourOf: () => number | null) {
    this.grid = grid; this.centre = centre; this.hourOf = hourOf; this.look = look;
    this.setLook(look, dark);
  }

  setLook(look: NoiseVolumeLook, dark: boolean) {
    const rebuild = this.look.base !== look.base || this.look.metresPerDb !== look.metresPerDb;
    this.look = look;
    this.uniforms.uBase.value = look.base; this.uniforms.uPerDb.value = look.metresPerDb; this.uniforms.uOpacity.value = look.opacity; this.uniforms.uSlice.value = look.slice;
    this.mat.blending = dark ? THREE.AdditiveBlending : THREE.NormalBlending;
    this.mat.needsUpdate = true;
    if (rebuild && this.map) this.buildRuler();
    this.map?.triggerRepaint();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    this.build();
    const apply = (r: [number, number]) => { this.uniforms.uMin.value = r[0]; this.uniforms.uMax.value = r[1]; map.triggerRepaint(); };
    apply(volumeRange());
    this.off = onVolumeRange(apply);
  }

  onRemove() { this.off?.(); this.mesh?.geometry.dispose(); this.ruler?.geometry.dispose(); this.mat.dispose(); this.rulerMat.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  /** One instance per cell, in metres around the place's centre (fixed: the grid is the place's, built once). */
  private build() {
    const g = this.grid, toLocal = localFrame({ lng: this.centre[0], lat: this.centre[1] }, this.origin);
    const xy = new Float32Array(g.count * 2);
    for (let k = 0; k < g.count; k++) { const [x, y] = toLocal(...cellCentre(g, k)); xy[2 * k] = x; xy[2 * k + 1] = y; }
    const box = new THREE.BoxGeometry(1, 1, 1);
    box.translate(0, 0, 0.5);
    // A plain mesh over an instanced geometry: the shader places each instance itself (no instance matrices).
    const geom = new THREE.InstancedBufferGeometry();
    geom.index = box.index;
    geom.setAttribute('position', box.getAttribute('position'));
    geom.instanceCount = g.count;
    geom.setAttribute('iXY', new THREE.InstancedBufferAttribute(xy, 2));
    // From the ground: the roofs stay in the data (pipeline) but no longer lift the columns.
    geom.setAttribute('iRoof', new THREE.InstancedBufferAttribute(new Float32Array(g.count), 1));
    geom.setAttribute('iRoad', new THREE.InstancedBufferAttribute(g.road, 1));
    geom.setAttribute('iOther', new THREE.InstancedBufferAttribute(g.other, 1));
    this.uniforms.uCell.value = g.cell;
    this.mesh = new THREE.Mesh(geom, this.mat);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    this.buildRuler();
  }

  /** The ruler: on the loudest cell within 1 km of the centre, from its roof up to 90 dB, a tick every 10 dB. */
  private buildRuler() {
    const g = this.grid, toLocal = localFrame({ lng: this.centre[0], lat: this.centre[1] }, this.origin);
    let best = -1, bestDb = -Infinity;
    for (let k = 0; k < g.count; k++) {
      const [x, y] = toLocal(...cellCentre(g, k));
      if (Math.hypot(x, y) > 1000) continue;
      const d = cellDb(g.road[k], g.other[k], 0);
      if (d > bestDb) { bestDb = d; best = k; }
    }
    if (this.ruler) { this.scene.remove(this.ruler); this.ruler.geometry.dispose(); this.ruler = undefined; }
    if (best < 0) return;
    const [x, y] = toLocal(...cellCentre(g, best)), z0 = 0, top = columnHeight(90, this.look), pts: number[] = [x, y, z0, x, y, z0 + top];
    for (let db = Math.ceil(this.look.base / 10) * 10; db <= 90; db += 10) { const z = z0 + columnHeight(db, this.look); pts.push(x - 12, y, z, x + 12, y, z); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.ruler = new THREE.LineSegments(geo, this.rulerMat);
    this.ruler.frustumCulled = false;
    this.scene.add(this.ruler);
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.mesh) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    const hour = this.hourOf();
    this.uniforms.uShift.value = hour === null ? 0 : keyShift(hour);
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
