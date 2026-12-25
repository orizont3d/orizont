// The trees: the mapped ones of OpenStreetMap and the canopy model's treetops, read from the tiles loaded (the same
// sources as fx.cityTrees). From zoom 15.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { treeFireflies, type TreeFirefliesLook, type TreeIn } from '../core/tree-fireflies';
import { drawLayer, localFrame, setLayerCamera } from './layer-camera';
import { nextFrame } from '../map/frame-cap';
import { mapRenderer, releaseMapRenderer } from './renderers';

const MIN_ZOOM = 15;

const VERT = /* glsl */ `
uniform float uTime; uniform float uSize; uniform float uPxPerM; uniform float uW0; uniform float uPulse; uniform float uPeriod; uniform float uMinPx; uniform float uMinPxModel; uniform float uPixelRatio;
attribute float aScale; attribute float aGlow; attribute float aPhase;
varying float vGlow; varying float vWave;
void main() {
  // still: only the glow breathes, core/tree-fireflies.ts pulseAt
  gl_Position = projectionMatrix * vec4(position, 1.0);
  // the diameter in metres (about a crown), never under a floor in pixels: uMinPx a mapped tree, 5 px a model treetop
  float floorPx = (aGlow > 0.99 ? uMinPx : uMinPxModel) * uPixelRatio;
  gl_PointSize = max(floorPx, uSize * aScale * uPxPerM * (uW0 / max(gl_Position.w, 1e-6)));
  // the wave alone goes to the fragment: the halo breathes by uPulse, the core by uPulseCore
  vGlow = aGlow;
  vWave = sin(6.2831853 * uTime / max(uPeriod, 0.5) + aPhase);
}`;
const FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uCore; uniform float uHalo; uniform float uPulse; uniform float uPulseCore; varying float vGlow; varying float vWave;
void main() {
  float d = distance(gl_PointCoord, vec2(0.5)) * 2.0;
  float strength = uCore * (1.0 + uPulseCore * vWave) * pow(max(0.0, 1.0 - d), 10.0) + uHalo * (1.0 + uPulse * vWave) * pow(max(0.0, 1.0 - d), 3.0);
  gl_FragColor = vec4(uColor * vGlow, strength * vGlow);
}`;

export class TreeFirefliesLayer implements CustomLayerInterface {
  readonly id = 'three:tree-fireflies';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private points?: THREE.Points;
  private still = prefersReducedMotion();
  private uniforms = { uTime: { value: 0 }, uPulse: { value: 0.18 }, uPeriod: { value: 4 }, uMinPx: { value: 12 }, uPixelRatio: { value: 1 }, uCore: { value: 1 }, uHalo: { value: 0.45 }, uPulseCore: { value: 0.18 }, uMinPxModel: { value: 5 }, uSize: { value: 3 }, uPxPerM: { value: 1 }, uW0: { value: 1 }, uColor: { value: new THREE.Color() } };
  private mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  private timer = 0;

  private sources: { osm?: string; canopy?: string };
  private look: TreeFirefliesLook;
  constructor(sources: { osm?: string; canopy?: string }, look: TreeFirefliesLook) { this.sources = sources; this.look = look; this.setLook(look); }

  setLook(look: TreeFirefliesLook) { this.look = look; this.uniforms.uSize.value = look.size; this.uniforms.uPulse.value = look.pulse; this.uniforms.uPeriod.value = look.period; this.uniforms.uMinPx.value = look.minPx ?? 12; this.uniforms.uCore.value = look.core ?? 1; this.uniforms.uHalo.value = look.halo ?? 0.45; this.uniforms.uPulseCore.value = look.pulseCore ?? look.pulse; this.uniforms.uMinPxModel.value = look.minPxModel ?? 5; this.uniforms.uColor.value.set(look.color); this.build(); }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) { this.map = map; this.renderer = mapRenderer(map, gl); map.on('moveend', this.build); map.on('sourcedata', this.soon); this.build(); }
  onRemove() { this.map?.off('moveend', this.build); this.map?.off('sourcedata', this.soon); clearTimeout(this.timer); this.points?.geometry.dispose(); this.mat.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  /** New tiles: one rebuild a little later, not one per tile. */
  private soon = (e: { sourceId?: string; isSourceLoaded?: boolean }) => { if (e.sourceId && (e.sourceId === this.sources.osm || e.sourceId === this.sources.canopy)) { clearTimeout(this.timer); this.timer = window.setTimeout(this.build, 250); } };

  private build = () => {
    const m = this.map;
    if (!m) return;
    if (this.points) { this.scene.remove(this.points); this.points.geometry.dispose(); this.points = undefined; }
    if (m.getZoom() < MIN_ZOOM) { m.triggerRepaint(); return; }
    const toLocal = localFrame(m.getCenter(), this.origin);
    const b = m.getBounds();
    const trees: TreeIn[] = [];
    const seen = new Set<string>();
    const read = (src: string | undefined, mapped: boolean) => {
      if (!src || !m.getSource(src)) return;
      for (const f of m.querySourceFeatures(src, { sourceLayer: 'trees' })) {
        if (f.geometry.type !== 'Point') continue;
        const [lng, lat] = f.geometry.coordinates as [number, number];
        if (!b.contains([lng, lat])) continue;
        const key = `${lng.toFixed(6)},${lat.toFixed(6)}`;   // a tree cut by two tiles counts once
        if (seen.has(key)) continue; seen.add(key);
        const [x, y] = toLocal(lng, lat);
        const h = Number((f.properties as Record<string, unknown>)?.h);
        trees.push({ x, y, z: m.queryTerrainElevation?.([lng, lat]) ?? 0, h: Number.isFinite(h) && h > 0 ? h : null, mapped });
      }
    };
    read(this.sources.osm, true); read(this.sources.canopy, false);
    const ff = treeFireflies(trees, this.look);
    if (!ff.length) { m.triggerRepaint(); return; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ff.flatMap((p) => [p.x, p.y, p.z])), 3));
    geo.setAttribute('aScale', new THREE.BufferAttribute(new Float32Array(ff.map((p) => p.scale)), 1));
    geo.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(ff.map((p) => p.glow)), 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array(ff.map((p) => p.phase)), 1));
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.scene.add(this.points);
    m.triggerRepaint();
  };

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const m = this.map;
    if (!this.renderer || !this.points || !m) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    // the reference: a metre in device pixels at the frame's centre, and the clip w there
    const vp = setLayerCamera(this.camera, args, this.origin).elements;
    this.uniforms.uW0.value = vp[15];
    const lat = m.getCenter().lat;
    this.uniforms.uPxPerM.value = (512 * 2 ** m.getZoom()) / (40075016.686 * Math.cos((lat * Math.PI) / 180)) * m.getPixelRatio();
    this.uniforms.uPixelRatio.value = m.getPixelRatio();
    this.uniforms.uTime.value = this.still ? 0 : animSeconds();
    if (!this.still) nextFrame(m);
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
