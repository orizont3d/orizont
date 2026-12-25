// The places' density as a relief over the city (core/density-relief.ts). One vertex per 50 m cell of the pipeline's
// grid, its height the density (places per km2) scaled so the densest point stands `height` metres, rising behind a
// front that runs out from that point; coloured on the services' glow ramp (night: deep blue, amber, lime), shaded
// from the north-west so it reads as ground, with the three lines that hold 25 / 50 / 75 % of the places, thin and
// the same width on screen at any distance. The empty land is not drawn.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import type { DensityGrid, DensityReliefLook, DensityState } from '../core/density-relief';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

const VERT = /* glsl */ `
attribute float aV;
uniform float uMax; uniform float uHeight; uniform float uFront; uniform float uBand;
varying float vV; varying float vUp; varying vec3 vWorld;
void main() {
  float d = length(position.xy);
  float t = clamp((d - uFront + uBand) / uBand, 0.0, 1.0);
  float up = 1.0 - t * t * (3.0 - 2.0 * t);
  vec3 p = position;
  p.z = up * uHeight * aV / uMax;
  vV = aV; vUp = up; vWorld = p;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const FRAG = /* glsl */ `
uniform float uMax; uniform float uOpacity; uniform float uLines; uniform vec3 uLevels;
uniform vec3 uLow; uniform vec3 uMid; uniform vec3 uHigh; uniform vec3 uLine; uniform vec3 uSun;
varying float vV; varying float vUp; varying vec3 vWorld;
float iso(float v, float l) { float w = fwidth(v) * 1.1; return 1.0 - smoothstep(0.0, w, abs(v - l)); }
void main() {
  if (vV <= 0.5) discard;
  float k = sqrt(clamp(vV / uMax, 0.0, 1.0));
  vec3 c = k < 0.5 ? mix(uLow, uMid, k / 0.5) : mix(uMid, uHigh, (k - 0.5) / 0.5);
  vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  float lit = 0.62 + 0.5 * max(0.0, dot(n, uSun));
  // Flat (not yet risen) ground: faint, so the rise is what lights the city.
  float a = uOpacity * mix(0.18, 1.0, vUp) * smoothstep(0.0, 0.08, k);
  float line = uLines * max(iso(vV, uLevels.x), max(iso(vV, uLevels.y), iso(vV, uLevels.z)));
  vec3 col = mix(c * lit, uLine, 0.85 * line);
  gl_FragColor = vec4(col, clamp(max(a, line * uOpacity), 0.0, 1.0));
}`;

export class DensityReliefLayer implements CustomLayerInterface {
  readonly id = 'three:density-relief';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private mesh?: THREE.Mesh;
  private uniforms = {
    uMax: { value: 1 }, uHeight: { value: 600 }, uFront: { value: 0 }, uBand: { value: 1500 }, uOpacity: { value: 0.9 }, uLines: { value: 0 },
    uLevels: { value: new THREE.Vector3() },
    uLow: { value: new THREE.Color('#1d3a6e') }, uMid: { value: new THREE.Color('#ffd166') }, uHigh: { value: new THREE.Color('#d2fa23') },
    uLine: { value: new THREE.Color('#ffffff') }, uSun: { value: new THREE.Vector3(-0.5, 0.5, 0.707).normalize() },
  };
  private mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthWrite: true, side: THREE.DoubleSide });
  private grid: DensityGrid;

  private warned = false;
  constructor(grid: DensityGrid, look: DensityReliefLook, colours?: { low?: string; mid?: string; high?: string; line?: string }) {
    this.grid = grid;
    this.uniforms.uMax.value = grid.max;
    this.uniforms.uLevels.value.set(grid.levels['25'] ?? -1, grid.levels['50'] ?? -1, grid.levels['75'] ?? -1);
    if (colours?.low) this.uniforms.uLow.value.set(colours.low);
    if (colours?.mid) this.uniforms.uMid.value.set(colours.mid);
    if (colours?.high) this.uniforms.uHigh.value.set(colours.high);
    if (colours?.line) this.uniforms.uLine.value.set(colours.line);
    this.setLook(look);
  }

  setLook(look: DensityReliefLook) {
    this.uniforms.uHeight.value = look.height; this.uniforms.uBand.value = look.band; this.uniforms.uOpacity.value = look.opacity;
    this.map?.triggerRepaint();
  }

  set(s: DensityState) {
    this.uniforms.uFront.value = s.front; this.uniforms.uLines.value = s.lines;
    this.map?.triggerRepaint();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    this.build();
  }

  onRemove() { this.mesh?.geometry.dispose(); this.mat.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  /** The grid as a mesh in metres around the densest point (the front's centre); quads with no density are left out. */
  private build() {
    const g = this.grid, { cols, rows } = g;
    const toLocal = localFrame({ lng: g.peak[0], lat: g.peak[1] }, this.origin);
    const pos = new Float32Array(cols * rows * 3), val = new Float32Array(cols * rows);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const [lx, ly] = toLocal(g.origin[0] + (x * g.cell) / g.kx, g.origin[1] + (y * g.cell) / g.ky);
      const at = y * cols + x;
      pos[at * 3] = lx; pos[at * 3 + 1] = ly; val[at] = g.v[at];
    }
    const idx: number[] = [];
    for (let y = 0; y < rows - 1; y++) for (let x = 0; x < cols - 1; x++) {
      const a = y * cols + x, b = a + 1, c = a + cols, d = c + 1;
      if (!(val[a] || val[b] || val[c] || val[d])) continue;
      idx.push(a, b, d, a, d, c);
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('aV', new THREE.BufferAttribute(val, 1));
    geom.setIndex(idx);
    this.mesh = new THREE.Mesh(geom, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    this.scene.add(this.mesh);
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.mesh) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) { if (!this.warned) { this.warned = true; console.info(`density relief: not drawn, the globe projection is on (transition ${args.defaultProjectionData.projectionTransition.toFixed(2)})`); } return; }
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
