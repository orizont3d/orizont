import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { flightFireflies, trackOf, type FlightFirefliesLook, type Track } from '../core/flight-fireflies';
import { drawLayer, localFrame } from './layer-camera';
import { nextFrame } from '../map/frame-cap';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { seedOf } from '../core/car-lanes';

const VERT = /* glsl */ `
uniform float uTime; uniform float uSize; uniform float uPixelRatio;
attribute float aScale; attribute float aPhase; attribute float aAlpha;
varying float vGlow;
void main() {
  gl_Position = projectionMatrix * vec4(position, 1.0);
  gl_PointSize = uSize * aScale * uPixelRatio;
  vGlow = aAlpha * (1.0 + 0.1 * sin(uTime * (0.9 + 0.3 * aScale) + aPhase));
}`;
const FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uAlpha; varying float vGlow;
void main() {
  float d = distance(gl_PointCoord, vec2(0.5)) * 2.0;
  float strength = pow(max(0.0, 1.0 - d), 4.0) + 0.9 * pow(max(0.0, 1.0 - d), 1.5);
  gl_FragColor = vec4(uColor * strength * vGlow * uAlpha, strength * vGlow * uAlpha);
}`;

export class FlightFirefliesLayer implements CustomLayerInterface {
  readonly id = 'three:flight-fireflies';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private points: THREE.Points;
  private tracks: Track[] = [];
  private still = prefersReducedMotion();
  private uniforms = { uTime: { value: 0 }, uSize: { value: 16 }, uPixelRatio: { value: 1 }, uColor: { value: new THREE.Color() }, uAlpha: { value: 0.8 } };
  private mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
  private look: FlightFirefliesLook;
  private source: string;
  private timer = 0;

  constructor(source: string, look: FlightFirefliesLook) {
    this.source = source; this.look = look;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(look.max * 3), 3));
    g.setAttribute('aScale', new THREE.BufferAttribute(new Float32Array(look.max), 1));
    g.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array(look.max), 1));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(look.max), 1));
    g.setDrawRange(0, 0);
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false;
    this.scene.add(this.points);
    this.setLook(look);
  }

  setLook(look: FlightFirefliesLook) { this.look = look; this.uniforms.uSize.value = look.size; this.uniforms.uColor.value.set(look.color); this.map?.triggerRepaint(); }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) { this.map = map; this.renderer = mapRenderer(map, gl); map.on('moveend', this.build); map.on('sourcedata', this.soon); this.build(); }
  onRemove() { this.map?.off('moveend', this.build); this.map?.off('sourcedata', this.soon); clearTimeout(this.timer); this.points.geometry.dispose(); this.mat.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  private soon = (e: { sourceId?: string }) => { if (e.sourceId === this.source) { clearTimeout(this.timer); this.timer = window.setTimeout(this.build, 250); } };

  /** The tracks in local metres (the frame's centre as origin), each with its seed: the WHOLE tracks from the source's
   *  data (the check: tile pieces gave one track several fireflies), one per track id; the tiles' pieces only
   *  when the source keeps no data, then the longest piece per id. */
  private build = () => { void this.buildAsync(); };
  private async buildAsync() {
    const m = this.map;
    if (!m || !m.getSource(this.source)) return;
    const src = m.getSource(this.source) as unknown as { getData?: () => Promise<GeoJSON.FeatureCollection> };
    let feats: { geometry: GeoJSON.Geometry; properties: Record<string, unknown> | null }[] = [];
    try { const d = src.getData ? await src.getData() : null; if (d?.features?.length) feats = d.features as never; } catch { /* fall back to the tiles */ }
    const fromTiles = !feats.length;
    if (fromTiles) feats = m.querySourceFeatures(this.source) as never;
    if (!this.map) return;
    const toLocal = localFrame(m.getCenter(), this.origin);
    const byId = new Map<string, [number, number][]>();
    feats.forEach((f, i) => {
      const g = f.geometry;
      const parts = (g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []) as [number, number][][];
      parts.forEach((part, k) => {
        if (part.length < 2) return;
        const id = String(f.properties?.id ?? `${i}:${k}`);
        const had = byId.get(id);
        if (!had || (fromTiles && part.length > had.length)) byId.set(id, part);
      });
    });
    this.tracks = [...byId.entries()].map(([id, part]) => trackOf(part.map(([lng, lat]) => toLocal(lng, lat)), seedOf(id)));
    m.triggerRepaint();
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const m = this.map;
    if (!this.renderer || !m || !this.tracks.length) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    const t = this.still ? 0 : animSeconds();
    // 5 echoes ~8 px apart on the screen behind each firefly
    const mPerPx = (40075016.686 * Math.cos((m.getCenter().lat * Math.PI) / 180)) / (512 * 2 ** m.getZoom());
    const ff = flightFireflies(this.tracks, t, this.look, { n: 10, step: 2.5 * mPerPx });
    const g = this.points.geometry, pos = g.getAttribute('position') as THREE.BufferAttribute, sc = g.getAttribute('aScale') as THREE.BufferAttribute, ph = g.getAttribute('aPhase') as THREE.BufferAttribute, al = g.getAttribute('aAlpha') as THREE.BufferAttribute;
    const n = Math.min(ff.length, pos.count);
    for (let i = 0; i < n; i++) { pos.setXYZ(i, ff[i].x, ff[i].y, 30); sc.setX(i, ff[i].scale); ph.setX(i, ff[i].phase); al.setX(i, ff[i].alpha); }
    pos.needsUpdate = true; sc.needsUpdate = true; ph.needsUpdate = true; al.needsUpdate = true; g.setDrawRange(0, n);
    this.uniforms.uTime.value = t; this.uniforms.uPixelRatio.value = m.getPixelRatio();
    if (!this.still) nextFrame(m);
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
